using System.Text;
using System.Text.Json;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using MiniVehicle.Data;
using MiniVehicle.Models;
using MiniVehicle.Services;
using Xunit;

namespace MiniVehicle.Tests;

public class EnterpriseFlowTests
{
    private static async Task<(AppDbContext db, VehicleService vehSvc, EnterpriseFlowService entSvc, ExportService expSvc, SqliteConnection conn)> SetupAsync()
    {
        var conn = new SqliteConnection("DataSource=:memory:");
        conn.Open();
        var opt = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(conn).Options;
        var db = new AppDbContext(opt);
        await Seeder.SeedAsync(db);
        var tc = new TenantContext();
        return (db, new VehicleService(db, tc), new EnterpriseFlowService(db, tc), new ExportService(db, tc), conn);
    }

    private static JsonElement J(object? o) => JsonSerializer.SerializeToElement(o);

    [Fact]
    public async Task VinLifecycle_FullStateMachine_LogsTimeline()
    {
        var (db, vehSvc, entSvc, _, conn) = await SetupAsync();
        using (conn)
        {
            await vehSvc.RegisterAsync(new RegisterVehicleDto("VIN-LIFE-001", "Santa Fe 2.5", "ENG99", "Trắng", 2026, 36));
            var stages = new[]
            {
                "FactoryOrder", "InTransitPort", "CustomsCleared", "YardIn", "PDI_Check",
                "AllocatedToDealer", "OnDelivery", "Delivered", "Registered", "InService", "Recalled", "Closed"
            };
            foreach (var st in stages)
            {
                var res = await entSvc.TransitionLifecycleAsync("VIN-LIFE-001", new LifecycleTransitionDto(st, "VN001", "KHO-NB01", "HQ-01", "COC-01", "30K-999.01", 10, $"Chuyển sang {st}"));
                Assert.NotNull(res);
                Assert.Equal(st, J(res).GetProperty("lifecycleStage").GetString());
            }

            var events = await db.Events.Where(e => e.Vin == "VIN-LIFE-001").ToListAsync();
            Assert.True(events.Count >= stages.Length);
        }
    }

    [Fact]
    public async Task PdiChecklist_FailAndRework_UpdatesVehicleStatus()
    {
        var (db, vehSvc, entSvc, _, conn) = await SetupAsync();
        using (conn)
        {
            await vehSvc.RegisterAsync(new RegisterVehicleDto("VIN-PDI-001", "IONIQ 5 EV", "EV99", "Xám", 2026, 60));
            var failRec = (PdiInspectionRecord?)await entSvc.SubmitPdiChecklistAsync("VIN-PDI-001", new PdiChecklistSubmitDto(
                "PDI-STD-2026",
                "KTV Tuấn",
                5,
                99.5m,
                [
                    new PdiCheckItemDto("EXT-01", "Sơn ngoại thất", "Major", "Fail", "Xước nhẹ cản sau"),
                    new PdiCheckItemDto("EV-01", "Pin cao áp", "Critical", "Pass", "SOH 99.5%")
                ],
                "Cần đánh bóng cản sau"));
            Assert.NotNull(failRec);
            Assert.Equal("Failed", failRec!.OverallResult);
            Assert.Equal("Open", failRec.ReworkStatus);

            var v = await db.Vehicles.FirstAsync(x => x.Vin == "VIN-PDI-001");
            Assert.Equal("Failed", v.PdiStatus);

            var fixedRec = (PdiInspectionRecord?)await entSvc.CompletePdiReworkAsync(failRec.Id, new CompleteReworkDto("Đã sơn dặm đạt", "KTV Tuấn"));
            Assert.NotNull(fixedRec);
            Assert.Equal("Completed", fixedRec!.ReworkStatus);

            await db.Entry(v).ReloadAsync();
            Assert.Equal("Passed", v.PdiStatus);
        }
    }

