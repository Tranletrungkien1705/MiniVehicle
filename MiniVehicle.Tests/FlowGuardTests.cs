using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using MiniVehicle.Data;
using MiniVehicle.Models;
using MiniVehicle.Services;
using Xunit;

namespace MiniVehicle.Tests;

/// <summary>Một xe không xuất cho hai đại lý, không giao khi đã khóa bán, không trả tiền bảo hành hai lần.</summary>
public sealed class FlowGuardTests : IAsyncLifetime
{
    private static readonly Guid Org = TenantContext.DefaultOrgId;
    private readonly SqliteConnection _conn = new("Data Source=:memory:");
    private AppDbContext _db = null!;
    private VehicleService _svc = null!;

    public async Task InitializeAsync()
    {
        await _conn.OpenAsync();
        _db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_conn).Options);
        await _db.Database.EnsureCreatedAsync();
        _svc = new VehicleService(_db, new TenantContext());
        _db.Vehicles.AddRange(new Vehicle { OrgId = Org, Vin = "V1", Model = "Creta", PdiStatus = "Passed" }, new Vehicle { OrgId = Org, Vin = "V2", Model = "Creta", PdiStatus = "Passed" });
        await _db.SaveChangesAsync();
    }

    public async Task DisposeAsync() { await _db.DisposeAsync(); await _conn.DisposeAsync(); }

    private static CreateDoDto Do(string dealer, string vin, string? no = null) => new(dealer, [vin], no);

    [Fact]
    public async Task DeliveryOrder_RespectsOtherDealersAllocationAndReservation()
    {
        await _svc.AllocateAsync("V1", "VN001");
        await Assert.ThrowsAsync<InvalidOperationException>(() => _svc.CreateDeliveryOrderAsync(Do("VN002", "V1")));
        _db.VehicleReservations.Add(new VehicleReservation { OrgId = Org, ReservationNo = "R1", Vin = "V2", DealerCode = "VN001", Status = "Active", ExpiresAt = DateTime.Now.AddDays(1) });
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => _svc.CreateDeliveryOrderAsync(Do("VN002", "V2")));
        await _svc.CreateDeliveryOrderAsync(Do("VN001", "V1", "DO1"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => _svc.CreateDeliveryOrderAsync(Do("VN001", "V2", "DO1")));
    }

    [Fact]
    public async Task Deliver_IsBlocked_WhenRecallStopsSaleAfterOrderWasMade()
    {
        await _svc.CreateDeliveryOrderAsync(Do("VN001", "V1", "DO1"));
        var recall = new RecallCampaign { OrgId = Org, Code = "RC1", Title = "Phanh", Severity = "SafetyStopSale", Status = "Open" };
        _db.Recalls.Add(recall);
        await _db.SaveChangesAsync();
        var line = new VehicleRecall { OrgId = Org, CampaignId = recall.Id, Vin = "V1", Status = "Notified" };
        _db.VehicleRecalls.Add(line);
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => _svc.DeliverAsync("DO1", new DeliverDto(null, null, null)));
        Assert.Contains("\"hasOpenRecall\":true", System.Text.Json.JsonSerializer.Serialize(await _svc.PublicLookupAsync("V1")));
        line.Status = "Done";
        await _db.SaveChangesAsync();
        Assert.NotNull(await _svc.DeliverAsync("DO1", new DeliverDto("Khách", null, null)));
        await Assert.ThrowsAsync<InvalidOperationException>(() => new EnterpriseFlowService(_db, new TenantContext()).TransitionLifecycleAsync("V1", new LifecycleTransitionDto("YardIn", null, null, null, null, null, null, null)));
    }

    [Fact]
    public async Task Recall_StaysOpen_WhileNotifiedCarIsNotFixed()
    {
        await _svc.CreateRecallAsync(new CreateRecallDto("RC2", "Túi khí", null, null, null, ["V1", "V2"]));
        (await _db.VehicleRecalls.SingleAsync(x => x.Vin == "V2")).Status = "Notified";
        await _db.SaveChangesAsync();
        await _svc.MarkRecallDoneAsync("RC2", new RecallDoneDto("V1", "Xưởng 1"));
        Assert.Equal("Open", (await _db.Recalls.SingleAsync(r => r.Code == "RC2")).Status);
    }

    [Fact]
    public async Task Claim_NeedsReturnedParts_AndIsNotPaidOutsideItsBatch()
    {
        _db.Claims.AddRange(
            new WarrantyClaim { OrgId = Org, ClaimNo = "C1", Vin = "V1", Status = "Approved", RequiresRma = true, RmaStatus = "PendingReturn" },
            new WarrantyClaim { OrgId = Org, ClaimNo = "C2", Vin = "V1", Status = "Approved", SettlementBatchNo = "WSB1" });
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => _svc.SettleClaimAsync("C1"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => _svc.SettleClaimAsync("C2"));
    }

    [Fact]
    public async Task Retrieve_CannotBringSoldCarBackToStock()
    {
        await _svc.AllocateAsync("V1", "VN001");
        await _svc.CreateCarRetrieveAsync(new CreateCarRetrieveDto("VN001", ["V1"], null, null, "RT1"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => _svc.CreateCarRetrieveAsync(new CreateCarRetrieveDto("VN001", ["V1"], null, null, "RT2")));
        await _svc.CarRetrieveTransitionAsync("RT1", "approve", null);
        (await _db.Vehicles.SingleAsync(v => v.Vin == "V1")).Status = VehicleStatus.Delivered;
        await _db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => _svc.CarRetrieveTransitionAsync("RT1", "receive", null));
    }

    [Fact]
    public void RequestGuard_RejectsMissingList() => Assert.NotNull(RequestGuard.Check(new CreateDoDto("VN001", null!, null)));
}
