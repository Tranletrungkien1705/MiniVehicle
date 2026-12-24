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

            var events = await db.Events.AsNoTracking().Where(e => e.Vin == "VIN-LIFE-001").ToListAsync();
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

    [Fact]
    public async Task SafetyStopSale_And_Reservation_And_CreditGate_WorkEndToEnd()
    {
        var (db, vehSvc, entSvc, _, conn) = await SetupAsync();
        using (conn)
        {
            // VIN ...0009 has open SafetyStopSale recall RC-2026-ADAS05
            await Assert.ThrowsAsync<InvalidOperationException>(() => vehSvc.AllocateAsync("KMHCT41DBRU000009", "VN001"));
            await Assert.ThrowsAsync<InvalidOperationException>(() => vehSvc.CreateDeliveryOrderAsync(new CreateDoDto("VN001", ["KMHCT41DBRU000009"], null)));

            // VIN ...0001 has active VIP reservation for VN001 -> VN002 cannot allocate until released
            await Assert.ThrowsAsync<InvalidOperationException>(() => vehSvc.AllocateAsync("KMHCT41DBRU000001", "VN002"));

            // New reservation for ...0008, then convert via DO
            var res = (VehicleReservation)await entSvc.CreateReservationAsync(new CreateReservationDto("KMHCT41DBRU000008", "VN001", "Khách VIP A", "0909111222", 25_000_000m, 5));
            Assert.Equal("Active", res.Status);

            // VN006 is near credit limit (25B limit, 24.8B AR) -> blocked unless CreditOverride=true
            await Assert.ThrowsAsync<InvalidOperationException>(() => vehSvc.CreateDeliveryOrderAsync(new CreateDoDto("VN006", ["KMHCT41DBRU000008"], "DO-W2-BLOCK")));

            var okDo = J(await vehSvc.CreateDeliveryOrderAsync(new CreateDoDto("VN001", ["KMHCT41DBRU000008"], "DO-W2-01", "Wholesale", false)));
            Assert.Equal("Open", okDo.GetProperty("status").GetString());

            await db.Entry(res).ReloadAsync();
            Assert.Equal("Converted", res.Status);

            var canc = J(await vehSvc.CancelDeliveryOrderAsync("DO-W2-01", "Test hủy DO"));
            Assert.Equal("Cancelled", canc.GetProperty("Status").GetString());
            Assert.Equal(VehicleStatus.InStock, (await db.Vehicles.FirstAsync(x => x.Vin == "KMHCT41DBRU000008")).Status);
        }
    }

    [Fact]
    public async Task PartialDeliveryMinutes_And_FreightSettle_And_SettlementBatch_Tt78Xml()
    {
        var (db, vehSvc, entSvc, expSvc, conn) = await SetupAsync();
        using (conn)
        {
            var pr = J(await vehSvc.PartialResolveDeliveryMinutesAsync("DMN26030503", new PartialResolveMinutesDto(
                "MajorReturnOem", "GlassDent", "Móp cửa hậu khi hạ tải", 8_000_000m, 8_000_000m, "KTV Trưởng", "KHO-HCM01")));
            Assert.Equal("Rejected", pr.GetProperty("minutesStatus").GetString());
            var dmgNo = pr.GetProperty("damageClaimNo").GetString()!;
            Assert.False(string.IsNullOrEmpty(pr.GetProperty("retrieveNo").GetString()));

            var settledDmg = (TransitDamageClaim?)await entSvc.TransitionDamageClaimAsync(dmgNo, "settle", "Đã trừ cước vận tải");
            Assert.Equal("Settled", settledDmg!.Status);

            var freight = J(await vehSvc.SettleTransportFreightAsync("TR26030101", "RT-NB-HN"));
            Assert.Equal("Settled", freight.GetProperty("FreightSettlementStatus").GetString());
            Assert.True(freight.GetProperty("totalPayableVnd").GetDecimal() > 0);

            // Warranty Settlement Batch for VN001 (WC26022002 is Approved & !RequiresRma)
            var batch = (WarrantySettlementBatch)await entSvc.CreateSettlementBatchAsync(new CreateSettlementBatchDto("VN001", "2026-03"));
            Assert.True(batch.ClaimCount >= 1);
            var settledBatch = (WarrantySettlementBatch?)await entSvc.SettleBatchAsync(batch.BatchNo);
            Assert.Equal("Settled", settledBatch!.Status);

            var inv = (TaxInvoiceIntent)await entSvc.GenerateTt78XmlAsync(new GenerateTt78InvoiceDto("WarrantySettlement", batch.BatchNo));
            Assert.Contains("<PBan>2.1.0</PBan>", inv.XmlPayload);
            Assert.Contains("<TgTTTBChu>", inv.XmlPayload);

            // Chưa nối cổng thuế: gửi phải báo lỗi, hóa đơn không được tự có mã cơ quan thuế
            await Assert.ThrowsAsync<InvalidOperationException>(() => entSvc.SubmitHiloInvoiceAsync(inv.InvoiceNo));
            Assert.Equal("Draft", inv.HiloStatus);
            Assert.Null(inv.CqtCode);

            // Check 10-angle BI + Excel/PDF exports
            var bi = J(await entSvc.GetBiReportsOverviewAsync());
            Assert.True(bi.TryGetProperty("dealerArRisk", out _));
            Assert.True(bi.TryGetProperty("complianceRadar", out _));
            Assert.True(bi.TryGetProperty("fleetTco", out _));

            var xlsx = await expSvc.ExportBiReportExcelAsync();
            var pdf = await expSvc.ExportBiReportPdfAsync();
            Assert.Equal((byte)'P', xlsx[0]);
            Assert.Equal("%PDF-", Encoding.ASCII.GetString(pdf, 0, 5));
        }
    }

    [Fact]
    public async Task OwnershipTransferTT79_And_FleetAssignment_And_MaintenanceSchedule()
    {
        var (db, _, entSvc, _, conn) = await SetupAsync();
        using (conn)
        {
            var transfer = J(await entSvc.TransferOwnershipComplianceAsync("KMHCT41DBRU000005", new OwnershipTransferComplianceDto(
                "Lê Thu Hà", "0988776655", "001195001122", "Personal", "30M-123.45", false, "ETAX-TT79-01", DateTime.Today.AddMonths(24), DateTime.Today.AddMonths(12))));
            Assert.Equal("RevokedHeld5Years", transfer.GetProperty("platePolicy").GetString());
            Assert.Equal("30M-123.45", transfer.GetProperty("newPlate").GetString());

            var histories = await db.VehicleOwnerHistories.AsNoTracking().Where(h => h.Vin == "KMHCT41DBRU000005").ToListAsync();
            Assert.Contains(histories, h => h.PlateStatus == "RevokedHeld5Years" && h.PlateNo == "30K-688.88");
            Assert.Contains(histories, h => h.PlateStatus == "Active" && h.OwnerName == "Lê Thu Hà");

            var assign = (FleetAssignment)await entSvc.CreateFleetAssignmentAsync(new CreateFleetAssignmentDto("FLT-ANPHAT", "KMHCT41DBRU000005", "Tài xế Tuấn", "0909888777", "HN-HP", 5200));
            Assert.Equal("Active", assign.Status);
            var doneAssign = (FleetAssignment?)await entSvc.CompleteFleetAssignmentAsync(assign.AssignmentNo, new CompleteFleetAssignmentDto(5600));
            Assert.Equal("Completed", doneAssign!.Status);

            var sched = (MaintenanceSchedule)await entSvc.CreateMaintenanceScheduleAsync(new CreateMaintenanceScheduleDto("KMHCT41DBRU000005", "MP-ICE-10K", 10000, DateTime.Today.AddDays(15)));
            Assert.Equal("DueSoon", sched.Status);
            var doneSched = (MaintenanceSchedule?)await entSvc.CompleteMaintenanceScheduleAsync(sched.ScheduleNo, new CompleteMaintenanceScheduleDto(10020, 2_400_000m));
            Assert.Equal("Completed", doneSched!.Status);
        }
    }

    [Fact]
    public async Task StopSaleLocked_BlocksAllocation_And_StatsIncludesFpyAndAging()
    {
        var (db, vehSvc, _, _, conn) = await SetupAsync();
        using (conn)
        {
            await vehSvc.RegisterAsync(new RegisterVehicleDto("KMH-LOCK-TEST-01", "Tucson 2.0", "ENG-LOCK-1", "Trắng", 2026, 36));
            await vehSvc.PdiInspectAsync("KMH-LOCK-TEST-01", new PdiInspectDto("Passed", "OK"));
            var v = await db.Vehicles.FirstAsync(x => x.Vin == "KMH-LOCK-TEST-01");
            v.LifecycleStage = "StopSaleLocked";
            await db.SaveChangesAsync();

            var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => vehSvc.AllocateAsync("KMH-LOCK-TEST-01", "VN001"));
            Assert.Contains("Stop-Sale", ex.Message);

            var statsJson = J(await vehSvc.StatsAsync());
            Assert.True(statsJson.TryGetProperty("pdiFpyPct", out _));
            Assert.True(statsJson.TryGetProperty("stopSaleLocked", out _));
            Assert.True(statsJson.TryGetProperty("agingOver60", out _));
        }
    }
}