    [Fact]
    public async Task WarrantyAdjudication_Draft_Submitted_Inspected_Approved_Rma_Settled()
    {
        var (_, vehSvc, entSvc, _, conn) = await SetupAsync();
        using (conn)
        {
            var draft = (WarrantyClaim)await entSvc.CreateExtendedClaimAsync(new CreateExtendedClaimDto(
                "KMHCT41DBRU000005", "VN002", "Thay cụm hộp điều khiển trung tâm", 16_500_000m, 1_500_000m, 5300, "EL-ECU-01", "Powertrain", SaveAsDraft: true));
            Assert.Equal("Draft", draft.Status);
            Assert.True(draft.RequiresRma);

            var submitted = (WarrantyClaim?)await entSvc.SubmitDraftClaimAsync(draft.ClaimNo);
            Assert.Equal("Submitted", submitted!.Status);

            var inspected = (WarrantyClaim?)await entSvc.InspectClaimAsync(draft.ClaimNo, new ClaimInspectDto("Giám định viên Hùng", "Xác nhận lỗi phần cứng", true));
            Assert.Equal("Inspected", inspected!.Status);

            var approved = J(await vehSvc.DecideClaimAsync(draft.ClaimNo, true, "Duyệt thay mới"));
            Assert.Equal("Approved", approved.GetProperty("status").GetString());

            var rma = (WarrantyClaim?)await entSvc.ReceiveClaimRmaAsync(draft.ClaimNo, "Đã nhận hàng lỗi tại kho OEM");
            Assert.Equal("ReceivedAtOem", rma!.RmaStatus);

            var settled = J(await vehSvc.SettleClaimAsync(draft.ClaimNo));
            Assert.Equal("Settled", settled.GetProperty("status").GetString());
        }
    }

    [Fact]
    public async Task FleetTelemetry_MonotonicOdoGuard_And_BiReportsExports()
    {
        var (_, _, entSvc, expSvc, conn) = await SetupAsync();
        using (conn)
        {
            // ODO monotonic guard rejects rollback
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                entSvc.LogFleetTelemetryAsync(new FleetTelemetryDto("KMHCT41DBRU000005", "Tài xế A", "HN-HP", 100, 10m, null, 500_000m, "OdoFuel", null, null, null, null)));

            var log = (FleetTelemetryLog)await entSvc.LogFleetTelemetryAsync(
                new FleetTelemetryDto("KMHCT41DBRU000005", "Nguyễn Văn Hùng", "HN-HP", 6200, 38.5m, null, 950_000m, "OdoFuel", 10000, DateTime.Today.AddDays(15), "30K-688.88", "Đổ xăng A95"));
            Assert.Equal("DueSoon", log.AlertStatus);

            var bi = J(await entSvc.GetBiReportsOverviewAsync());
            Assert.True(bi.GetProperty("kpis").GetProperty("over60DaysCount").GetInt32() >= 1);

            var xlsx = await expSvc.ExportBiReportExcelAsync();
            Assert.Equal((byte)'P', xlsx[0]);
            Assert.Equal((byte)'K', xlsx[1]);

            var pdf = await expSvc.ExportBiReportPdfAsync();
            Assert.Equal("%PDF-", Encoding.ASCII.GetString(pdf, 0, 5));
        }
    }

    [Fact]
    public async Task RecallExecutionTracker_NotifyAndDone()
    {
        var (_, _, entSvc, _, conn) = await SetupAsync();
        using (conn)
        {
            var notified = J(await entSvc.NotifyRecallVinsAsync("RC-2026-AIRBAG03", new RecallNotifyDto(null, "VN002")));
            Assert.Equal(1, notified.GetProperty("notified").GetInt32());

            var done = J(await entSvc.MarkRecallDoneExtendedAsync("RC-2026-AIRBAG03", new RecallDoneExtendedDto("KMHCT41DBRU000005", "VN002", "RO-VN002-09", 5200, "KTV Bình", "Nạp ACU")));
            Assert.Equal("Done", done.GetProperty("status").GetString());
            Assert.Equal("VN002", done.GetProperty("DoneBy").GetString());
        }
    }
}
