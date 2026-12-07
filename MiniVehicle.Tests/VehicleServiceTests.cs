using System.Text.Json;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using MiniVehicle.Data;
using MiniVehicle.Models;
using MiniVehicle.Services;
using Xunit;

namespace MiniVehicle.Tests;

public class VehicleServiceTests
{
    private static (AppDbContext db, IVehicleService svc, SqliteConnection conn) NewSvc()
    {
        var conn = new SqliteConnection("DataSource=:memory:");
        conn.Open();
        var opt = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(conn).Options;
        var db = new AppDbContext(opt);
        db.Database.EnsureCreated();
        var tc = new TenantContext();
        return (db, new VehicleService(db, tc), conn);
    }

    private static JsonElement J(object? o) => JsonSerializer.SerializeToElement(o);

    [Fact]
    public async Task Register_Pdi_Allocate_Deliver_ActivatesWarranty()
    {
        var (db, svc, conn) = NewSvc();
        using (conn)
        {
            await svc.RegisterAsync(new RegisterVehicleDto("VIN0001", "Accent 1.5", "ENG1", "Trắng", 2026, 36, "ACC-SPE", "KHO-NB01"));
            await Assert.ThrowsAsync<InvalidOperationException>(() => svc.RegisterAsync(new RegisterVehicleDto("VIN0001", "Accent 1.5", null, null, null, null)));

            await svc.PdiInspectAsync("VIN0001", new PdiInspectDto("Passed", "Đạt chuẩn"));
            var alloc = await svc.AllocateAsync("VIN0001", "VN001");
            Assert.NotNull(alloc);

            var order = J(await svc.CreateDeliveryOrderAsync(new CreateDoDto("VN001", new List<string> { "VIN0001" }, "DO-TEST-01")));
            Assert.Equal("DO-TEST-01", order.GetProperty("DoNo").GetString());

            var deliv = await svc.DeliverAsync("DO-TEST-01", new DeliverDto("Nguyễn An", "0901234567", "30A-123.45"));
            Assert.NotNull(deliv);

            var v = await db.Vehicles.FirstAsync(x => x.Vin == "VIN0001");
            Assert.Equal(VehicleStatus.Delivered, v.Status);
            Assert.NotNull(v.WarrantyStart);
            Assert.NotNull(v.WarrantyEnd);
            Assert.Equal("30A-123.45", v.PlateNo);
        }
    }

    [Fact]
    public async Task FailedPdi_BlocksAllocationAndDeliveryOrder()
    {
        var (_, svc, conn) = NewSvc();
        using (conn)
        {
            await svc.RegisterAsync(new RegisterVehicleDto("VIN0002", "Creta", null, null, 2026, 36));
            await svc.PdiInspectAsync("VIN0002", new PdiInspectDto("Failed", "Xước cản trước"));
            await Assert.ThrowsAsync<InvalidOperationException>(() => svc.AllocateAsync("VIN0002", "VN001"));
            await Assert.ThrowsAsync<InvalidOperationException>(() => svc.CreateDeliveryOrderAsync(new CreateDoDto("VN001", new List<string> { "VIN0002" }, null)));
        }
    }

    [Fact]
    public async Task WarrantyClaim_And_Recall_Lifecycle()
    {
        var (_, svc, conn) = NewSvc();
        using (conn)
        {
            await svc.RegisterAsync(new RegisterVehicleDto("VIN0003", "Santa Fe", null, null, 2026, 36));
            await Assert.ThrowsAsync<InvalidOperationException>(() => svc.CreateClaimAsync(new CreateClaimDto("VIN0003", "VN001", "Lỗi", 1000, 500)));

            await svc.CreateDeliveryOrderAsync(new CreateDoDto("VN001", new List<string> { "VIN0003" }, "DO-TEST-03"));
            await svc.DeliverAsync("DO-TEST-03", new DeliverDto("Trần B", "0911111111", null));

            var claim = J(await svc.CreateClaimAsync(new CreateClaimDto("VIN0003", "VN001", "Hỏng cảm biến", 1_500_000, 300_000)));
            string cno = claim.GetProperty("ClaimNo").GetString()!;
            Assert.Null(await svc.SettleClaimAsync(cno));
            Assert.NotNull(await svc.DecideClaimAsync(cno, true, "OK"));
            Assert.NotNull(await svc.SettleClaimAsync(cno));

            await svc.CreateRecallAsync(new CreateRecallDto("RC-01", "Cập nhật ECU", "Santa Fe", "Firmware", "Flash ECU", null));
            var done = J(await svc.MarkRecallDoneAsync("RC-01", new RecallDoneDto("VIN0003", "VN001")));
            Assert.Equal("Closed", done.GetProperty("campaignStatus").GetString());
        }
    }

    [Fact]
    public async Task Transport_DeliveryMinutes_Retrieve_Transitions()
    {
        var (_, svc, conn) = NewSvc();
        using (conn)
        {
            await svc.RegisterAsync(new RegisterVehicleDto("VIN0004", "Tucson", null, null, 2026, 36));
            var tr = J(await svc.CreateTransportRequestAsync(new CreateTransportRequestDto("VN002", new List<string> { "VIN0004" }, "TRACO", null, null, null, null, "KHO-NB01", "DL-VN002", null, null, null, null, "TR-TEST-1")));
            Assert.Equal("Pending", tr.GetProperty("Status").GetString());
            Assert.NotNull(await svc.TransportRequestTransitionAsync("TR-TEST-1", "approve", null));
            Assert.NotNull(await svc.TransportRequestTransitionAsync("TR-TEST-1", "dispatch", new TransportRequestTransitionDto(null, "29C-111.22", "Lái Xe A", "0909")));
            var comp = J(await svc.TransportRequestTransitionAsync("TR-TEST-1", "complete", null));
            Assert.Equal("Completed", comp.GetProperty("status").GetString());

            var dm = J(await svc.CreateDeliveryMinutesAsync(new CreateDeliveryMinutesDto("VIN0004", "VN002", null, "TRACO", "Lái Xe A", "0909", "29C-111.22", "KHO-NB01", "DL-VN002", "Thủ kho")));
            string dmn = dm.GetProperty("DlvMnNo").GetString()!;
            Assert.NotNull(await svc.InspectDeliveryMinutesAsync(dmn, new InspectDeliveryMinutesDto(15, "OK", "OK", true, true, 2, true, true, true, "KTV", null)));
            var conf = J(await svc.ConfirmDeliveryMinutesAsync(dmn, new ConfirmDeliveryMinutesDto("GĐ ĐL", "Đủ")));
            Assert.Equal("Confirmed", conf.GetProperty("status").GetString());
        }
    }

    [Fact]
    public async Task Seeder_IsIdempotent_AndSeeds18PlusVehiclesAnd5Recalls()
    {
        var conn = new SqliteConnection("DataSource=:memory:");
        conn.Open();
        using (conn)
        {
            var opt = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(conn).Options;
            var db = new AppDbContext(opt);
            await Seeder.SeedAsync(db);
            await Seeder.SeedAsync(db);
            Assert.True(await db.Vehicles.CountAsync() >= 18);
            Assert.Equal(5, await db.Recalls.CountAsync());
        }
    }
}
