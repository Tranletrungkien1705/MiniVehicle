using Microsoft.EntityFrameworkCore;
using MiniVehicle.Models;

namespace MiniVehicle.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> opt) : DbContext(opt)
{
    public DbSet<Org> Orgs => Set<Org>();
    public DbSet<Vehicle> Vehicles => Set<Vehicle>();
    public DbSet<DeliveryOrder> DeliveryOrders => Set<DeliveryOrder>();
    public DbSet<DeliveryOrderLine> DeliveryOrderLines => Set<DeliveryOrderLine>();
    public DbSet<VehicleEvent> Events => Set<VehicleEvent>();
    public DbSet<RecallCampaign> Recalls => Set<RecallCampaign>();
    public DbSet<VehicleRecall> VehicleRecalls => Set<VehicleRecall>();
    public DbSet<WarrantyClaim> Claims => Set<WarrantyClaim>();
    public DbSet<DocRequest> DocRequests => Set<DocRequest>();
    public DbSet<StockTransfer> Transfers => Set<StockTransfer>();
    public DbSet<DeliveryMinutes> DeliveryMinutes => Set<DeliveryMinutes>();
    public DbSet<CarRetrieve> CarRetrieves => Set<CarRetrieve>();
    public DbSet<CarRetrieveLine> CarRetrieveLines => Set<CarRetrieveLine>();
    public DbSet<TransportRequest> TransportRequests => Set<TransportRequest>();
    public DbSet<TransportRequestLine> TransportRequestLines => Set<TransportRequestLine>();

    // Master Data & Deep Lifecycle Tables
    public DbSet<VehicleModelMaster> VehicleModels => Set<VehicleModelMaster>();
    public DbSet<ColorMaster> ColorMasters => Set<ColorMaster>();
    public DbSet<StorageYard> StorageYards => Set<StorageYard>();
    public DbSet<DealerMaster> Dealers => Set<DealerMaster>();
    public DbSet<WarrantyPolicyMaster> WarrantyPolicies => Set<WarrantyPolicyMaster>();
    public DbSet<TransporterMaster> Transporters => Set<TransporterMaster>();
    public DbSet<PdiChecklistTemplate> PdiTemplates => Set<PdiChecklistTemplate>();
    public DbSet<PdiInspectionRecord> PdiRecords => Set<PdiInspectionRecord>();
    public DbSet<FleetTelemetryLog> FleetTelemetryLogs => Set<FleetTelemetryLog>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Org>().HasIndex(x => x.ApiKey).IsUnique();
        b.Entity<Vehicle>().HasIndex(x => new { x.OrgId, x.Vin }).IsUnique();
        b.Entity<Vehicle>().Property(x => x.Status).HasConversion<int>();
        b.Entity<DeliveryOrder>().HasIndex(x => new { x.OrgId, x.DoNo }).IsUnique();
        b.Entity<DeliveryMinutes>().HasIndex(x => new { x.OrgId, x.DlvMnNo }).IsUnique();
        b.Entity<CarRetrieve>().HasIndex(x => new { x.OrgId, x.RetrieveNo }).IsUnique();
        b.Entity<TransportRequest>().HasIndex(x => new { x.OrgId, x.TransportReqNo }).IsUnique();

        b.Entity<VehicleModelMaster>().HasIndex(x => new { x.OrgId, x.SpecCode }).IsUnique();
        b.Entity<ColorMaster>().HasIndex(x => new { x.OrgId, x.ColorCode }).IsUnique();
        b.Entity<StorageYard>().HasIndex(x => new { x.OrgId, x.StorageCode }).IsUnique();
        b.Entity<DealerMaster>().HasIndex(x => new { x.OrgId, x.DealerCode }).IsUnique();
        b.Entity<WarrantyPolicyMaster>().HasIndex(x => new { x.OrgId, x.PolicyCode }).IsUnique();
        b.Entity<TransporterMaster>().HasIndex(x => new { x.OrgId, x.TransporterCode }).IsUnique();
        b.Entity<PdiChecklistTemplate>().HasIndex(x => new { x.OrgId, x.TemplateCode, x.ItemCode }).IsUnique();
        b.Entity<PdiInspectionRecord>().HasIndex(x => new { x.OrgId, x.RecordNo }).IsUnique();
    }
}
