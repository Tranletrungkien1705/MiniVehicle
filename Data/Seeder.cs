using Microsoft.EntityFrameworkCore;
using MiniVehicle.Models;
using Serilog;

namespace MiniVehicle.Data;

public static class Seeder
{
    public static async Task SeedAsync(AppDbContext db)
    {
        await db.Database.EnsureCreatedAsync();
        await VinaCore.Data.VinaEfSchemaHealer.EnsureSchemaAsync(db);
        await MigrateSqliteAutoAsync(db);
        await MigrateAsync(db);

        var org = TenantContext.DefaultOrgId;
        if (!await db.Orgs.AnyAsync(o => o.Id == org))
        {
            db.Orgs.Add(new Org { Id = org, Name = "Trung tâm Phân phối Xe Miền Bắc", ApiKey = "demo-vehicle" });
            await db.SaveChangesAsync();
        }

        await SeedRichEnterpriseDataAsync(db);
    }

    public static async Task SeedRichEnterpriseDataAsync(AppDbContext db)
    {
        var org = TenantContext.DefaultOrgId;
        var now = DateTime.Now;

        // 0. Master Data: Dòng xe & Phiên bản
        var modelSeeds = new List<VehicleModelMaster>
        {
            new() { OrgId = org, ModelCode = "ACCENT", ModelName = "Accent 1.5 AT", SpecCode = "ACC-SPE", SpecName = "1.5 AT Đặc Biệt", Segment = "Sedan", FuelType = "ICE", EngineCc = 1497, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 465_000_000m, MsrpPrice = 529_000_000m },
            new() { OrgId = org, ModelCode = "ACCENT", ModelName = "Accent 1.5 AT", SpecCode = "ACC-PRE", SpecName = "1.5 AT Cao cấp", Segment = "Sedan", FuelType = "ICE", EngineCc = 1497, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 498_000_000m, MsrpPrice = 569_000_000m },
            new() { OrgId = org, ModelCode = "CRETA", ModelName = "Creta 1.5", SpecCode = "CRE-SPE", SpecName = "1.5 Đặc Biệt", Segment = "SUV", FuelType = "ICE", EngineCc = 1497, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 572_000_000m, MsrpPrice = 650_000_000m },
            new() { OrgId = org, ModelCode = "CRETA", ModelName = "Creta 1.5", SpecCode = "CRE-PRE", SpecName = "1.5 Cao cấp", Segment = "SUV", FuelType = "ICE", EngineCc = 1497, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 618_000_000m, MsrpPrice = 699_000_000m },
            new() { OrgId = org, ModelCode = "TUCSON", ModelName = "Tucson", SpecCode = "TUC-SPE", SpecName = "2.0 Xăng Đặc Biệt", Segment = "SUV", FuelType = "ICE", EngineCc = 1999, WarrantyMonths = 60, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 755_000_000m, MsrpPrice = 859_000_000m },
            new() { OrgId = org, ModelCode = "TUCSON", ModelName = "Tucson", SpecCode = "TUC-TRB", SpecName = "1.6 Turbo HTRAC", Segment = "SUV", FuelType = "ICE", EngineCc = 1598, WarrantyMonths = 60, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 865_000_000m, MsrpPrice = 979_000_000m },
            new() { OrgId = org, ModelCode = "TUCSON", ModelName = "Tucson", SpecCode = "TUC-DSL", SpecName = "2.0 Dầu Đặc Biệt", Segment = "SUV", FuelType = "ICE", EngineCc = 1995, WarrantyMonths = 60, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 845_000_000m, MsrpPrice = 959_000_000m },
            new() { OrgId = org, ModelCode = "SANTAFE", ModelName = "Santa Fe", SpecCode = "SF25-CAL", SpecName = "2.5 Calligraphy HTRAC", Segment = "SUV", FuelType = "ICE", EngineCc = 2497, WarrantyMonths = 60, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 1_195_000_000m, MsrpPrice = 1_365_000_000m },
            new() { OrgId = org, ModelCode = "SANTAFE", ModelName = "Santa Fe Hybrid", SpecCode = "SF-HEV", SpecName = "1.6T Hybrid", Segment = "SUV", FuelType = "HEV", EngineCc = 1598, BatteryKwh = 1.49m, WarrantyMonths = 60, WarrantyKm = 100_000, EvBatteryWarrantyMonths = 96, InspectionCycleMonths = 36, WholesalePrice = 1_240_000_000m, MsrpPrice = 1_395_000_000m },
            new() { OrgId = org, ModelCode = "CUSTIN", ModelName = "Custin", SpecCode = "CUS-SPE", SpecName = "1.5T Đặc Biệt", Segment = "MPV", FuelType = "ICE", EngineCc = 1497, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 815_000_000m, MsrpPrice = 925_000_000m },
            new() { OrgId = org, ModelCode = "CUSTIN", ModelName = "Custin", SpecCode = "CUS-PRE", SpecName = "2.0T Cao cấp", Segment = "MPV", FuelType = "ICE", EngineCc = 1975, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 895_000_000m, MsrpPrice = 999_000_000m },
            new() { OrgId = org, ModelCode = "PALISADE", ModelName = "Palisade", SpecCode = "PAL-EXC", SpecName = "2.2D Exclusive", Segment = "SUV", FuelType = "ICE", EngineCc = 2199, WarrantyMonths = 60, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 1_310_000_000m, MsrpPrice = 1_469_000_000m },
            new() { OrgId = org, ModelCode = "PALISADE", ModelName = "Palisade", SpecCode = "PAL-PRE", SpecName = "2.2D Prestige", Segment = "SUV", FuelType = "ICE", EngineCc = 2199, WarrantyMonths = 60, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 1_420_000_000m, MsrpPrice = 1_589_000_000m },
            new() { OrgId = org, ModelCode = "IONIQ5", ModelName = "IONIQ 5 EV", SpecCode = "IQ5-EXC", SpecName = "Exclusive 72.6kWh", Segment = "EV", FuelType = "BEV", BatteryKwh = 72.6m, WarrantyMonths = 60, WarrantyKm = 100_000, EvBatteryWarrantyMonths = 96, InspectionCycleMonths = 36, WholesalePrice = 1_160_000_000m, MsrpPrice = 1_300_000_000m },
            new() { OrgId = org, ModelCode = "IONIQ5", ModelName = "IONIQ 5 EV", SpecCode = "IQ5-PRE", SpecName = "Prestige 72.6kWh", Segment = "EV", FuelType = "BEV", BatteryKwh = 72.6m, WarrantyMonths = 60, WarrantyKm = 100_000, EvBatteryWarrantyMonths = 96, InspectionCycleMonths = 36, WholesalePrice = 1_295_000_000m, MsrpPrice = 1_450_000_000m },
            new() { OrgId = org, ModelCode = "ELANTRA", ModelName = "Elantra", SpecCode = "ELA-N", SpecName = "1.6 Turbo N-Line", Segment = "Sedan", FuelType = "ICE", EngineCc = 1598, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 699_000_000m, MsrpPrice = 799_000_000m },
            new() { OrgId = org, ModelCode = "ELANTRA", ModelName = "Elantra", SpecCode = "ELA-PRE", SpecName = "2.0 AT Cao cấp", Segment = "Sedan", FuelType = "ICE", EngineCc = 1999, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 635_000_000m, MsrpPrice = 729_000_000m },
            new() { OrgId = org, ModelCode = "STARGAZER", ModelName = "Stargazer X", SpecCode = "STG-PRE", SpecName = "1.5 Cao cấp", Segment = "MPV", FuelType = "ICE", EngineCc = 1497, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 515_000_000m, MsrpPrice = 599_000_000m },
            new() { OrgId = org, ModelCode = "STARGAZER", ModelName = "Stargazer", SpecCode = "STG-STD", SpecName = "1.5 Tiêu chuẩn", Segment = "MPV", FuelType = "ICE", EngineCc = 1497, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 445_000_000m, MsrpPrice = 499_000_000m },
            new() { OrgId = org, ModelCode = "VENUE", ModelName = "Venue", SpecCode = "VEN-SPE", SpecName = "1.0 Turbo Đặc Biệt", Segment = "SUV", FuelType = "ICE", EngineCc = 998, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 485_000_000m, MsrpPrice = 549_000_000m },
            new() { OrgId = org, ModelCode = "I10", ModelName = "Grand i10", SpecCode = "I10-SED", SpecName = "1.2 AT Sedan", Segment = "Sedan", FuelType = "ICE", EngineCc = 1197, WarrantyMonths = 36, WarrantyKm = 100_000, InspectionCycleMonths = 36, WholesalePrice = 385_000_000m, MsrpPrice = 455_000_000m }
        };
        foreach (var m in modelSeeds)
            if (!await db.VehicleModels.AnyAsync(x => x.OrgId == org && x.SpecCode == m.SpecCode))
                db.VehicleModels.Add(m);

        var colorSeeds = new List<ColorMaster>
        {
            new() { OrgId = org, ColorCode = "WHT-PRL", ColorNameVi = "Trắng Ngọc Trai", ColorHex = "#F8FAFC", PaintType = "Pearl", InteriorTrimCode = "BLK-LTH", SurchargeVnd = 5_000_000m },
            new() { OrgId = org, ColorCode = "BLK-OBD", ColorNameVi = "Đen Ngọc Trai", ColorHex = "#0F172A", PaintType = "Pearl", InteriorTrimCode = "BRN-LTH", SurchargeVnd = 5_000_000m },
            new() { OrgId = org, ColorCode = "SLV-MET", ColorNameVi = "Bạc Kim Loại", ColorHex = "#CBD5E1", PaintType = "Metallic", InteriorTrimCode = "BLK-FAB", SurchargeVnd = 0m },
            new() { OrgId = org, ColorCode = "GRY-TIT", ColorNameVi = "Xám Titan", ColorHex = "#64748B", PaintType = "Metallic", InteriorTrimCode = "GRY-LTH", SurchargeVnd = 0m },
            new() { OrgId = org, ColorCode = "BLU-OCN", ColorNameVi = "Xanh Dương", ColorHex = "#1D4ED8", PaintType = "Metallic", InteriorTrimCode = "BLK-LTH", SurchargeVnd = 0m },
            new() { OrgId = org, ColorCode = "RED-CYN", ColorNameVi = "Đỏ Đô", ColorHex = "#B91C1C", PaintType = "Pearl", InteriorTrimCode = "BLK-LTH", SurchargeVnd = 3_000_000m },
            new() { OrgId = org, ColorCode = "GRN-FOR", ColorNameVi = "Xanh Rừng", ColorHex = "#14532D", PaintType = "Matte", InteriorTrimCode = "BRN-LTH", SurchargeVnd = 8_000_000m },
            new() { OrgId = org, ColorCode = "GLD-SND", ColorNameVi = "Vàng Cát", ColorHex = "#D97706", PaintType = "Metallic", InteriorTrimCode = "BEI-LTH", SurchargeVnd = 0m }
        };
        foreach (var c in colorSeeds)
            if (!await db.ColorMasters.AnyAsync(x => x.OrgId == org && x.ColorCode == c.ColorCode))
                db.ColorMasters.Add(c);

        var yardSeeds = new List<StorageYard>
        {
            new() { OrgId = org, StorageCode = "KHO-NB01", StorageName = "Kho Nhà máy Ninh Bình 01", YardType = "Plant", Region = "North", ProvinceCode = "NB", Address = "KCN Gián Khẩu, Gia Viễn, Ninh Bình", TotalSlots = 500, OccupiedSlots = 142, HasPdiBay = true, HasEvCharger = true, ManagerName = "Nguyễn Văn Bình", ManagerPhone = "0904112233" },
            new() { OrgId = org, StorageCode = "KHO-NB02", StorageName = "Kho Nhà máy Ninh Bình 02 (Bãi mở rộng)", YardType = "Plant", Region = "North", ProvinceCode = "NB", Address = "KCN Khánh Phú, Yên Khánh, Ninh Bình", TotalSlots = 350, OccupiedSlots = 88, HasPdiBay = true, HasEvCharger = false, ManagerName = "Trần Mạnh Dũng", ManagerPhone = "0904223344" },
            new() { OrgId = org, StorageCode = "KHO-HP01", StorageName = "Bãi Cảng Tân Vũ Hải Phòng", YardType = "Port", Region = "North", ProvinceCode = "HP", Address = "Cảng Tân Vũ, Hải An, Hải Phòng", TotalSlots = 400, OccupiedSlots = 65, HasPdiBay = false, HasEvCharger = true, ManagerName = "Phạm Văn Hải", ManagerPhone = "0912334455" },
            new() { OrgId = org, StorageCode = "KHO-DN01", StorageName = "Kho Trung chuyển Miền Trung Đà Nẵng", YardType = "RegionalHub", Region = "Central", ProvinceCode = "DN", Address = "KCN Hòa Khánh, Liên Chiểu, Đà Nẵng", TotalSlots = 220, OccupiedSlots = 54, HasPdiBay = true, HasEvCharger = true, ManagerName = "Lê Minh Khoa", ManagerPhone = "0905667788" },
            new() { OrgId = org, StorageCode = "KHO-HCM01", StorageName = "Kho Tổng Miền Nam Cát Lái", YardType = "RegionalHub", Region = "South", ProvinceCode = "HCM", Address = "Đường Võ Chí Công, TP. Thủ Đức, TP.HCM", TotalSlots = 450, OccupiedSlots = 119, HasPdiBay = true, HasEvCharger = true, ManagerName = "Trần Tùng", ManagerPhone = "0908998877" },
            new() { OrgId = org, StorageCode = "DL-VN001", StorageName = "Bãi Xe Đại lý Cầu Giấy", YardType = "DealerYard", Region = "North", ProvinceCode = "HN", Address = "99 Phạm Hùng, Cầu Giấy, Hà Nội", TotalSlots = 80, OccupiedSlots = 24, HasPdiBay = true, HasEvCharger = true, ManagerName = "Lê Quang Huy", ManagerPhone = "0988776655" }
        };
        foreach (var y in yardSeeds)
            if (!await db.StorageYards.AnyAsync(x => x.OrgId == org && x.StorageCode == y.StorageCode))
                db.StorageYards.Add(y);

        var dealerSeeds = new List<DealerMaster>
        {
            new() { OrgId = org, DealerCode = "VN001", DealerName = "Đại lý Ô tô Cầu Giấy 3S", DealerTier = "3S", TaxCode = "0102345678", Region = "North", ProvinceCode = "HN", Address = "99 Phạm Hùng, Cầu Giấy, Hà Nội", DefaultStorageCode = "KHO-NB01", CreditLimitVnd = 50_000_000_000m, CurrentArVnd = 18_500_000_000m, ContactPerson = "Nguyễn Thành Đạt", Phone = "02437668899", Email = "sales@vn001.example.vn" },
            new() { OrgId = org, DealerCode = "VN002", DealerName = "Đại lý Ô tô Giải Phóng 3S", DealerTier = "3S", TaxCode = "0103456789", Region = "North", ProvinceCode = "HN", Address = "685 Giải Phóng, Hoàng Mai, Hà Nội", DefaultStorageCode = "KHO-NB01", CreditLimitVnd = 40_000_000_000m, CurrentArVnd = 12_400_000_000m, ContactPerson = "Đỗ Thị Lan", Phone = "02436648888", Email = "sales@vn002.example.vn" },
            new() { OrgId = org, DealerCode = "VN003", DealerName = "Đại lý Ô tô Quận 7 Nam Sài Gòn", DealerTier = "3S", TaxCode = "0304567890", Region = "South", ProvinceCode = "HCM", Address = "742 Nguyễn Văn Linh, Quận 7, TP.HCM", DefaultStorageCode = "KHO-HCM01", CreditLimitVnd = 60_000_000_000m, CurrentArVnd = 24_000_000_000m, ContactPerson = "Mai Lan Anh", Phone = "02854117799", Email = "sales@vn003.example.vn" },
            new() { OrgId = org, DealerCode = "VN004", DealerName = "Đại lý Ô tô Hải Phòng 3S", DealerTier = "3S", TaxCode = "0205678901", Region = "North", ProvinceCode = "HP", Address = "742 Nguyễn Văn Linh, Lê Chân, Hải Phòng", DefaultStorageCode = "KHO-HP01", CreditLimitVnd = 30_000_000_000m, CurrentArVnd = 9_200_000_000m, ContactPerson = "Hoàng Văn Nam", Phone = "02253778899", Email = "sales@vn004.example.vn" },
            new() { OrgId = org, DealerCode = "VN005", DealerName = "Đại lý Ô tô Bình Dương 3S", DealerTier = "3S", TaxCode = "3706789012", Region = "South", ProvinceCode = "BD", Address = "Đại lộ Bình Dương, Thuận An, Bình Dương", DefaultStorageCode = "KHO-HCM01", CreditLimitVnd = 35_000_000_000m, CurrentArVnd = 14_800_000_000m, ContactPerson = "Võ Văn Kiệt", Phone = "02743889900", Email = "sales@vn005.example.vn" },
            new() { OrgId = org, DealerCode = "VN006", DealerName = "Đại lý Ô tô Đà Nẵng 2S", DealerTier = "2S", TaxCode = "0407890123", Region = "Central", ProvinceCode = "DN", Address = "158 Điện Biên Phủ, Thanh Khê, Đà Nẵng", DefaultStorageCode = "KHO-DN01", CreditLimitVnd = 25_000_000_000m, CurrentArVnd = 24_800_000_000m, IsDeliveryBlocked = false, ContactPerson = "Trương Minh Tuấn", Phone = "02363665544", Email = "sales@vn006.example.vn" }
        };
        foreach (var d in dealerSeeds)
            if (!await db.Dealers.AnyAsync(x => x.OrgId == org && x.DealerCode == d.DealerCode))
                db.Dealers.Add(d);

        var wpSeeds = new List<WarrantyPolicyMaster>
        {
            new() { OrgId = org, PolicyCode = "WP-STD-36", PolicyName = "Bảo hành Tiêu chuẩn Xe Du lịch (36T / 100k km)", ModelCode = "ALL", ComponentGroup = "Basic", DurationMonths = 36, MileageLimitKm = 100_000, AutoApproveLimitVnd = 5_000_000m, RequireRmaAboveVnd = 15_000_000m, HourlyRateVnd = 450_000m },
            new() { OrgId = org, PolicyCode = "WP-SUV-60", PolicyName = "Bảo hành Mở rộng SUV (60T / 100k km)", ModelCode = "TUCSON/SANTAFE/PALISADE", ComponentGroup = "Powertrain", DurationMonths = 60, MileageLimitKm = 100_000, AutoApproveLimitVnd = 5_000_000m, RequireRmaAboveVnd = 20_000_000m, HourlyRateVnd = 520_000m },
            new() { OrgId = org, PolicyCode = "WP-EV-BAT96", PolicyName = "Bảo hành Pin Cao áp EV/HEV (96T / 160k km)", ModelCode = "IONIQ5", ComponentGroup = "EvBattery", DurationMonths = 96, MileageLimitKm = 160_000, AutoApproveLimitVnd = 10_000_000m, RequireRmaAboveVnd = 30_000_000m, HourlyRateVnd = 650_000m },
            new() { OrgId = org, PolicyCode = "WP-PAINT-24", PolicyName = "Bảo hành Sơn & Chống gỉ Thân vỏ (24T)", ModelCode = "ALL", ComponentGroup = "Paint", DurationMonths = 24, MileageLimitKm = 60_000, AutoApproveLimitVnd = 3_000_000m, RequireRmaAboveVnd = 10_000_000m, HourlyRateVnd = 400_000m },
            new() { OrgId = org, PolicyCode = "WP-CONS-12", PolicyName = "Bảo hành Vật tư Tiêu hao & Ắc quy 12V (12T)", ModelCode = "ALL", ComponentGroup = "Consumable", DurationMonths = 12, MileageLimitKm = 20_000, AutoApproveLimitVnd = 2_000_000m, RequireRmaAboveVnd = 5_000_000m, HourlyRateVnd = 350_000m }
        };
        foreach (var wp in wpSeeds)
            if (!await db.WarrantyPolicies.AnyAsync(x => x.OrgId == org && x.PolicyCode == wp.PolicyCode))
                db.WarrantyPolicies.Add(wp);

        var trpSeeds = new List<TransporterMaster>
        {
            new() { OrgId = org, TransporterCode = "TRACO-MB", CompanyName = "Công ty Vận tải Ô tô Miền Bắc TRACO", TaxCode = "0108112233", ContractNo = "HDVC-2026-08", TruckPlateNo = "29C-778.12", TrailerCapacity = 6, DriverName = "Phạm Minh Tuấn", DriverPhone = "0904556677", SlaOnTimeTargetPct = 96m, RatePerVehicleVnd = 3_800_000m },
            new() { OrgId = org, TransporterCode = "NYK-AUTO", CompanyName = "NYK Auto Logistics Việt Nam", TaxCode = "0309223344", ContractNo = "HDVC-2026-11", TruckPlateNo = "30H-556.90", TrailerCapacity = 8, DriverName = "Trần Đức Mạnh", DriverPhone = "0915223344", SlaOnTimeTargetPct = 98m, RatePerVehicleVnd = 4_500_000m },
            new() { OrgId = org, TransporterCode = "LOGI-NAM", CompanyName = "Logistics Xe lồng Phương Nam", TaxCode = "0311445566", ContractNo = "HDVC-2026-15", TruckPlateNo = "51D-442.18", TrailerCapacity = 6, DriverName = "Nguyễn Hoàng Sơn", DriverPhone = "0908112299", SlaOnTimeTargetPct = 94m, RatePerVehicleVnd = 4_200_000m },
            new() { OrgId = org, TransporterCode = "MT-TRANS", CompanyName = "Vận tải Trung Bộ Express", TaxCode = "0402556677", ContractNo = "HDVC-2026-19", TruckPlateNo = "43C-229.45", TrailerCapacity = 4, DriverName = "Lê Văn Phước", DriverPhone = "0905778899", SlaOnTimeTargetPct = 92m, RatePerVehicleVnd = 4_900_000m }
        };
        foreach (var tp in trpSeeds)
            if (!await db.Transporters.AnyAsync(x => x.OrgId == org && x.TransporterCode == tp.TransporterCode))
                db.Transporters.Add(tp);

        var pdiTplSeeds = new List<PdiChecklistTemplate>
        {
            new() { OrgId = org, TemplateCode = "PDI-STD-2026", FuelTypeScope = "ALL", GroupName = "Ngoại thất", ItemCode = "EXT-01", ItemName = "Bề mặt sơn, khe hở thân vỏ & kính chắn gió", Severity = "Major", ExpectedSpec = "Không xước/móp", SortOrder = 1 },
            new() { OrgId = org, TemplateCode = "PDI-STD-2026", FuelTypeScope = "ALL", GroupName = "Ngoại thất", ItemCode = "EXT-02", ItemName = "Hệ thống đèn chiếu sáng, xi-nhan & gạt mưa", Severity = "Critical", ExpectedSpec = "Hoạt động 100%", SortOrder = 2 },
            new() { OrgId = org, TemplateCode = "PDI-STD-2026", FuelTypeScope = "ALL", GroupName = "Khung gầm & Lốp", ItemCode = "CHS-01", ItemName = "Áp suất 4 lốp & lốp dự phòng (2.3–2.5 bar)", Severity = "Major", ExpectedSpec = "2.3–2.5 bar", SortOrder = 3 },
            new() { OrgId = org, TemplateCode = "PDI-STD-2026", FuelTypeScope = "ALL", GroupName = "Khung gầm & Lốp", ItemCode = "CHS-02", ItemName = "Hệ thống phanh ABS/EPB & lực siết ốc bánh xe", Severity = "Critical", ExpectedSpec = "110–120 Nm", SortOrder = 4 },
            new() { OrgId = org, TemplateCode = "PDI-STD-2026", FuelTypeScope = "ICE", GroupName = "Động cơ & Dung dịch", ItemCode = "ENG-01", ItemName = "Mức dầu động cơ, nước làm mát & dầu phanh", Severity = "Critical", ExpectedSpec = "Giữa Min-Max", SortOrder = 5 },
            new() { OrgId = org, TemplateCode = "PDI-STD-2026", FuelTypeScope = "BEV", GroupName = "Pin cao áp EV", ItemCode = "EV-01", ItemName = "Đo SOH% pin cao áp & kiểm tra cân bằng cell", Severity = "Critical", ExpectedSpec = "SOH >= 98%", SortOrder = 6 },
            new() { OrgId = org, TemplateCode = "PDI-STD-2026", FuelTypeScope = "BEV", GroupName = "Pin cao áp EV", ItemCode = "EV-02", ItemName = "Kiểm tra cổng sạc AC/DC & bộ sạc di động V2L", Severity = "Major", ExpectedSpec = "Đủ cáp & sạc OK", SortOrder = 7 },
            new() { OrgId = org, TemplateCode = "PDI-STD-2026", FuelTypeScope = "ALL", GroupName = "Nội thất & Điện", ItemCode = "INT-01", ItemName = "Màn hình AVN, điều hòa, camera 360 & cảm biến", Severity = "Major", ExpectedSpec = "Không lỗi DTC", SortOrder = 8 },
            new() { OrgId = org, TemplateCode = "PDI-STD-2026", FuelTypeScope = "ALL", GroupName = "Phụ kiện & Hồ sơ", ItemCode = "DOC-01", ItemName = "Đủ 2 chìa khóa Smartkey, sổ BH & sách HDSD", Severity = "Critical", ExpectedSpec = "2 chìa + đủ sổ", SortOrder = 9 },
            new() { OrgId = org, TemplateCode = "PDI-STD-2026", FuelTypeScope = "ALL", GroupName = "Phụ kiện & Hồ sơ", ItemCode = "DOC-02", ItemName = "Bộ đồ nghề kích lốp, móc kéo & tam giác phản quang", Severity = "Minor", ExpectedSpec = "Đầy đủ nguyên tem", SortOrder = 10 }
        };
        foreach (var pt in pdiTplSeeds)
            if (!await db.PdiTemplates.AnyAsync(x => x.OrgId == org && x.TemplateCode == pt.TemplateCode && x.ItemCode == pt.ItemCode))
                db.PdiTemplates.Add(pt);

        // 0b. Wave 2-3 Master Data (Routes, FRT Rates, Registration Centers, Fee Schedules, Owners, Fleets, Maintenance Plans)
        var routeSeeds = new List<TransportRouteMaster>
        {
            new() { OrgId = org, RouteCode = "RT-NB-HN", RouteName = "Nhà máy Ninh Bình → Hà Nội Hub", FromStorageCode = "KHO-NB01", ToStorageCode = "DL-VN001", DistanceKm = 98, StandardSlaHours = 12, RatePerVehicleVnd = 3_800_000m, FullTruckRateVnd = 19_500_000m, TollFeeVnd = 360_000m },
            new() { OrgId = org, RouteCode = "RT-NB-HP", RouteName = "Ninh Bình → Cảng Hải Phòng / ĐL VN004", FromStorageCode = "KHO-NB01", ToStorageCode = "KHO-HP01", DistanceKm = 138, StandardSlaHours = 16, RatePerVehicleVnd = 4_100_000m, FullTruckRateVnd = 21_500_000m, TollFeeVnd = 420_000m },
            new() { OrgId = org, RouteCode = "RT-NB-DN", RouteName = "Ninh Bình → Kho Trung chuyển Đà Nẵng", FromStorageCode = "KHO-NB01", ToStorageCode = "KHO-DN01", DistanceKm = 685, StandardSlaHours = 48, RatePerVehicleVnd = 7_500_000m, FullTruckRateVnd = 40_000_000m, TollFeeVnd = 1_450_000m },
            new() { OrgId = org, RouteCode = "RT-NB-HCM", RouteName = "Ninh Bình → Kho Tổng Miền Nam Cát Lái", FromStorageCode = "KHO-NB01", ToStorageCode = "KHO-HCM01", DistanceKm = 1610, StandardSlaHours = 96, RatePerVehicleVnd = 11_800_000m, FullTruckRateVnd = 64_000_000m, TollFeeVnd = 3_200_000m },
            new() { OrgId = org, RouteCode = "RT-HCM-BD", RouteName = "Cát Lái TP.HCM → Đại lý Bình Dương VN005", FromStorageCode = "KHO-HCM01", ToStorageCode = "DL-VN005", DistanceKm = 42, StandardSlaHours = 8, RatePerVehicleVnd = 2_900_000m, FullTruckRateVnd = 14_500_000m, TollFeeVnd = 180_000m }
        };
        foreach (var rt in routeSeeds)
            if (!await db.TransportRoutes.AnyAsync(x => x.OrgId == org && x.RouteCode == rt.RouteCode))
                db.TransportRoutes.Add(rt);

        var frtSeeds = new List<FrtLaborRateMaster>
        {
            new() { OrgId = org, OpCode = "EL-TPMS-01", OpName = "Kiểm tra & thay cảm biến áp suất lốp TPMS", ComponentGroup = "Basic", StandardHours = 0.8m, HourlyRateTier1Vnd = 450_000m, HourlyRateTier2Vnd = 520_000m },
            new() { OrgId = org, OpCode = "BD-MIR-02", OpName = "Thay cụm mô-tơ gập gương chiếu hậu điện", ComponentGroup = "Basic", StandardHours = 1.0m, HourlyRateTier1Vnd = 450_000m, HourlyRateTier2Vnd = 520_000m },
            new() { OrgId = org, OpCode = "AVN-FW-01", OpName = "Chẩn đoán & nâng cấp phần mềm màn hình AVN", ComponentGroup = "Basic", StandardHours = 1.4m, HourlyRateTier1Vnd = 450_000m, HourlyRateTier2Vnd = 520_000m },
            new() { OrgId = org, OpCode = "EV-USB-01", OpName = "Thay bo mạch nguồn sạc nhanh USB-C PD", ComponentGroup = "EvBattery", StandardHours = 0.6m, HourlyRateTier1Vnd = 500_000m, HourlyRateTier2Vnd = 600_000m },
            new() { OrgId = org, OpCode = "PT-EGR-05", OpName = "Thay thế & hiệu chỉnh cụm van tuần hoàn khí thải EGR", ComponentGroup = "Powertrain", StandardHours = 3.5m, HourlyRateTier1Vnd = 520_000m, HourlyRateTier2Vnd = 620_000m },
            new() { OrgId = org, OpCode = "EV-BMS-08", OpName = "Kiểm tra cân bằng cell pin cao áp & cập nhật BMS", ComponentGroup = "EvBattery", StandardHours = 2.0m, HourlyRateTier1Vnd = 650_000m, HourlyRateTier2Vnd = 750_000m }
        };
        foreach (var frt in frtSeeds)
            if (!await db.FrtLaborRates.AnyAsync(x => x.OrgId == org && x.OpCode == frt.OpCode))
                db.FrtLaborRates.Add(frt);

        var centerSeeds = new List<RegistrationCenterMaster>
        {
            new() { OrgId = org, CenterCode = "CSGT-HN01", CenterName = "Phòng CSGT Công an TP. Hà Nội (Cơ sở 1)", CenterType = "CSGT", ProvinceCode = "HN", Address = "86 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội", Phone = "02439423090" },
            new() { OrgId = org, CenterCode = "CSGT-HCM01", CenterName = "Phòng CSGT Đường bộ PC08 TP.HCM", CenterType = "CSGT", ProvinceCode = "HCM", Address = "282 Nơ Trang Long, Bình Thạnh, TP.HCM", Phone = "02838034567" },
            new() { OrgId = org, CenterCode = "DK-2903V", CenterName = "Trung tâm Đăng kiểm Xe cơ giới 29-03V", CenterType = "DangKiem", ProvinceCode = "HN", Address = "3 Lê Quang Đạo, Nam Từ Liêm, Hà Nội", Phone = "02437854422" },
            new() { OrgId = org, CenterCode = "DK-5005V", CenterName = "Trung tâm Đăng kiểm Xe cơ giới 50-05V", CenterType = "DangKiem", ProvinceCode = "HCM", Address = "1143 Hồng Hà, Tân Bình, TP.HCM", Phone = "02838445511" },
            new() { OrgId = org, CenterCode = "ETAX-VN", CenterName = "Cổng Thuế điện tử Trước bạ Tổng cục Thuế (eTax)", CenterType = "ThueETax", ProvinceCode = "HN", Address = "123 Lò Đúc, Hai Bà Trưng, Hà Nội", Phone = "18001523" }
        };
        foreach (var rc in centerSeeds)
            if (!await db.RegistrationCenters.AnyAsync(x => x.OrgId == org && x.CenterCode == rc.CenterCode))
                db.RegistrationCenters.Add(rc);

        var feeSeeds = new List<RegFeeSchedule>
        {
            new() { OrgId = org, ScheduleCode = "FEE-HN-ICE", ProvinceCode = "HN", VehicleType = "Sedan/SUV <=9C", FuelType = "ICE", RegistrationTaxPct = 12m, PlateFeeVnd = 20_000_000m, InspectionFeeVnd = 350_000m, RoadFeeMonthlyVnd = 130_000m },
            new() { OrgId = org, ScheduleCode = "FEE-HN-BEV", ProvinceCode = "HN", VehicleType = "EV <=9C (TT79/NĐ10)", FuelType = "BEV", RegistrationTaxPct = 0m, PlateFeeVnd = 20_000_000m, InspectionFeeVnd = 350_000m, RoadFeeMonthlyVnd = 130_000m },
            new() { OrgId = org, ScheduleCode = "FEE-HCM-ICE", ProvinceCode = "HCM", VehicleType = "Sedan/SUV <=9C", FuelType = "ICE", RegistrationTaxPct = 10m, PlateFeeVnd = 20_000_000m, InspectionFeeVnd = 350_000m, RoadFeeMonthlyVnd = 130_000m },
            new() { OrgId = org, ScheduleCode = "FEE-DN-ICE", ProvinceCode = "DN", VehicleType = "Sedan/SUV <=9C", FuelType = "ICE", RegistrationTaxPct = 10m, PlateFeeVnd = 1_000_000m, InspectionFeeVnd = 350_000m, RoadFeeMonthlyVnd = 130_000m }
        };
        foreach (var fs in feeSeeds)
            if (!await db.RegFeeSchedules.AnyAsync(x => x.OrgId == org && x.ScheduleCode == fs.ScheduleCode))
                db.RegFeeSchedules.Add(fs);

        var ownerSeeds = new List<VehicleOwnerMaster>
        {
            new() { OrgId = org, OwnerCode = "OWN-001", OwnerType = "Personal", FullName = "Nguyễn Văn Hùng", IdentityOrTaxNo = "001089012345", Phone = "0912345678", Email = "hung.nv@example.vn", ProvinceCode = "HN", Address = "24 Trần Duy Hưng, Cầu Giấy, Hà Nội", PlateRetentionCount = 1 },
            new() { OrgId = org, OwnerCode = "OWN-002", OwnerType = "Corporate", FullName = "Công ty CP Logistics An Phát", IdentityOrTaxNo = "0105566778", Phone = "0988112233", Email = "fleet@anphatlog.vn", ProvinceCode = "HN", Address = "KCN Quang Minh, Mê Linh, Hà Nội", PlateRetentionCount = 0 },
            new() { OrgId = org, OwnerCode = "OWN-003", OwnerType = "Personal", FullName = "Trần Thị Minh Châu", IdentityOrTaxNo = "079192004411", Phone = "0903889911", Email = "chau.ttm@example.vn", ProvinceCode = "HCM", Address = "12 Nguyễn Lương Bằng, Quận 7, TP.HCM", PlateRetentionCount = 1 },
            new() { OrgId = org, OwnerCode = "OWN-004", OwnerType = "Corporate", FullName = "Công ty TNHH Công nghệ Xanh", IdentityOrTaxNo = "0108997766", Phone = "0913889977", Email = "ops@greentech.vn", ProvinceCode = "HN", Address = "Khu CNC Hòa Lạc, Thạch Thất, Hà Nội", PlateRetentionCount = 0 },
            new() { OrgId = org, OwnerCode = "OWN-005", OwnerType = "Personal", FullName = "Ngô Quang Vinh", IdentityOrTaxNo = "031086009988", Phone = "0919773344", Email = "vinh.nq@example.vn", ProvinceCode = "HP", Address = "55 Lạch Tray, Ngô Quyền, Hải Phòng", PlateRetentionCount = 1 }
        };
        foreach (var ow in ownerSeeds)
            if (!await db.VehicleOwners.AnyAsync(x => x.OrgId == org && x.OwnerCode == ow.OwnerCode))
                db.VehicleOwners.Add(ow);

        var fleetSeeds = new List<FleetGroupMaster>
        {
            new() { OrgId = org, FleetCode = "FLT-ANPHAT", FleetName = "Đội xe Điều hành An Phát Logistics", TaxCode = "0105566778", ManagerName = "Nguyễn Hoàng Nam", ManagerPhone = "0988112233", Region = "North", VehicleQuota = 25 },
            new() { OrgId = org, FleetCode = "FLT-GREENTEC", FleetName = "Đội xe Điện Xanh Hòa Lạc", TaxCode = "0108997766", ManagerName = "Trần Quốc Tuấn", ManagerPhone = "0913889977", Region = "North", VehicleQuota = 40 },
            new() { OrgId = org, FleetCode = "FLT-SAIGONVIP", FleetName = "Đội xe Đưa đón Doanh nhân Nam Sài Gòn", TaxCode = "0312008899", ManagerName = "Lê Thanh Tùng", ManagerPhone = "0909223344", Region = "South", VehicleQuota = 15 }
        };
        foreach (var fl in fleetSeeds)
            if (!await db.FleetGroups.AnyAsync(x => x.OrgId == org && x.FleetCode == fl.FleetCode))
                db.FleetGroups.Add(fl);

        var mplanSeeds = new List<MaintenancePlanMaster>
        {
            new() { OrgId = org, PlanCode = "MP-ICE-5K", ModelCode = "ALL", FuelType = "ICE", IntervalKm = 5000, IntervalMonths = 6, ServicePackageName = "Bảo dưỡng cấp nhỏ 5.000 km (Thay nhớt & kiểm tra 18 hạng mục)", EstimatedLaborHours = 1.0m, EstimatedCostVnd = 1_650_000m },
            new() { OrgId = org, PlanCode = "MP-ICE-10K", ModelCode = "ALL", FuelType = "ICE", IntervalKm = 10000, IntervalMonths = 12, ServicePackageName = "Bảo dưỡng cấp trung bình 10.000 km (Nhớt, lọc gió ĐC, đảo lốp)", EstimatedLaborHours = 1.5m, EstimatedCostVnd = 2_450_000m },
            new() { OrgId = org, PlanCode = "MP-ICE-20K", ModelCode = "ALL", FuelType = "ICE", IntervalKm = 20000, IntervalMonths = 24, ServicePackageName = "Bảo dưỡng cấp trung lớn 20.000 km (Phanh, lọc gió ĐH, vệ sinh kim phun)", EstimatedLaborHours = 2.5m, EstimatedCostVnd = 4_200_000m },
            new() { OrgId = org, PlanCode = "MP-ICE-40K", ModelCode = "ALL", FuelType = "ICE", IntervalKm = 40000, IntervalMonths = 48, ServicePackageName = "Bảo dưỡng cấp đại tu 40.000 km (Dầu hộp số, bugi, nước làm mát)", EstimatedLaborHours = 4.5m, EstimatedCostVnd = 8_900_000m },
            new() { OrgId = org, PlanCode = "MP-EV-10K", ModelCode = "IONIQ5", FuelType = "BEV", IntervalKm = 10000, IntervalMonths = 12, ServicePackageName = "Kiểm tra EV 10.000 km (SOH pin cao áp, cân bằng cell, cập nhật BMS)", EstimatedLaborHours = 1.2m, EstimatedCostVnd = 1_100_000m },
            new() { OrgId = org, PlanCode = "MP-HEV-10K", ModelCode = "SANTAFE", FuelType = "HEV", IntervalKm = 10000, IntervalMonths = 12, ServicePackageName = "Bảo dưỡng Hybrid 10.000 km (Nhớt ĐC + kiểm tra hệ thống thu hồi năng lượng)", EstimatedLaborHours = 1.8m, EstimatedCostVnd = 2_850_000m }
        };
        foreach (var mp in mplanSeeds)
            if (!await db.MaintenancePlans.AnyAsync(x => x.OrgId == org && x.PlanCode == mp.PlanCode))
                db.MaintenancePlans.Add(mp);

        await db.SaveChangesAsync();

        // 1. Backfill 22 xe theo số khung VIN (idempotent theo Vin, bao gồm tuổi tồn kho >60d để BI Aging có dữ liệu thật)
        var seedVehicles = new List<Vehicle>
        {
            new() { OrgId = org, Vin = "KMHCT41DBRU000001", Model = "Accent 1.5 AT Đặc Biệt", SpecCode = "ACC-SPE", StorageCode = "KHO-NB01", Color = "Trắng", ModelYear = 2026, EngineNo = "G4FM000101", FuelType = "ICE", CurrentOdoKm = 4, WholesalePrice = 465_000_000m, MsrpPrice = 529_000_000m, PortArrivalDate = now.AddDays(-74), PdiStatus = "Passed", PdiNote = "Đạt kiểm tra xuất xưởng", PdiAt = now.AddDays(-6), Status = VehicleStatus.InStock, LifecycleStage = "YardIn", CreatedAt = now.AddDays(-74) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000002", Model = "Creta 1.5 Cao cấp", SpecCode = "CRE-PRE", StorageCode = "KHO-NB01", Color = "Đen", ModelYear = 2026, EngineNo = "G4FL000202", FuelType = "ICE", CurrentOdoKm = 3, WholesalePrice = 618_000_000m, MsrpPrice = 699_000_000m, PortArrivalDate = now.AddDays(-65), PdiStatus = "Pending", Status = VehicleStatus.InStock, LifecycleStage = "PDI_Check", CreatedAt = now.AddDays(-65) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000003", Model = "Tucson 2.0 Xăng Đặc Biệt", SpecCode = "TUC-SPE", StorageCode = "KHO-NB02", Color = "Xanh Dương", ModelYear = 2026, EngineNo = "G4NA000303", FuelType = "ICE", CurrentOdoKm = 6, WholesalePrice = 755_000_000m, MsrpPrice = 859_000_000m, PortArrivalDate = now.AddDays(-38), PdiStatus = "Passed", PdiNote = "PDI hoàn tất, đủ 2 chìa", PdiAt = now.AddDays(-4), Status = VehicleStatus.Allocated, LifecycleStage = "AllocatedToDealer", DealerCode = "VN001", CreatedAt = now.AddDays(-38) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000004", Model = "Santa Fe 2.5 HTRAC", SpecCode = "SF25-CAL", StorageCode = "KHO-NB01", Color = "Bạc", ModelYear = 2026, EngineNo = "G4KN000404", FuelType = "ICE", CurrentOdoKm = 12, WholesalePrice = 1_195_000_000m, MsrpPrice = 1_365_000_000m, PortArrivalDate = now.AddDays(-18), PdiStatus = "Passed", PdiAt = now.AddDays(-4), Status = VehicleStatus.OnDelivery, LifecycleStage = "OnDelivery", DealerCode = "VN001", CreatedAt = now.AddDays(-18) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000005", Model = "Custin 1.5T Đặc Biệt", SpecCode = "CUS-SPE", StorageCode = "DL-VN002", Color = "Xám Kim Loại", ModelYear = 2026, EngineNo = "G4FP000505", FuelType = "ICE", CurrentOdoKm = 5120, WholesalePrice = 815_000_000m, MsrpPrice = 925_000_000m, PortArrivalDate = now.AddDays(-30), PdiStatus = "Passed", PdiAt = now.AddDays(-18), Status = VehicleStatus.Delivered, LifecycleStage = "InService", DealerCode = "VN002", OwnerName = "Nguyễn Văn Hùng", OwnerPhone = "0912345678", PlateNo = "30K-688.88", InspectionExpiry = now.AddMonths(35), InsuranceExpiry = now.AddMonths(11), DeliveredAt = now.AddDays(-14), WarrantyStart = now.AddDays(-14), WarrantyEnd = now.AddDays(-14).AddMonths(36), CreatedAt = now.AddDays(-30) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000006", Model = "Palisade 2.2D Exclusive", SpecCode = "PAL-EXC", StorageCode = "DL-VN001", Color = "Đen Ngọc Trai", ModelYear = 2026, EngineNo = "D4HB000606", FuelType = "ICE", CurrentOdoKm = 3400, WholesalePrice = 1_310_000_000m, MsrpPrice = 1_469_000_000m, PortArrivalDate = now.AddDays(-45), PdiStatus = "Passed", PdiAt = now.AddDays(-25), Status = VehicleStatus.Delivered, LifecycleStage = "Registered", DealerCode = "VN001", OwnerName = "Công ty CP Logistics An Phát", OwnerPhone = "0988112233", PlateNo = "29A-999.66", InspectionExpiry = now.AddDays(22), InsuranceExpiry = now.AddDays(40), DeliveredAt = now.AddDays(-21), WarrantyStart = now.AddDays(-21), WarrantyEnd = now.AddDays(-21).AddMonths(36), CreatedAt = now.AddDays(-45) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000007", Model = "Elantra 1.6 Turbo N-Line", SpecCode = "ELA-N", StorageCode = "KHO-HCM01", Color = "Đỏ", ModelYear = 2026, EngineNo = "G4FP000707", FuelType = "ICE", CurrentOdoKm = 5, WholesalePrice = 699_000_000m, MsrpPrice = 799_000_000m, PortArrivalDate = now.AddDays(-68), PdiStatus = "Passed", PdiAt = now.AddDays(-3), Status = VehicleStatus.Allocated, LifecycleStage = "AllocatedToDealer", DealerCode = "VN003", CreatedAt = now.AddDays(-68) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000008", Model = "Stargazer X 1.5 Cao cấp", SpecCode = "STG-PRE", StorageCode = "KHO-NB01", Color = "Trắng", ModelYear = 2026, EngineNo = "G4FL000808", FuelType = "ICE", CurrentOdoKm = 4, WholesalePrice = 515_000_000m, MsrpPrice = 599_000_000m, PortArrivalDate = now.AddDays(-12), PdiStatus = "Passed", PdiAt = now.AddDays(-2), Status = VehicleStatus.InStock, LifecycleStage = "YardIn", CreatedAt = now.AddDays(-12) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000009", Model = "IONIQ 5 Exclusive 72.6kWh", SpecCode = "IQ5-EXC", StorageCode = "KHO-NB01", Color = "Xám Titan", ModelYear = 2026, EngineNo = "EV58000909", FuelType = "BEV", BatteryCapacityKwh = 72.6m, BatterySohPct = 100m, CurrentOdoKm = 8, WholesalePrice = 1_160_000_000m, MsrpPrice = 1_300_000_000m, PortArrivalDate = now.AddDays(-92), PdiStatus = "Passed", PdiNote = "Kiểm tra pin cao áp đạt 100%", PdiAt = now.AddDays(-3), Status = VehicleStatus.InStock, LifecycleStage = "Recalled", CreatedAt = now.AddDays(-92) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000010", Model = "Santa Fe 2.5 Calligraphy", SpecCode = "SF25-CAL", StorageCode = "KHO-HCM01", Color = "Xanh Rừng", ModelYear = 2026, EngineNo = "G4KN001010", FuelType = "ICE", CurrentOdoKm = 6, WholesalePrice = 1_195_000_000m, MsrpPrice = 1_365_000_000m, PortArrivalDate = now.AddDays(-24), PdiStatus = "Passed", PdiAt = now.AddDays(-2), Status = VehicleStatus.Allocated, LifecycleStage = "AllocatedToDealer", DealerCode = "VN003", CreatedAt = now.AddDays(-24) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000011", Model = "Tucson 1.6 Turbo HTRAC", SpecCode = "TUC-TRB", StorageCode = "DL-VN004", Color = "Trắng Ngọc", ModelYear = 2026, EngineNo = "G4FP001111", FuelType = "ICE", CurrentOdoKm = 1850, WholesalePrice = 865_000_000m, MsrpPrice = 979_000_000m, PortArrivalDate = now.AddDays(-32), PdiStatus = "Passed", PdiAt = now.AddDays(-12), Status = VehicleStatus.Delivered, LifecycleStage = "InService", DealerCode = "VN004", OwnerName = "Trần Thị Minh Châu", OwnerPhone = "0903889911", PlateNo = "51K-772.19", InspectionExpiry = now.AddMonths(34), InsuranceExpiry = now.AddMonths(10), DeliveredAt = now.AddDays(-9), WarrantyStart = now.AddDays(-9), WarrantyEnd = now.AddDays(-9).AddMonths(36), CreatedAt = now.AddDays(-32) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000012", Model = "Creta 1.5 Đặc Biệt", SpecCode = "CRE-SPE", StorageCode = "KHO-DN01", Color = "Đỏ Đô", ModelYear = 2026, EngineNo = "G4FL001212", FuelType = "ICE", CurrentOdoKm = 2, WholesalePrice = 572_000_000m, MsrpPrice = 650_000_000m, PortArrivalDate = now.AddDays(-9), PdiStatus = "Pending", PdiNote = "Đang chờ kiểm tra PDI tại kho Đà Nẵng", Status = VehicleStatus.InStock, LifecycleStage = "CustomsCleared", CreatedAt = now.AddDays(-9) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000013", Model = "Accent 1.5 AT Cao cấp", SpecCode = "ACC-PRE", StorageCode = "DL-VN002", Color = "Bạc", ModelYear = 2026, EngineNo = "G4FM001313", FuelType = "ICE", CurrentOdoKm = 10050, WholesalePrice = 498_000_000m, MsrpPrice = 569_000_000m, PortArrivalDate = now.AddDays(-50), PdiStatus = "Passed", PdiAt = now.AddDays(-30), Status = VehicleStatus.Delivered, LifecycleStage = "InService", DealerCode = "VN002", OwnerName = "Phạm Quốc Bảo", OwnerPhone = "0936778899", PlateNo = "30L-115.42", InspectionExpiry = now.AddMonths(33), InsuranceExpiry = now.AddMonths(9), DeliveredAt = now.AddDays(-26), WarrantyStart = now.AddDays(-26), WarrantyEnd = now.AddDays(-26).AddMonths(36), CreatedAt = now.AddDays(-50) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000014", Model = "Venue 1.0 Turbo Đặc Biệt", SpecCode = "VEN-SPE", StorageCode = "KHO-NB02", Color = "Vàng Cát", ModelYear = 2026, EngineNo = "G3LC001414", FuelType = "ICE", CurrentOdoKm = 7, WholesalePrice = 485_000_000m, MsrpPrice = 549_000_000m, PortArrivalDate = now.AddDays(-19), PdiStatus = "Failed", PdiNote = "Xước nhẹ cản sau, đang xử lý sơn lại tại xưởng PDI", PdiAt = now.AddDays(-1), Status = VehicleStatus.InStock, LifecycleStage = "PDI_Check", CreatedAt = now.AddDays(-19) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000015", Model = "Custin 2.0T Cao cấp", SpecCode = "CUS-PRE", StorageCode = "KHO-HCM01", Color = "Đen", ModelYear = 2026, EngineNo = "G4KL001515", FuelType = "ICE", CurrentOdoKm = 14, WholesalePrice = 895_000_000m, MsrpPrice = 999_000_000m, PortArrivalDate = now.AddDays(-16), PdiStatus = "Passed", PdiAt = now.AddDays(-2), Status = VehicleStatus.OnDelivery, LifecycleStage = "OnDelivery", DealerCode = "VN005", CreatedAt = now.AddDays(-16) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000016", Model = "Palisade 2.2D Prestige", SpecCode = "PAL-PRE", StorageCode = "DL-VN001", Color = "Trắng Ngọc", ModelYear = 2026, EngineNo = "D4HB001616", FuelType = "ICE", CurrentOdoKm = 4200, WholesalePrice = 1_420_000_000m, MsrpPrice = 1_589_000_000m, PortArrivalDate = now.AddDays(-62), PdiStatus = "Passed", PdiAt = now.AddDays(-40), Status = VehicleStatus.Delivered, LifecycleStage = "Registered", DealerCode = "VN001", OwnerName = "Lê Hoàng Nam", OwnerPhone = "0977445566", PlateNo = "30K-889.01", InspectionExpiry = now.AddMonths(32), InsuranceExpiry = now.AddMonths(8), DeliveredAt = now.AddDays(-35), WarrantyStart = now.AddDays(-35), WarrantyEnd = now.AddDays(-35).AddMonths(36), CreatedAt = now.AddDays(-62) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000017", Model = "Grand i10 1.2 AT Sedan", SpecCode = "I10-SED", StorageCode = "KHO-NB01", Color = "Xanh Lam", ModelYear = 2026, EngineNo = "G4LA001717", FuelType = "ICE", CurrentOdoKm = 5, WholesalePrice = 385_000_000m, MsrpPrice = 455_000_000m, PortArrivalDate = now.AddDays(-71), PdiStatus = "Passed", PdiAt = now.AddDays(-2), Status = VehicleStatus.Allocated, LifecycleStage = "AllocatedToDealer", DealerCode = "VN002", CreatedAt = now.AddDays(-71) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000018", Model = "Stargazer 1.5 Tiêu chuẩn", SpecCode = "STG-STD", StorageCode = "KHO-DN01", Color = "Xám", ModelYear = 2026, EngineNo = "G4FL001818", FuelType = "ICE", CurrentOdoKm = 2, WholesalePrice = 445_000_000m, MsrpPrice = 499_000_000m, PortArrivalDate = now.AddDays(-5), PdiStatus = "Pending", Status = VehicleStatus.InStock, LifecycleStage = "InTransitPort", CreatedAt = now.AddDays(-5) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000019", Model = "Elantra 2.0 AT Cao cấp", SpecCode = "ELA-PRE", StorageCode = "DL-VN003", Color = "Trắng", ModelYear = 2026, EngineNo = "G4NM001919", FuelType = "ICE", CurrentOdoKm = 2310, WholesalePrice = 635_000_000m, MsrpPrice = 729_000_000m, PortArrivalDate = now.AddDays(-40), PdiStatus = "Passed", PdiAt = now.AddDays(-19), Status = VehicleStatus.Delivered, LifecycleStage = "InService", DealerCode = "VN003", OwnerName = "Vũ Minh Đức", OwnerPhone = "0909112244", PlateNo = "51K-349.88", InspectionExpiry = now.AddMonths(34), InsuranceExpiry = now.AddMonths(10), DeliveredAt = now.AddDays(-16), WarrantyStart = now.AddDays(-16), WarrantyEnd = now.AddDays(-16).AddMonths(36), CreatedAt = now.AddDays(-40) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000020", Model = "Santa Fe Hybrid 1.6T", SpecCode = "SF-HEV", StorageCode = "KHO-NB01", Color = "Đen Ngọc", ModelYear = 2026, EngineNo = "G4FT002020", FuelType = "HEV", BatteryCapacityKwh = 1.49m, BatterySohPct = 100m, CurrentOdoKm = 4, WholesalePrice = 1_240_000_000m, MsrpPrice = 1_395_000_000m, PortArrivalDate = now.AddDays(-3), PdiStatus = "Passed", PdiNote = "Đủ bộ sạc và phụ kiện theo xe", PdiAt = now.AddHours(-12), Status = VehicleStatus.InStock, LifecycleStage = "YardIn", CreatedAt = now.AddDays(-3) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000021", Model = "IONIQ 5 Prestige 72.6kWh", SpecCode = "IQ5-PRE", StorageCode = "DL-VN001", Color = "Xám Titan", ModelYear = 2026, EngineNo = "EV72002121", FuelType = "BEV", BatteryCapacityKwh = 72.6m, BatterySohPct = 99.4m, CurrentOdoKm = 9800, WholesalePrice = 1_295_000_000m, MsrpPrice = 1_450_000_000m, PortArrivalDate = now.AddDays(-60), PdiStatus = "Passed", PdiNote = "Pin cao áp 100%, đã kích hoạt BH pin 8 năm", PdiAt = now.AddDays(-45), Status = VehicleStatus.Delivered, LifecycleStage = "InService", DealerCode = "VN001", OwnerName = "Công ty TNHH Công nghệ Xanh", OwnerPhone = "0913889977", PlateNo = "30L-518.90", InspectionExpiry = now.AddMonths(35), InsuranceExpiry = now.AddMonths(11), DeliveredAt = now.AddDays(-42), WarrantyStart = now.AddDays(-42), WarrantyEnd = now.AddDays(-42).AddMonths(60), WarrantyMonths = 60, CreatedAt = now.AddDays(-60) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000022", Model = "Tucson 2.0 Dầu Đặc Biệt", SpecCode = "TUC-DSL", StorageCode = "DL-VN004", Color = "Đỏ Đô", ModelYear = 2025, EngineNo = "D4HA002222", FuelType = "ICE", CurrentOdoKm = 22400, WholesalePrice = 845_000_000m, MsrpPrice = 959_000_000m, PortArrivalDate = now.AddDays(-135), PdiStatus = "Passed", PdiAt = now.AddDays(-120), Status = VehicleStatus.Delivered, LifecycleStage = "InService", DealerCode = "VN004", OwnerName = "Ngô Quang Vinh", OwnerPhone = "0919773344", PlateNo = "15K-209.55", InspectionExpiry = now.AddDays(-4), InsuranceExpiry = now.AddDays(12), DeliveredAt = now.AddDays(-115), WarrantyStart = now.AddDays(-115), WarrantyEnd = now.AddDays(-115).AddMonths(60), WarrantyMonths = 60, CreatedAt = now.AddDays(-135) }
        };
        foreach (var v in seedVehicles)
        {
            if (!await db.Vehicles.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.Vin == v.Vin))
                db.Vehicles.Add(v);
        }
        await db.SaveChangesAsync();

        // Ảnh SVG xe mẫu (idempotent: chỉ cho xe ImageUrl rỗng)
        foreach (var v in await db.Vehicles.IgnoreQueryFilters().Where(x => x.OrgId == org && x.ImageUrl == null && x.Vin.StartsWith("KMHCT41DBRU")).ToListAsync())
        {
            var id = "seed-" + v.Vin.ToLowerInvariant();
            if (!await db.MediaAssets.AnyAsync(m => m.Id == id))
                db.MediaAssets.Add(new MediaAsset { Id = id, OrgId = org, OwnerType = "vin_vehicle", OwnerId = v.Vin, ContentType = "image/svg+xml", Base64Data = Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(CarSvg(v.Color, v.Model))) });
            v.ImageUrl = "/api/v1/media/" + id;
        }
        await db.SaveChangesAsync();

        // 1b. PDI Inspection Records
        var pdiRecords = new List<PdiInspectionRecord>
        {
            new() { OrgId = org, RecordNo = "PDI260301", Vin = "KMHCT41DBRU000001", TemplateCode = "PDI-STD-2026", InspectorName = "KTV Nguyễn Đức Anh", OdoKm = 4, ItemsJson = "[{\"itemCode\":\"EXT-01\",\"itemName\":\"Bề mặt sơn & kính\",\"result\":\"Pass\"},{\"itemCode\":\"CHS-02\",\"itemName\":\"Phanh ABS/EPB\",\"result\":\"Pass\"}]", PassedCount = 8, FailedCount = 0, OverallResult = "Passed", ReworkRequired = false, ReworkStatus = "None", InspectedAt = now.AddDays(-6) },
            new() { OrgId = org, RecordNo = "PDI260302", Vin = "KMHCT41DBRU000014", TemplateCode = "PDI-STD-2026", InspectorName = "KTV Phạm Thành Long", OdoKm = 7, ItemsJson = "[{\"itemCode\":\"EXT-01\",\"itemName\":\"Bề mặt sơn cản sau\",\"result\":\"Fail\",\"note\":\"Xước nhẹ cản sau 4cm\"},{\"itemCode\":\"DOC-01\",\"itemName\":\"Đủ 2 Smartkey\",\"result\":\"Pass\"}]", PassedCount = 7, FailedCount = 1, OverallResult = "Failed", ReworkRequired = true, ReworkStatus = "Open", ReworkNote = "Đang đánh bóng & sơn dặm cản sau tại buồng sơn KHO-NB02", InspectedAt = now.AddDays(-1) },
            new() { OrgId = org, RecordNo = "PDI260303", Vin = "KMHCT41DBRU000021", TemplateCode = "PDI-STD-2026", InspectorName = "KTV Bùi Hoàng Long", OdoKm = 5, BatterySohPct = 100m, ItemsJson = "[{\"itemCode\":\"EV-01\",\"itemName\":\"Đo SOH% pin cao áp\",\"result\":\"Pass\",\"note\":\"SOH 100%\"},{\"itemCode\":\"EV-02\",\"itemName\":\"Cáp sạc V2L\",\"result\":\"Pass\"}]", PassedCount = 10, FailedCount = 0, OverallResult = "Passed", ReworkRequired = false, ReworkStatus = "None", InspectedAt = now.AddDays(-45) }
        };
        foreach (var pr in pdiRecords)
            if (!await db.PdiRecords.AnyAsync(x => x.OrgId == org && x.RecordNo == pr.RecordNo))
                db.PdiRecords.Add(pr);

        // 2. Backfill 8 Lệnh giao xe
        var doSeeds = new (string DoNo, string DealerCode, string Status, DateTime Created, DateTime? Delivered, string[] Vins)[]
        {
            ("DO26030101", "VN001", "Open", now.AddDays(-2), null, ["KMHCT41DBRU000004"]),
            ("DO26021502", "VN002", "Delivered", now.AddDays(-16), now.AddDays(-14), ["KMHCT41DBRU000005"]),
            ("DO26030503", "VN005", "Open", now.AddDays(-1), null, ["KMHCT41DBRU000015"]),
            ("DO26022004", "VN004", "Delivered", now.AddDays(-11), now.AddDays(-9), ["KMHCT41DBRU000011"]),
            ("DO26031005", "VN001", "Delivered", now.AddDays(-24), now.AddDays(-21), ["KMHCT41DBRU000006"]),
            ("DO26031206", "VN002", "Delivered", now.AddDays(-28), now.AddDays(-26), ["KMHCT41DBRU000013"]),
            ("DO26031507", "VN003", "Delivered", now.AddDays(-18), now.AddDays(-16), ["KMHCT41DBRU000019"]),
            ("DO26031808", "VN001", "Delivered", now.AddDays(-44), now.AddDays(-42), ["KMHCT41DBRU000021"])
        };
        foreach (var ds in doSeeds)
        {
            if (!await db.DeliveryOrders.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.DoNo == ds.DoNo))
            {
                var d = new DeliveryOrder { OrgId = org, DoNo = ds.DoNo, DealerCode = ds.DealerCode, OrderType = ds.Status == "Delivered" ? "Retail" : "Wholesale", Status = ds.Status, CreatedAt = ds.Created, DeliveredAt = ds.Delivered };
                db.DeliveryOrders.Add(d);
                await db.SaveChangesAsync();
                foreach (var vin in ds.Vins)
                    db.DeliveryOrderLines.Add(new DeliveryOrderLine { OrgId = org, DeliveryOrderId = d.Id, Vin = vin });
                await db.SaveChangesAsync();
            }
        }

        // 3. Backfill 6 Biên bản giao nhận
        var dmnSeeds = new List<DeliveryMinutes>
        {
            new() { OrgId = org, DlvMnNo = "DMN26030101", Vin = "KMHCT41DBRU000004", DealerCode = "VN001", DoNo = "DO26030101", TransporterCode = "TRACO-MB", DriverName = "Phạm Minh Tuấn", DriverPhone = "0904556677", TruckPlateNo = "29C-778.12", FromStorage = "KHO-NB01", ToStorage = "DL-VN001", OdoKm = 12, ExteriorCondition = "Đạt chuẩn, không trầy xước", InteriorCondition = "Sạch sẽ, đủ tem niêm phong", DeliveredBy = "Thủ kho Nguyễn Văn Bình", ReceivedBy = "KTV Lê Quang Huy", Status = "Inspected", HandoverDate = now.AddDays(-1), CreatedAt = now.AddDays(-2) },
            new() { OrgId = org, DlvMnNo = "DMN26021502", Vin = "KMHCT41DBRU000005", DealerCode = "VN002", DoNo = "DO26021502", TransporterCode = "NYK-AUTO", DriverName = "Trần Đức Mạnh", DriverPhone = "0915223344", TruckPlateNo = "30H-556.90", FromStorage = "KHO-NB01", ToStorage = "DL-VN002", OdoKm = 9, ExteriorCondition = "OK", InteriorCondition = "OK", DeliveredBy = "Thủ kho Hoàng Nam", ReceivedBy = "CVDV Đỗ Thị Lan", Status = "Confirmed", HandoverDate = now.AddDays(-14), ConfirmedAt = now.AddDays(-14), CreatedAt = now.AddDays(-15) },
            new() { OrgId = org, DlvMnNo = "DMN26030503", Vin = "KMHCT41DBRU000015", DealerCode = "VN005", DoNo = "DO26030503", TransporterCode = "LOGI-NAM", DriverName = "Nguyễn Hoàng Sơn", DriverPhone = "0908112299", TruckPlateNo = "51D-442.18", FromStorage = "KHO-HCM01", ToStorage = "DL-VN005", OdoKm = 14, ExteriorCondition = "Đạt chuẩn xuất xưởng", InteriorCondition = "Đầy đủ phụ kiện, 2 chìa", DeliveredBy = "Thủ kho Trần Tùng", ReceivedBy = "KTV Võ Văn Kiệt", Status = "Draft", CreatedAt = now.AddDays(-1) },
            new() { OrgId = org, DlvMnNo = "DMN26031004", Vin = "KMHCT41DBRU000006", DealerCode = "VN001", DoNo = "DO26031005", TransporterCode = "TRACO-MB", DriverName = "Phạm Minh Tuấn", DriverPhone = "0904556677", TruckPlateNo = "29C-778.12", FromStorage = "KHO-NB01", ToStorage = "DL-VN001", OdoKm = 11, ExteriorCondition = "Hoàn hảo", InteriorCondition = "Đủ sổ bảo hành và 2 smartkey", DeliveredBy = "Thủ kho Nguyễn Văn Bình", ReceivedBy = "KTV Lê Quang Huy", Status = "Confirmed", HandoverDate = now.AddDays(-21), ConfirmedAt = now.AddDays(-21), CreatedAt = now.AddDays(-22) },
            new() { OrgId = org, DlvMnNo = "DMN26031505", Vin = "KMHCT41DBRU000019", DealerCode = "VN003", DoNo = "DO26031507", TransporterCode = "LOGI-NAM", DriverName = "Nguyễn Hoàng Sơn", DriverPhone = "0908112299", TruckPlateNo = "51D-442.18", FromStorage = "KHO-HCM01", ToStorage = "DL-VN003", OdoKm = 18, ExteriorCondition = "OK", InteriorCondition = "OK", DeliveredBy = "Thủ kho Trần Tùng", ReceivedBy = "CVDV Mai Lan", Status = "Confirmed", HandoverDate = now.AddDays(-16), ConfirmedAt = now.AddDays(-16), CreatedAt = now.AddDays(-17) },
            new() { OrgId = org, DlvMnNo = "DMN26031806", Vin = "KMHCT41DBRU000021", DealerCode = "VN001", DoNo = "DO26031808", TransporterCode = "NYK-AUTO", DriverName = "Trần Đức Mạnh", DriverPhone = "0915223344", TruckPlateNo = "30H-556.90", FromStorage = "KHO-NB01", ToStorage = "DL-VN001", OdoKm = 7, ExteriorCondition = "Đạt chuẩn EV", InteriorCondition = "Kèm cáp sạc di động & V2L", DeliveredBy = "Thủ kho Hoàng Nam", ReceivedBy = "KTV Bùi Hoàng Long", Status = "Confirmed", HandoverDate = now.AddDays(-42), ConfirmedAt = now.AddDays(-42), CreatedAt = now.AddDays(-43) }
        };
        foreach (var dm in dmnSeeds)
            if (!await db.DeliveryMinutes.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.DlvMnNo == dm.DlvMnNo))
                db.DeliveryMinutes.Add(dm);

        // 4. Yêu cầu vận chuyển xe lồng
        if (!await db.TransportRequests.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.TransportReqNo == "TR26030101"))
        {
            var tr1 = new TransportRequest { OrgId = org, TransportReqNo = "TR26030101", DealerCode = "VN001", TransporterCode = "TRACO-MB", TransportContractNo = "HDVC-2026-08", TruckPlateNo = "29C-778.12", DriverName = "Phạm Minh Tuấn", DriverPhone = "0904556677", FromStorage = "KHO-NB01", ToStorage = "DL-VN001", EstimatedDeparture = now.AddDays(-1), EstimatedArrival = now.AddDays(1), Status = "InTransit", Remark = "Chuyến xe lồng tuyến Ninh Bình - Hà Nội", CreatedAt = now.AddDays(-2), ApprovedAt = now.AddDays(-2), DispatchedAt = now.AddDays(-1) };
            db.TransportRequests.Add(tr1); await db.SaveChangesAsync();
            db.TransportRequestLines.Add(new TransportRequestLine { OrgId = org, TransportRequestId = tr1.Id, TransportReqNo = tr1.TransportReqNo, Vin = "KMHCT41DBRU000004", DeliveryOrderNo = "DO26030101", StorageCode = "KHO-NB01", Status = "InTransit" });
        }
        if (!await db.TransportRequests.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.TransportReqNo == "TR26030202"))
        {
            var tr2 = new TransportRequest { OrgId = org, TransportReqNo = "TR26030202", DealerCode = "VN003", TransporterCode = "LOGI-NAM", FromStorage = "KHO-HCM01", ToStorage = "DL-VN003", EstimatedDeparture = now.AddDays(1), EstimatedArrival = now.AddDays(2), Status = "Pending", Remark = "Chờ phân xe lồng giao đại lý Quận 7", CreatedAt = now.AddHours(-6) };
            db.TransportRequests.Add(tr2); await db.SaveChangesAsync();
            db.TransportRequestLines.Add(new TransportRequestLine { OrgId = org, TransportRequestId = tr2.Id, TransportReqNo = tr2.TransportReqNo, Vin = "KMHCT41DBRU000007", StorageCode = "KHO-HCM01", Status = "Pending" });
        }
        if (!await db.TransportRequests.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.TransportReqNo == "TR26030503"))
        {
            var tr3 = new TransportRequest { OrgId = org, TransportReqNo = "TR26030503", DealerCode = "VN005", TransporterCode = "LOGI-NAM", TransportContractNo = "HDVC-2026-15", TruckPlateNo = "51D-442.18", DriverName = "Nguyễn Hoàng Sơn", DriverPhone = "0908112299", FromStorage = "KHO-HCM01", ToStorage = "DL-VN005", EstimatedDeparture = now.AddDays(-1), EstimatedArrival = now.AddHours(6), Status = "InTransit", Remark = "Tuyến TP.HCM - Bình Dương", CreatedAt = now.AddDays(-1), ApprovedAt = now.AddDays(-1), DispatchedAt = now.AddHours(-12) };
            db.TransportRequests.Add(tr3); await db.SaveChangesAsync();
            db.TransportRequestLines.Add(new TransportRequestLine { OrgId = org, TransportRequestId = tr3.Id, TransportReqNo = tr3.TransportReqNo, Vin = "KMHCT41DBRU000015", DeliveryOrderNo = "DO26030503", StorageCode = "KHO-HCM01", Status = "InTransit" });
        }

        // 5. Backfill 8 Yêu cầu bảo hành
        var claimSeeds = new List<WarrantyClaim>
        {
            new() { OrgId = org, ClaimNo = "WC26030101", Vin = "KMHCT41DBRU000005", DealerCode = "VN002", Issue = "Cảm biến áp suất lốp bánh trước trái báo lỗi chập chờn", OdoKm = 4850, OpCode = "EL-TPMS-01", ComponentGroup = "Basic", PartsCost = 1_850_000m, LaborCost = 350_000m, Status = "Submitted", CreatedAt = now.AddDays(-1) },
            new() { OrgId = org, ClaimNo = "WC26022002", Vin = "KMHCT41DBRU000006", DealerCode = "VN001", Issue = "Mô-tơ gập gương chiếu hậu bên phụ phát tiếng kêu", OdoKm = 3400, OpCode = "BD-MIR-02", ComponentGroup = "Basic", PartsCost = 2_400_000m, LaborCost = 450_000m, Status = "Approved", InspectorName = "Giám định viên Trần Huy", InspectedAt = now.AddDays(-4), DecisionNote = "Đủ điều kiện bảo hành chính hãng", CreatedAt = now.AddDays(-5), DecidedAt = now.AddDays(-3) },
            new() { OrgId = org, ClaimNo = "WC26022803", Vin = "KMHCT41DBRU000011", DealerCode = "VN004", Issue = "Màn hình giải trí AVN 10.25 inch bị treo khi kết nối CarPlay", OdoKm = 1850, OpCode = "AVN-FW-01", ComponentGroup = "Basic", PartsCost = 0m, LaborCost = 650_000m, Status = "Settled", InspectorName = "Giám định viên Lê Hùng", InspectedAt = now.AddDays(-6), DecisionNote = "Cập nhật firmware AVN & quyết toán", CreatedAt = now.AddDays(-7), DecidedAt = now.AddDays(-6), SettledAt = now.AddDays(-4) },
            new() { OrgId = org, ClaimNo = "WC26030404", Vin = "KMHCT41DBRU000016", DealerCode = "VN001", Issue = "Cần gạt nước mưa tự động phản hồi chậm", OdoKm = 4100, OpCode = "EL-WIP-01", ComponentGroup = "Basic", PartsCost = 920_000m, LaborCost = 250_000m, Status = "Inspected", InspectorName = "Giám định viên Trần Huy", InspectedAt = now.AddHours(-6), InspectionNote = "Đã kiểm tra cảm biến mưa, đề xuất thay cụm cảm biến", CreatedAt = now.AddHours(-18) },
            new() { OrgId = org, ClaimNo = "WC26031005", Vin = "KMHCT41DBRU000021", DealerCode = "VN001", Issue = "Cổng sạc USB-C hàng ghế sau mất nguồn PD", OdoKm = 9500, OpCode = "EV-USB-01", ComponentGroup = "EvBattery", PartsCost = 1_050_000m, LaborCost = 300_000m, Status = "Settled", InspectorName = "Giám định viên Lê Hùng", InspectedAt = now.AddDays(-11), DecisionNote = "Đã thay bo mạch nguồn USB-C mới theo bảo hành", CreatedAt = now.AddDays(-12), DecidedAt = now.AddDays(-10), SettledAt = now.AddDays(-8) },
            new() { OrgId = org, ClaimNo = "WC26031206", Vin = "KMHCT41DBRU000022", DealerCode = "VN004", Issue = "Van EGR báo lỗi khí thải tại 22.400 km", OdoKm = 22400, OpCode = "PT-EGR-05", ComponentGroup = "Powertrain", PartsCost = 14_600_000m, LaborCost = 1_850_000m, Status = "Approved", ApprovalTier = 2, RequiresRma = true, RmaStatus = "PendingReturn", InspectorName = "Hội đồng KT OEM", InspectedAt = now.AddDays(-5), DecisionNote = "Duyệt thay cụm van EGR chính hãng (Yêu cầu trả phụ tùng RMA)", CreatedAt = now.AddDays(-6), DecidedAt = now.AddDays(-4) },
            new() { OrgId = org, ClaimNo = "WC26031507", Vin = "KMHCT41DBRU000013", DealerCode = "VN002", Issue = "Bóng đèn pha Halogen bên lái cháy sớm", OdoKm = 9900, OpCode = "CS-BLB-01", ComponentGroup = "Consumable", PartsCost = 450_000m, LaborCost = 120_000m, Status = "Rejected", InspectorName = "Giám định viên Trần Huy", InspectedAt = now.AddDays(-8), DecisionNote = "Vật tư tiêu hao quá thời hạn bảo hành 12 tháng", CreatedAt = now.AddDays(-9), DecidedAt = now.AddDays(-7) },
            new() { OrgId = org, ClaimNo = "WC26031808", Vin = "KMHCT41DBRU000019", DealerCode = "VN003", Issue = "Camera lùi bị mờ hơi ẩm bên trong ống kính", OdoKm = 2310, OpCode = "EL-CAM-03", ComponentGroup = "Basic", PartsCost = 2_150_000m, LaborCost = 400_000m, Status = "Settled", InspectorName = "Giám định viên Lê Hùng", InspectedAt = now.AddDays(-10), DecisionNote = "Đã thay mới camera chính hãng và quyết toán đại lý", CreatedAt = now.AddDays(-11), DecidedAt = now.AddDays(-9), SettledAt = now.AddDays(-7) }
        };
        foreach (var c in claimSeeds)
            if (!await db.Claims.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.ClaimNo == c.ClaimNo))
                db.Claims.Add(c);

        // 6. Chiến dịch triệu hồi (giữ đúng 5 chiến dịch idempotent theo Code để khớp bộ test chuẩn)
        var recallSeeds = new (RecallCampaign Campaign, string[] AffectedVins, bool FirstDone, bool FirstNotified)[]
        {
            (new RecallCampaign { OrgId = org, Code = "RC-2026-ECU01", Title = "Cập nhật phần mềm điều khiển hộp số & ECU 2026", Model = "Santa Fe 2.5 HTRAC", Reason = "Tối ưu thuật toán sang số ở dải tốc độ thấp", Remedy = "Cập nhật phần mềm ECU miễn phí tại đại lý ủy quyền (30 phút)", Severity = "ServiceAction", VrNoticeNo = "CV-DKVN-2026/014", DueDate = now.AddDays(45), StandardLaborHours = 0.5m, Status = "Open", CreatedAt = now.AddDays(-10) }, ["KMHCT41DBRU000004"], false, true),
            (new RecallCampaign { OrgId = org, Code = "RC-2026-ABS02", Title = "Kiểm tra cảm biến tốc độ bánh xe ABS", Model = "Tucson 2.0 Xăng Đặc Biệt", Reason = "Nguy cơ nhiễu tín hiệu khi vận hành đường ngập nước", Remedy = "Thay thế chụp chống ẩm giắc cắm cảm biến ABS", Severity = "SafetyStopSale", VrNoticeNo = "CV-DKVN-2026/022", DueDate = now.AddDays(30), StandardLaborHours = 1.2m, Status = "Open", CreatedAt = now.AddDays(-8) }, ["KMHCT41DBRU000003"], false, true),
            (new RecallCampaign { OrgId = org, Code = "RC-2026-AIRBAG03", Title = "Hiệu chỉnh phần mềm hộp điều khiển túi khí ACU", Model = "Custin 1.5T Đặc Biệt", Reason = "Đảm bảo độ nhạy bung túi khí rèm bên phụ", Remedy = "Nạp lại tham số ACU bằng thiết bị chẩn đoán GDS", Severity = "SafetyStopSale", VrNoticeNo = "CV-DKVN-2026/031", DueDate = now.AddDays(20), StandardLaborHours = 1.0m, Status = "Open", CreatedAt = now.AddDays(-6) }, ["KMHCT41DBRU000005"], false, false),
            (new RecallCampaign { OrgId = org, Code = "RC-2026-FUEL04", Title = "Siết kiểm tra kẹp ống dẫn nhiên liệu áp suất cao", Model = "Palisade 2.2D Exclusive", Reason = "Phòng ngừa rò rỉ nhẹ tại đầu nối sau 10.000km", Remedy = "Kiểm tra mô-men siết và thay vòng đệm chuẩn", Severity = "SafetyStopSale", VrNoticeNo = "CV-DKVN-2026/009", DueDate = now.AddDays(10), StandardLaborHours = 1.5m, Status = "Closed", CreatedAt = now.AddDays(-20) }, ["KMHCT41DBRU000006"], true, true),
            (new RecallCampaign { OrgId = org, Code = "RC-2026-ADAS05", Title = "Cân chỉnh radar phanh khẩn cấp tự động FCA", Model = "IONIQ 5 Exclusive 72.6kWh", Reason = "Tăng độ chính xác nhận diện người đi bộ ban đêm", Remedy = "Cân chỉnh lại góc radar trước và cập nhật phần mềm ADAS", Severity = "SafetyStopSale", VrNoticeNo = "CV-DKVN-2026/040", DueDate = now.AddDays(35), StandardLaborHours = 1.5m, Status = "Open", CreatedAt = now.AddDays(-3) }, ["KMHCT41DBRU000009"], false, true)
        };
        foreach (var (camp, vins, done, notified) in recallSeeds)
        {
            if (!await db.Recalls.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.Code == camp.Code))
            {
                db.Recalls.Add(camp);
                await db.SaveChangesAsync();
                foreach (var vin in vins)
                {
                    db.VehicleRecalls.Add(new VehicleRecall
                    {
                        OrgId = org,
                        CampaignId = camp.Id,
                        Vin = vin,
                        Status = done ? "Done" : (notified ? "Notified" : "Open"),
                        AssignedDealerCode = "VN001",
                        NotifiedAt = notified ? now.AddDays(-4) : null,
                        DoneAt = done ? now.AddDays(-12) : null,
                        DoneBy = done ? "VN001" : null,
                        RepairOrderNo = done ? "RO-VN001-2602" : null,
                        OdoKm = done ? 2900 : null,
                        TechnicianName = done ? "KTV Lê Quang Huy" : null
                    });
                }
                await db.SaveChangesAsync();
            }
        }

        // 7. Điều chuyển, ĐNGT, Thu hồi
        var transferSeeds = new[]
        {
            new StockTransfer { OrgId = org, Code = "TF26030101", Vin = "KMHCT41DBRU000003", FromDealer = "VN001", ToDealer = "VN002", Status = "Requested", Note = "Điều chuyển đáp ứng khách đặt cọc tại VN002", CreatedAt = now.AddHours(-12) },
            new StockTransfer { OrgId = org, Code = "TF26030202", Vin = "KMHCT41DBRU000010", FromDealer = "VN003", ToDealer = "VN005", Status = "Approved", Note = "Điều phối xe trưng bày showroom Bình Dương", CreatedAt = now.AddDays(-2), ApprovedAt = now.AddDays(-1) },
            new StockTransfer { OrgId = org, Code = "TF26031003", Vin = "KMHCT41DBRU000017", FromDealer = "VN002", ToDealer = "VN001", Status = "InTransit", Note = "Chuyển xe Grand i10 về Cầu Giấy giao khách", CreatedAt = now.AddDays(-3), ApprovedAt = now.AddDays(-2) },
            new StockTransfer { OrgId = org, Code = "TF26031404", Vin = "KMHCT41DBRU000007", FromDealer = "VN003", ToDealer = "VN004", Status = "Received", Note = "Đã nhận xe Elantra tại kho Hải Phòng", CreatedAt = now.AddDays(-8), ApprovedAt = now.AddDays(-7), ReceivedAt = now.AddDays(-5) },
            new StockTransfer { OrgId = org, Code = "TF26031805", Vin = "KMHCT41DBRU000009", FromDealer = "KHO-NB01", ToDealer = "VN001", Status = "Approved", Note = "Xuất xe IONIQ 5 trưng bày sự kiện lái thử EV", CreatedAt = now.AddDays(-1), ApprovedAt = now.AddHours(-6) }
        };
        foreach (var tf in transferSeeds)
            if (!await db.Transfers.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.Code == tf.Code))
                db.Transfers.Add(tf);

        var docSeeds = new[]
        {
            new DocRequest { OrgId = org, Code = "DR26030101", Vin = "KMHCT41DBRU000005", DealerCode = "VN002", DocType = "Registration", Status = "Approved", Note = "Hồ sơ đăng kiểm & hóa đơn gốc", CreatedAt = now.AddDays(-3), ApprovedAt = now.AddDays(-2) },
            new DocRequest { OrgId = org, Code = "DR26030202", Vin = "KMHCT41DBRU000011", DealerCode = "VN004", DocType = "COC", Status = "Shipped", TrackingNo = "EMS-992817", Note = "Phiếu kiểm tra chất lượng xuất xưởng", CreatedAt = now.AddDays(-5), ApprovedAt = now.AddDays(-4), ShippedAt = now.AddDays(-3) },
            new DocRequest { OrgId = org, Code = "DR26031003", Vin = "KMHCT41DBRU000006", DealerCode = "VN001", DocType = "Invoice", Status = "Received", TrackingNo = "VTP-881203", Note = "Hóa đơn GTGT gốc & tờ khai hải quan", CreatedAt = now.AddDays(-20), ApprovedAt = now.AddDays(-19), ShippedAt = now.AddDays(-18), ReceivedAt = now.AddDays(-17) },
            new DocRequest { OrgId = org, Code = "DR26031404", Vin = "KMHCT41DBRU000019", DealerCode = "VN003", DocType = "Warranty", Status = "Received", TrackingNo = "GHN-774011", Note = "Sổ bảo hành điện tử & chứng nhận xuất xưởng", CreatedAt = now.AddDays(-15), ApprovedAt = now.AddDays(-14), ShippedAt = now.AddDays(-13), ReceivedAt = now.AddDays(-12) },
            new DocRequest { OrgId = org, Code = "DR26031805", Vin = "KMHCT41DBRU000021", DealerCode = "VN001", DocType = "COC", Status = "Received", TrackingNo = "EMS-662091", Note = "Giấy chứng nhận an toàn kỹ thuật xe điện EV", CreatedAt = now.AddDays(-40), ApprovedAt = now.AddDays(-39), ShippedAt = now.AddDays(-38), ReceivedAt = now.AddDays(-37) }
        };
        foreach (var dr in docSeeds)
            if (!await db.DocRequests.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.Code == dr.Code))
                db.DocRequests.Add(dr);

        if (!await db.CarRetrieves.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.RetrieveNo == "RET26030101"))
        {
            var ret = new CarRetrieve { OrgId = org, RetrieveNo = "RET26030101", DealerCode = "VN003", ToStorage = "KHO-HCM01", Reason = "Điều chỉnh kế hoạch phân bổ tồn kho quý 1", Status = "Requested", CreatedAt = now.AddDays(-1) };
            db.CarRetrieves.Add(ret);
            await db.SaveChangesAsync();
            db.CarRetrieveLines.Add(new CarRetrieveLine { OrgId = org, CarRetrieveId = ret.Id, RetrieveNo = ret.RetrieveNo, Vin = "KMHCT41DBRU000007", StorageCode = "KHO-HCM01" });
        }

        // 7b. Fleet Telemetry & Maintenance Logs
        if (!await db.FleetTelemetryLogs.AnyAsync(x => x.OrgId == org))
        {
            db.FleetTelemetryLogs.AddRange(
                new FleetTelemetryLog { OrgId = org, Vin = "KMHCT41DBRU000005", DriverName = "Nguyễn Văn Hùng", RouteName = "Hà Nội – Hải Phòng", OdoKm = 5120, FuelOrKwh = 42.5m, CostVnd = 1_850_000m, LogType = "Maintenance", ServiceDueKm = 10_000, NextInspectionDate = now.AddMonths(35), PlateNo = "30K-688.88", AlertStatus = "Normal", Note = "Bảo dưỡng định kỳ 5.000 km tại VN002", LoggedAt = now.AddDays(-2) },
                new FleetTelemetryLog { OrgId = org, Vin = "KMHCT41DBRU000006", DriverName = "Lái xe Đội An Phát", RouteName = "Nội Bài – Bắc Ninh", OdoKm = 3400, FuelOrKwh = 58.0m, CostVnd = 1_240_000m, LogType = "Inspection", ServiceDueKm = 5_000, NextInspectionDate = now.AddDays(22), PlateNo = "29A-999.66", AlertStatus = "DueSoon", Note = "Sắp đến hạn đăng kiểm & gia hạn TNDS (còn 22 ngày)", LoggedAt = now.AddDays(-3) },
                new FleetTelemetryLog { OrgId = org, Vin = "KMHCT41DBRU000021", DriverName = "Đội xe Công nghệ Xanh", RouteName = "Trung tâm HN – Hòa Lạc", OdoKm = 9800, FuelOrKwh = 165.0m, BatterySohPct = 99.4m, CostVnd = 780_000m, LogType = "OdoFuel", ServiceDueKm = 10_000, NextInspectionDate = now.AddMonths(35), PlateNo = "30L-518.90", AlertStatus = "DueSoon", Note = "Kiểm tra cân bằng cell pin định kỳ mốc 10.000 km", LoggedAt = now.AddDays(-1) },
                new FleetTelemetryLog { OrgId = org, Vin = "KMHCT41DBRU000022", DriverName = "Ngô Quang Vinh", RouteName = "Hải Phòng – Quảng Ninh", OdoKm = 22400, FuelOrKwh = 64.0m, CostVnd = 3_650_000m, LogType = "Inspection", ServiceDueKm = 25_000, NextInspectionDate = now.AddDays(-4), PlateNo = "15K-209.55", AlertStatus = "Overdue", Note = "QUÁ HẠN ĐĂNG KIỂM 4 ngày — cần đưa xe đi kiểm định ngay", LoggedAt = now.AddDays(-1) },
                new FleetTelemetryLog { OrgId = org, Vin = "KMHCT41DBRU000013", DriverName = "Phạm Quốc Bảo", RouteName = "Hà Nội – Ninh Bình", OdoKm = 10050, FuelOrKwh = 36.2m, CostVnd = 2_150_000m, LogType = "Maintenance", ServiceDueKm = 15_000, NextInspectionDate = now.AddMonths(33), PlateNo = "30L-115.42", AlertStatus = "Normal", Note = "Hoàn tất bảo dưỡng 10.000 km tại xưởng Cầu Giấy", LoggedAt = now.AddDays(-3) }
            );
        }

        // 8. Backfill 24 mốc lịch sử vòng đời, ODO km & bảo dưỡng xe
        var eventSeeds = new List<VehicleEvent>
        {
            new() { OrgId = org, Vin = "KMHCT41DBRU000001", Kind = "Created", Note = "Nhập kho KHO-NB01 (ODO: 4 km)", OdoKm = 4, At = now.AddDays(-7) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000001", Kind = "PDI", Note = "Passed — Đạt kiểm tra xuất xưởng", OdoKm = 4, At = now.AddDays(-6) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000003", Kind = "Allocated", Note = "Phân bổ cho đại lý VN001 (ODO: 6 km)", OdoKm = 6, At = now.AddDays(-4) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000004", Kind = "DeliveryOrder", Note = "DO=DO26030101 Dealer=VN001 (ODO: 12 km)", OdoKm = 12, SourceDocNo = "DO26030101", At = now.AddDays(-2) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000005", Kind = "Delivered", Note = "Giao xe cho Nguyễn Văn Hùng (30K-688.88) — BH 36 tháng", OdoKm = 15, At = now.AddDays(-14) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000005", Kind = "Service5kKm", Note = "Bảo dưỡng định kỳ 5.000 km (ODO: 5.120 km) tại VN002", OdoKm = 5120, At = now.AddDays(-2) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000006", Kind = "Delivered", Note = "Giao xe cho Công ty CP Logistics An Phát (29A-999.66)", OdoKm = 11, At = now.AddDays(-21) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000006", Kind = "WarrantyClaimApproved", Note = "WC26022002 đã duyệt thay mô-tơ gập gương (ODO: 3.400 km)", OdoKm = 3400, SourceDocNo = "WC26022002", At = now.AddDays(-3) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000011", Kind = "Delivered", Note = "Giao xe cho Trần Thị Minh Châu (51K-772.19)", OdoKm = 18, At = now.AddDays(-9) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000011", Kind = "WarrantySettled", Note = "WC26022803 cập nhật firmware AVN tại ODO 1.850 km", OdoKm = 1850, SourceDocNo = "WC26022803", At = now.AddDays(-4) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000013", Kind = "Delivered", Note = "Giao xe cho chủ đầu tiên Nguyễn Minh Tuấn", OdoKm = 10, At = now.AddDays(-26) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000013", Kind = "Transferred", Note = "Sang tên chủ mới Phạm Quốc Bảo (30L-115.42)", OdoKm = 4500, At = now.AddDays(-10) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000013", Kind = "Service10kKm", Note = "Bảo dưỡng 10.000 km tại xưởng Cầu Giấy (ODO: 10.050 km)", OdoKm = 10050, At = now.AddDays(-3) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000014", Kind = "PDI", Note = "Failed — Xước nhẹ cản sau, đang xử lý sơn lại", OdoKm = 7, At = now.AddDays(-1) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000016", Kind = "Delivered", Note = "Giao xe cho Công ty TNHH Hoàng Gia", OdoKm = 12, At = now.AddDays(-35) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000016", Kind = "Transferred", Note = "Chuyển nhượng sang Lê Hoàng Nam (30K-889.01)", OdoKm = 2100, At = now.AddDays(-15) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000019", Kind = "Delivered", Note = "Giao xe cho Vũ Minh Đức (51K-349.88) tại VN003", OdoKm = 18, At = now.AddDays(-16) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000019", Kind = "WarrantySettled", Note = "WC26031808 thay camera lùi bảo hành (ODO: 2.310 km)", OdoKm = 2310, SourceDocNo = "WC26031808", At = now.AddDays(-7) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000021", Kind = "Created", Note = "Nhập kho xe điện IONIQ 5 KHO-NB01 (ODO: 5 km)", OdoKm = 5, At = now.AddDays(-48) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000021", Kind = "Delivered", Note = "Bàn giao cho Công ty TNHH Công nghệ Xanh (30L-518.90)", OdoKm = 7, At = now.AddDays(-42) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000021", Kind = "Service10kKm", Note = "Kiểm tra pin cao áp SOH 99.4% & cập nhật BMS (ODO: 9.800 km)", OdoKm = 9800, At = now.AddDays(-15) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000022", Kind = "Delivered", Note = "Giao xe cho Ngô Quang Vinh (15K-209.55) tại VN004", OdoKm = 14, At = now.AddDays(-115) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000022", Kind = "Service10kKm", Note = "Bảo dưỡng định kỳ 10.000 km tại Hải Phòng (ODO: 10.420 km)", OdoKm = 10420, At = now.AddDays(-65) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000022", Kind = "Service20kKm", Note = "Bảo dưỡng 20.000 km & kiểm tra van EGR (ODO: 22.400 km)", OdoKm = 22400, At = now.AddDays(-6) }
        };
        foreach (var ev in eventSeeds)
            if (!await db.Events.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.Vin == ev.Vin && x.Kind == ev.Kind))
                db.Events.Add(ev);

        // 9. Wave 2-3 Transactional Seed Data (Reservations, Damage Claims, Settlement Batches, Owner History TT79, Fleet Assignments, Maintenance Schedules, TT78 Invoices)
        var resSeeds = new List<VehicleReservation>
        {
            new() { OrgId = org, ReservationNo = "RES260301", Vin = "KMHCT41DBRU000001", DealerCode = "VN001", CustomerName = "Đặng Minh Khôi", CustomerPhone = "0912887766", DepositVnd = 20_000_000m, ReservedAt = now.AddDays(-1), ExpiresAt = now.AddDays(4), Status = "Active", Note = "Giữ chỗ VIP — khách đặt cọc 20tr tại VN001" },
            new() { OrgId = org, ReservationNo = "RES260302", Vin = "KMHCT41DBRU000020", DealerCode = "VN002", CustomerName = "Phạm Thảo Vy", CustomerPhone = "0904889911", DepositVnd = 30_000_000m, ReservedAt = now.AddHours(-18), ExpiresAt = now.AddDays(5), Status = "Active", Note = "Khách ưu tiên nhận Santa Fe Hybrid trong tuần" },
            new() { OrgId = org, ReservationNo = "RES260203", Vin = "KMHCT41DBRU000006", DealerCode = "VN001", CustomerName = "Công ty CP Logistics An Phát", CustomerPhone = "0988112233", DepositVnd = 50_000_000m, ReservedAt = now.AddDays(-30), ExpiresAt = now.AddDays(-22), Status = "Converted", Note = "Đã chuyển đổi sang DO26031005" }
        };
        foreach (var r in resSeeds)
            if (!await db.VehicleReservations.AnyAsync(x => x.OrgId == org && x.ReservationNo == r.ReservationNo))
                db.VehicleReservations.Add(r);

        var dmgSeeds = new List<TransitDamageClaim>
        {
            new() { OrgId = org, ClaimNo = "DMG260301", DlvMnNo = "DMN26030101", TransportReqNo = "TR26030101", Vin = "KMHCT41DBRU000004", DealerCode = "VN001", TransporterCode = "TRACO-MB", DamageType = "MinorScratch", Description = "Xước dăm nhẹ 3cm ở ốp nhựa cản dưới bên phụ khi chằng dây xe lồng", RepairEstimateVnd = 2_400_000m, CarrierLiabilityVnd = 2_400_000m, Status = "Approved", ResolvedBy = "Giám định Vận tải OEM", CreatedAt = now.AddDays(-1) },
            new() { OrgId = org, ClaimNo = "DMG260202", DlvMnNo = "DMN26031505", TransportReqNo = "TR26021501", Vin = "KMHCT41DBRU000019", DealerCode = "VN003", TransporterCode = "LOGI-NAM", DamageType = "MissingAccessory", Description = "Thiếu 01 móc kéo cứu hộ trong túi đồ nghề theo biên bản giao nhận", RepairEstimateVnd = 450_000m, CarrierLiabilityVnd = 450_000m, Status = "Settled", ResolvedBy = "Quản lý Kho HCM", CreatedAt = now.AddDays(-16), SettledAt = now.AddDays(-14) }
        };
        foreach (var dc in dmgSeeds)
            if (!await db.TransitDamageClaims.AnyAsync(x => x.OrgId == org && x.ClaimNo == dc.ClaimNo))
                db.TransitDamageClaims.Add(dc);

        var batchSeeds = new List<WarrantySettlementBatch>
        {
            new() { OrgId = org, BatchNo = "WSB2603-VN001", DealerCode = "VN001", PeriodMonth = now.ToString("yyyy-MM"), ClaimCount = 1, TotalPartsVnd = 1_050_000m, TotalLaborVnd = 300_000m, TotalApprovedVnd = 1_350_000m, CreditMemoNo = "CM2603-VN001", TaxInvoiceNo = "TT78-WSB2603-01", Status = "Settled", CreatedAt = now.AddDays(-9), SettledAt = now.AddDays(-8) },
            new() { OrgId = org, BatchNo = "WSB2603-VN004", DealerCode = "VN004", PeriodMonth = now.ToString("yyyy-MM"), ClaimCount = 1, TotalPartsVnd = 0m, TotalLaborVnd = 650_000m, TotalApprovedVnd = 650_000m, CreditMemoNo = "CM2603-VN004", Status = "Settled", CreatedAt = now.AddDays(-5), SettledAt = now.AddDays(-4) }
        };
        foreach (var bs in batchSeeds)
            if (!await db.WarrantySettlementBatches.AnyAsync(x => x.OrgId == org && x.BatchNo == bs.BatchNo))
                db.WarrantySettlementBatches.Add(bs);

        if (!await db.VehicleOwnerHistories.AnyAsync(x => x.OrgId == org))
        {
            db.VehicleOwnerHistories.AddRange(
                new VehicleOwnerHistory { OrgId = org, Vin = "KMHCT41DBRU000013", OwnerName = "Nguyễn Minh Tuấn", OwnerPhone = "0902112233", IdentityOrTaxNo = "001090001122", OwnerType = "Personal", PlateNo = "30H-441.20", PlateStatus = "RevokedHeld5Years", IsAuctionPlate = false, AcquiredAt = now.AddDays(-26), TransferredAt = now.AddDays(-10), Note = "Chủ cũ giữ biển định danh 30H-441.20 trong 5 năm theo Thông tư 79/2024/TT-BCA" },
                new VehicleOwnerHistory { OrgId = org, Vin = "KMHCT41DBRU000013", OwnerName = "Phạm Quốc Bảo", OwnerPhone = "0936778899", IdentityOrTaxNo = "001091005566", OwnerType = "Personal", PlateNo = "30L-115.42", PlateStatus = "Active", IsAuctionPlate = false, AcquiredAt = now.AddDays(-10), Note = "Cấp mới biển định danh cho chủ thứ 2; giữ nguyên thời hạn bảo hành xe" },
                new VehicleOwnerHistory { OrgId = org, Vin = "KMHCT41DBRU000016", OwnerName = "Công ty TNHH Hoàng Gia", OwnerPhone = "02438889900", IdentityOrTaxNo = "0107123456", OwnerType = "Corporate", PlateNo = "30G-999.01", PlateStatus = "AuctionTransferred", IsAuctionPlate = true, AcquiredAt = now.AddDays(-35), TransferredAt = now.AddDays(-15), Note = "Biển số trúng đấu giá được chuyển nhượng kèm xe" },
                new VehicleOwnerHistory { OrgId = org, Vin = "KMHCT41DBRU000016", OwnerName = "Lê Hoàng Nam", OwnerPhone = "0977445566", IdentityOrTaxNo = "001085007788", OwnerType = "Personal", PlateNo = "30K-889.01", PlateStatus = "Active", IsAuctionPlate = false, AcquiredAt = now.AddDays(-15), Note = "Sang tên xe Palisade Prestige 2.2D" }
            );
        }

        var assignSeeds = new List<FleetAssignment>
        {
            new() { OrgId = org, AssignmentNo = "FA260301", FleetCode = "FLT-ANPHAT", Vin = "KMHCT41DBRU000006", DriverName = "Đặng Văn Long", DriverPhone = "0981223344", RouteName = "Nội Bài – Bắc Ninh – Hải Phòng", StartOdoKm = 1200, CurrentOdoKm = 3400, AssignedAt = now.AddDays(-18), Status = "Active", Note = "Xe chở chuyên gia tuyến KCN Bắc Ninh" },
            new() { OrgId = org, AssignmentNo = "FA260302", FleetCode = "FLT-GREENTEC", Vin = "KMHCT41DBRU000021", DriverName = "Nguyễn Trung Kiên", DriverPhone = "0914556677", RouteName = "Trung tâm HN – Hòa Lạc", StartOdoKm = 500, CurrentOdoKm = 9800, AssignedAt = now.AddDays(-40), Status = "Active", Note = "Xe điện đưa đón cán bộ KCN CNC Hòa Lạc" },
            new() { OrgId = org, AssignmentNo = "FA260203", FleetCode = "FLT-SAIGONVIP", Vin = "KMHCT41DBRU000019", DriverName = "Vũ Minh Đức", DriverPhone = "0909112244", RouteName = "Quận 7 – Sân bay Tân Sơn Nhất", StartOdoKm = 18, CurrentOdoKm = 2310, AssignedAt = now.AddDays(-16), Status = "Completed", ReturnedAt = now.AddDays(-2), Note = "Hoàn thành hợp đồng tháng 02" }
        };
        foreach (var fa in assignSeeds)
            if (!await db.FleetAssignments.AnyAsync(x => x.OrgId == org && x.AssignmentNo == fa.AssignmentNo))
                db.FleetAssignments.Add(fa);

        var schedSeeds = new List<MaintenanceSchedule>
        {
            new() { OrgId = org, ScheduleNo = "MS260301", Vin = "KMHCT41DBRU000005", PlanCode = "MP-ICE-10K", ServicePackageName = "Bảo dưỡng cấp trung bình 10.000 km", TargetOdoKm = 10000, TargetDate = now.AddDays(45), EstimatedCostVnd = 2_450_000m, Status = "Scheduled" },
            new() { OrgId = org, ScheduleNo = "MS260302", Vin = "KMHCT41DBRU000021", PlanCode = "MP-EV-10K", ServicePackageName = "Kiểm tra EV 10.000 km (SOH pin cao áp)", TargetOdoKm = 10000, TargetDate = now.AddDays(10), EstimatedCostVnd = 1_100_000m, Status = "DueSoon", Note = "Còn 200 km tới mốc 10.000 km" },
            new() { OrgId = org, ScheduleNo = "MS260303", Vin = "KMHCT41DBRU000006", PlanCode = "MP-ICE-5K", ServicePackageName = "Bảo dưỡng cấp nhỏ 5.000 km", TargetOdoKm = 5000, TargetDate = now.AddDays(22), EstimatedCostVnd = 1_650_000m, Status = "DueSoon", Note = "Kết hợp gia hạn đăng kiểm & TNDS" },
            new() { OrgId = org, ScheduleNo = "MS260304", Vin = "KMHCT41DBRU000022", PlanCode = "MP-ICE-20K", ServicePackageName = "Bảo dưỡng cấp trung lớn 20.000 km", TargetOdoKm = 20000, TargetDate = now.AddDays(-4), EstimatedCostVnd = 4_200_000m, Status = "Overdue", Note = "Đã vượt mốc 2.400 km — cần lập lịch xưởng ngay" },
            new() { OrgId = org, ScheduleNo = "MS260305", Vin = "KMHCT41DBRU000013", PlanCode = "MP-ICE-10K", ServicePackageName = "Bảo dưỡng cấp trung bình 10.000 km", TargetOdoKm = 10000, TargetDate = now.AddDays(-5), ActualOdoKm = 10050, CompletedAt = now.AddDays(-3), EstimatedCostVnd = 2_450_000m, ActualCostVnd = 2_380_000m, Status = "Completed" }
        };
        foreach (var ms in schedSeeds)
            if (!await db.MaintenanceSchedules.AnyAsync(x => x.OrgId == org && x.ScheduleNo == ms.ScheduleNo))
                db.MaintenanceSchedules.Add(ms);

        if (!await db.TaxInvoiceIntents.AnyAsync(x => x.OrgId == org && x.InvoiceNo == "HD26030001"))
        {
            db.TaxInvoiceIntents.Add(new TaxInvoiceIntent
            {
                OrgId = org,
                InvoiceNo = "HD26030001",
                RefType = "DeliveryOrder",
                RefNo = "DO26031005",
                DealerCode = "VN001",
                BuyerName = "Đại lý Ô tô Cầu Giấy 3S",
                BuyerTaxCode = "0102345678",
                BuyerAddress = "99 Phạm Hùng, Cầu Giấy, Hà Nội",
                NetAmountVnd = 1_310_000_000m,
                VatRatePct = 10,
                VatAmountVnd = 131_000_000m,
                TotalAmountVnd = 1_441_000_000m,
                AmountInWordsVi = "Một tỷ bốn trăm bốn mươi mốt triệu đồng chẵn.",
                XmlPayload = "<HDon><DLHDon><TTChung><PBan>2.1.0</PBan><THDon>Hóa đơn giá trị gia tăng</THDon><KHMSHDon>1</KHMSHDon><KHHDon>C26TMV</KHHDon><SHDon>0000001</SHDon></TTChung><NDHDon><NMua><Ten>Đại lý Ô tô Cầu Giấy 3S</Ten><MST>0102345678</MST><DChi>99 Phạm Hùng, Cầu Giấy, Hà Nội</DChi></NMua><TToan><TgTTTBSo>1441000000</TgTTTBSo><TgTTTBChu>Một tỷ bốn trăm bốn mươi mốt triệu đồng chẵn.</TgTTTBChu></TToan></NDHDon></DLHDon></HDon>",
                HiloStatus = "AcceptedCqt",
                CqtCode = "CQT-2026-00088192A",
                CreatedAt = now.AddDays(-21),
                SubmittedAt = now.AddDays(-21)
            });
        }

        await db.SaveChangesAsync();
    }

    private static string CarSvg(string? color, string model)
    {
        var fill = (color ?? "") switch
        {
            var c when c.Contains("Đen") => "#1f2937", var c when c.Contains("Đỏ") => "#b91c1c", var c when c.Contains("Xanh") => "#1d4ed8",
            var c when c.Contains("Bạc") || c.Contains("Xám") => "#94a3b8", var c when c.Contains("Vàng") => "#ca8a04", _ => "#e2e8f0"
        };
        var label = System.Security.SecurityElement.Escape(model.Length > 22 ? model[..22] : model);
        return $"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 100'><rect width='160' height='100' fill='#f1f5f9'/><path d='M18 62 L30 44 Q34 38 42 38 L108 38 Q116 38 122 46 L140 56 Q146 58 146 66 L146 70 L18 70 Z' fill='{fill}' stroke='#334155' stroke-width='2'/><path d='M44 42 L58 42 L58 54 L36 54 Z M64 42 L104 42 L116 54 L64 54 Z' fill='#cbd5e1'/><circle cx='44' cy='72' r='11' fill='#0f172a'/><circle cx='122' cy='72' r='11' fill='#0f172a'/><circle cx='44' cy='72' r='5' fill='#94a3b8'/><circle cx='122' cy='72' r='5' fill='#94a3b8'/><text x='80' y='94' font-size='9' text-anchor='middle' fill='#475569' font-family='sans-serif'>{label}</text></svg>";
    }

    private static async Task MigrateSqliteAutoAsync(AppDbContext db)
    {
        if (!db.Database.IsSqlite()) return;
        var alters = new[]
        {
            "ALTER TABLE Vehicles ADD COLUMN SpecCode TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN ImageUrl TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN VideoUrl TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN PdfUrl TEXT NULL",
            "CREATE TABLE IF NOT EXISTS MediaAssets (Id TEXT PRIMARY KEY, OrgId TEXT NOT NULL DEFAULT '44444444-4444-4444-4444-444444444444', OwnerType TEXT NOT NULL DEFAULT '', OwnerId TEXT NOT NULL DEFAULT '', ContentType TEXT NOT NULL DEFAULT 'image/webp', Base64Data TEXT NOT NULL DEFAULT '', UpdatedAtUtc TEXT NOT NULL DEFAULT '')",
            "ALTER TABLE MediaAssets ADD COLUMN OrgId TEXT NOT NULL DEFAULT '44444444-4444-4444-4444-444444444444'",
            "ALTER TABLE Vehicles ADD COLUMN StorageCode TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN PdiStatus TEXT NOT NULL DEFAULT 'Pending'",
            "ALTER TABLE Vehicles ADD COLUMN PdiNote TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN PdiAt TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN FuelType TEXT NOT NULL DEFAULT 'ICE'",
            "ALTER TABLE Vehicles ADD COLUMN BatteryCapacityKwh TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN BatterySohPct TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN CurrentOdoKm INTEGER NOT NULL DEFAULT 0",
            "ALTER TABLE Vehicles ADD COLUMN WholesalePrice TEXT NOT NULL DEFAULT '0'",
            "ALTER TABLE Vehicles ADD COLUMN MsrpPrice TEXT NOT NULL DEFAULT '0'",
            "ALTER TABLE Vehicles ADD COLUMN LifecycleStage TEXT NOT NULL DEFAULT 'YardIn'",
            "ALTER TABLE Vehicles ADD COLUMN CustomClearanceNo TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN CocNo TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN RegistrationTaxRef TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN PortArrivalDate TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN InspectionExpiry TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN InsuranceExpiry TEXT NULL",
            "ALTER TABLE DeliveryOrders ADD COLUMN OrderType TEXT NOT NULL DEFAULT 'Wholesale'",
            "ALTER TABLE Recalls ADD COLUMN Severity TEXT NOT NULL DEFAULT 'ServiceAction'",
            "ALTER TABLE Recalls ADD COLUMN VrNoticeNo TEXT NULL",
            "ALTER TABLE Recalls ADD COLUMN DueDate TEXT NULL",
            "ALTER TABLE Recalls ADD COLUMN StandardLaborHours TEXT NOT NULL DEFAULT '1.0'",
            "ALTER TABLE VehicleRecalls ADD COLUMN AssignedDealerCode TEXT NULL",
            "ALTER TABLE VehicleRecalls ADD COLUMN NotifiedAt TEXT NULL",
            "ALTER TABLE VehicleRecalls ADD COLUMN RepairOrderNo TEXT NULL",
            "ALTER TABLE VehicleRecalls ADD COLUMN OdoKm INTEGER NULL",
            "ALTER TABLE VehicleRecalls ADD COLUMN TechnicianName TEXT NULL",
            "ALTER TABLE VehicleRecalls ADD COLUMN Note TEXT NULL",
            "ALTER TABLE Claims ADD COLUMN OdoKm INTEGER NOT NULL DEFAULT 0",
            "ALTER TABLE Claims ADD COLUMN OpCode TEXT NULL",
            "ALTER TABLE Claims ADD COLUMN ComponentGroup TEXT NULL",
            "ALTER TABLE Claims ADD COLUMN InspectorName TEXT NULL",
            "ALTER TABLE Claims ADD COLUMN InspectedAt TEXT NULL",
            "ALTER TABLE Claims ADD COLUMN InspectionNote TEXT NULL",
            "ALTER TABLE Claims ADD COLUMN ApprovalTier INTEGER NOT NULL DEFAULT 1",
            "ALTER TABLE Claims ADD COLUMN RequiresRma INTEGER NOT NULL DEFAULT 0",
            "ALTER TABLE Claims ADD COLUMN RmaStatus TEXT NOT NULL DEFAULT 'None'",
            "ALTER TABLE Events ADD COLUMN ActorEmail TEXT NULL",
            "ALTER TABLE Events ADD COLUMN OdoKm INTEGER NULL",
            "ALTER TABLE Events ADD COLUMN SourceDocNo TEXT NULL",
            "CREATE TABLE IF NOT EXISTS VehicleModels (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, ModelCode TEXT NOT NULL DEFAULT '', ModelName TEXT NOT NULL DEFAULT '', SpecCode TEXT NOT NULL DEFAULT '', SpecName TEXT NOT NULL DEFAULT '', Segment TEXT NOT NULL DEFAULT 'SUV', FuelType TEXT NOT NULL DEFAULT 'ICE', EngineCc INTEGER NOT NULL DEFAULT 0, BatteryKwh TEXT NOT NULL DEFAULT '0', WarrantyMonths INTEGER NOT NULL DEFAULT 36, WarrantyKm INTEGER NOT NULL DEFAULT 100000, EvBatteryWarrantyMonths INTEGER NOT NULL DEFAULT 96, InspectionCycleMonths INTEGER NOT NULL DEFAULT 36, WholesalePrice TEXT NOT NULL DEFAULT '0', MsrpPrice TEXT NOT NULL DEFAULT '0', Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS ColorMasters (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, ColorCode TEXT NOT NULL DEFAULT '', ColorNameVi TEXT NOT NULL DEFAULT '', ColorHex TEXT NOT NULL DEFAULT '#FFFFFF', PaintType TEXT NOT NULL DEFAULT 'Metallic', InteriorTrimCode TEXT NOT NULL DEFAULT 'BLK-LTH', SurchargeVnd TEXT NOT NULL DEFAULT '0', Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS StorageYards (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, StorageCode TEXT NOT NULL DEFAULT '', StorageName TEXT NOT NULL DEFAULT '', YardType TEXT NOT NULL DEFAULT 'RegionalHub', Region TEXT NOT NULL DEFAULT 'North', ProvinceCode TEXT NOT NULL DEFAULT 'HN', Address TEXT NOT NULL DEFAULT '', TotalSlots INTEGER NOT NULL DEFAULT 200, OccupiedSlots INTEGER NOT NULL DEFAULT 0, HasPdiBay INTEGER NOT NULL DEFAULT 1, HasEvCharger INTEGER NOT NULL DEFAULT 0, ManagerName TEXT NULL, ManagerPhone TEXT NULL, Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS Dealers (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, DealerCode TEXT NOT NULL DEFAULT '', DealerName TEXT NOT NULL DEFAULT '', DealerTier TEXT NOT NULL DEFAULT '3S', TaxCode TEXT NOT NULL DEFAULT '', Region TEXT NOT NULL DEFAULT 'North', ProvinceCode TEXT NOT NULL DEFAULT 'HN', Address TEXT NOT NULL DEFAULT '', DefaultStorageCode TEXT NOT NULL DEFAULT 'KHO-NB01', CreditLimitVnd TEXT NOT NULL DEFAULT '0', CurrentArVnd TEXT NOT NULL DEFAULT '0', IsDeliveryBlocked INTEGER NOT NULL DEFAULT 0, ContactPerson TEXT NULL, Phone TEXT NULL, Email TEXT NULL, Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS WarrantyPolicies (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, PolicyCode TEXT NOT NULL DEFAULT '', PolicyName TEXT NOT NULL DEFAULT '', ModelCode TEXT NOT NULL DEFAULT 'ALL', ComponentGroup TEXT NOT NULL DEFAULT 'Basic', DurationMonths INTEGER NOT NULL DEFAULT 36, MileageLimitKm INTEGER NOT NULL DEFAULT 100000, AutoApproveLimitVnd TEXT NOT NULL DEFAULT '5000000', RequireRmaAboveVnd TEXT NOT NULL DEFAULT '15000000', HourlyRateVnd TEXT NOT NULL DEFAULT '450000', Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS Transporters (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, TransporterCode TEXT NOT NULL DEFAULT '', CompanyName TEXT NOT NULL DEFAULT '', TaxCode TEXT NOT NULL DEFAULT '', ContractNo TEXT NOT NULL DEFAULT '', TruckPlateNo TEXT NOT NULL DEFAULT '', TrailerCapacity INTEGER NOT NULL DEFAULT 6, DriverName TEXT NOT NULL DEFAULT '', DriverPhone TEXT NOT NULL DEFAULT '', SlaOnTimeTargetPct TEXT NOT NULL DEFAULT '95', RatePerVehicleVnd TEXT NOT NULL DEFAULT '4500000', Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS PdiTemplates (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, TemplateCode TEXT NOT NULL DEFAULT '', FuelTypeScope TEXT NOT NULL DEFAULT 'ALL', GroupName TEXT NOT NULL DEFAULT 'Ngoại thất', ItemCode TEXT NOT NULL DEFAULT '', ItemName TEXT NOT NULL DEFAULT '', Severity TEXT NOT NULL DEFAULT 'Major', ExpectedSpec TEXT NOT NULL DEFAULT 'Đạt', SortOrder INTEGER NOT NULL DEFAULT 1, Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS PdiRecords (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, RecordNo TEXT NOT NULL DEFAULT '', Vin TEXT NOT NULL DEFAULT '', TemplateCode TEXT NOT NULL DEFAULT 'PDI-STD-2026', InspectorName TEXT NOT NULL DEFAULT '', OdoKm INTEGER NOT NULL DEFAULT 0, BatterySohPct TEXT NULL, ItemsJson TEXT NOT NULL DEFAULT '[]', PassedCount INTEGER NOT NULL DEFAULT 0, FailedCount INTEGER NOT NULL DEFAULT 0, OverallResult TEXT NOT NULL DEFAULT 'Passed', ReworkRequired INTEGER NOT NULL DEFAULT 0, ReworkStatus TEXT NOT NULL DEFAULT 'None', ReworkNote TEXT NULL, InspectedAt TEXT NOT NULL DEFAULT '', ReworkCompletedAt TEXT NULL)",
            "CREATE TABLE IF NOT EXISTS FleetTelemetryLogs (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, Vin TEXT NOT NULL DEFAULT '', DriverName TEXT NULL, RouteName TEXT NULL, OdoKm INTEGER NOT NULL DEFAULT 0, FuelOrKwh TEXT NOT NULL DEFAULT '0', BatterySohPct TEXT NULL, CostVnd TEXT NOT NULL DEFAULT '0', LogType TEXT NOT NULL DEFAULT 'OdoFuel', ServiceDueKm INTEGER NULL, NextInspectionDate TEXT NULL, PlateNo TEXT NULL, AlertStatus TEXT NOT NULL DEFAULT 'Normal', Note TEXT NULL, LoggedAt TEXT NOT NULL DEFAULT '')",
            "ALTER TABLE DeliveryOrders ADD COLUMN CreditOverrideApproved INTEGER NOT NULL DEFAULT 0",
            "ALTER TABLE DeliveryOrders ADD COLUMN CreditOverrideReason TEXT NULL",
            "ALTER TABLE DeliveryOrders ADD COLUMN FreightPaidBy TEXT NULL",
            "ALTER TABLE DeliveryOrders ADD COLUMN TotalValueVnd TEXT NOT NULL DEFAULT '0'",
            "ALTER TABLE Claims ADD COLUMN SettlementBatchNo TEXT NULL",
            "ALTER TABLE TransportRequests ADD COLUMN RouteCode TEXT NULL",
            "ALTER TABLE TransportRequests ADD COLUMN FreightFeeVnd TEXT NOT NULL DEFAULT '0'",
            "ALTER TABLE TransportRequests ADD COLUMN TollFeeVnd TEXT NOT NULL DEFAULT '0'",
            "ALTER TABLE TransportRequests ADD COLUMN FreightSettlementStatus TEXT NOT NULL DEFAULT 'Unsettled'",
            "ALTER TABLE TransportRequests ADD COLUMN FreightSettledAt TEXT NULL",
            "CREATE TABLE IF NOT EXISTS TransportRoutes (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, RouteCode TEXT NOT NULL DEFAULT '', RouteName TEXT NOT NULL DEFAULT '', FromStorageCode TEXT NOT NULL DEFAULT '', ToStorageCode TEXT NOT NULL DEFAULT '', DistanceKm INTEGER NOT NULL DEFAULT 0, StandardSlaHours INTEGER NOT NULL DEFAULT 24, RatePerVehicleVnd TEXT NOT NULL DEFAULT '0', FullTruckRateVnd TEXT NOT NULL DEFAULT '0', TollFeeVnd TEXT NOT NULL DEFAULT '0', Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS FrtLaborRates (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, OpCode TEXT NOT NULL DEFAULT '', OpName TEXT NOT NULL DEFAULT '', ComponentGroup TEXT NOT NULL DEFAULT 'Basic', StandardHours TEXT NOT NULL DEFAULT '1', HourlyRateTier1Vnd TEXT NOT NULL DEFAULT '450000', HourlyRateTier2Vnd TEXT NOT NULL DEFAULT '520000', Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS RegistrationCenters (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, CenterCode TEXT NOT NULL DEFAULT '', CenterName TEXT NOT NULL DEFAULT '', CenterType TEXT NOT NULL DEFAULT 'DangKiem', ProvinceCode TEXT NOT NULL DEFAULT 'HN', Address TEXT NOT NULL DEFAULT '', Phone TEXT NOT NULL DEFAULT '', Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS RegFeeSchedules (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, ScheduleCode TEXT NOT NULL DEFAULT '', ProvinceCode TEXT NOT NULL DEFAULT 'HN', VehicleType TEXT NOT NULL DEFAULT '', FuelType TEXT NOT NULL DEFAULT 'ICE', RegistrationTaxPct TEXT NOT NULL DEFAULT '12', PlateFeeVnd TEXT NOT NULL DEFAULT '20000000', InspectionFeeVnd TEXT NOT NULL DEFAULT '350000', RoadFeeMonthlyVnd TEXT NOT NULL DEFAULT '130000', Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS VehicleOwners (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, OwnerCode TEXT NOT NULL DEFAULT '', OwnerType TEXT NOT NULL DEFAULT 'Personal', FullName TEXT NOT NULL DEFAULT '', IdentityOrTaxNo TEXT NOT NULL DEFAULT '', Phone TEXT NOT NULL DEFAULT '', Email TEXT NOT NULL DEFAULT '', ProvinceCode TEXT NOT NULL DEFAULT 'HN', Address TEXT NOT NULL DEFAULT '', PlateRetentionCount INTEGER NOT NULL DEFAULT 0, Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS FleetGroups (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, FleetCode TEXT NOT NULL DEFAULT '', FleetName TEXT NOT NULL DEFAULT '', TaxCode TEXT NOT NULL DEFAULT '', ManagerName TEXT NOT NULL DEFAULT '', ManagerPhone TEXT NOT NULL DEFAULT '', Region TEXT NOT NULL DEFAULT 'North', VehicleQuota INTEGER NOT NULL DEFAULT 20, Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS MaintenancePlans (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, PlanCode TEXT NOT NULL DEFAULT '', ModelCode TEXT NOT NULL DEFAULT 'ALL', FuelType TEXT NOT NULL DEFAULT 'ICE', IntervalKm INTEGER NOT NULL DEFAULT 5000, IntervalMonths INTEGER NOT NULL DEFAULT 6, ServicePackageName TEXT NOT NULL DEFAULT '', EstimatedLaborHours TEXT NOT NULL DEFAULT '1.5', EstimatedCostVnd TEXT NOT NULL DEFAULT '1800000', Active INTEGER NOT NULL DEFAULT 1, CreatedAt TEXT NOT NULL DEFAULT '')",
            "CREATE TABLE IF NOT EXISTS VehicleReservations (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, ReservationNo TEXT NOT NULL DEFAULT '', Vin TEXT NOT NULL DEFAULT '', DealerCode TEXT NOT NULL DEFAULT '', CustomerName TEXT NOT NULL DEFAULT '', CustomerPhone TEXT NULL, DepositVnd TEXT NOT NULL DEFAULT '0', ReservedAt TEXT NOT NULL DEFAULT '', ExpiresAt TEXT NOT NULL DEFAULT '', Status TEXT NOT NULL DEFAULT 'Active', Note TEXT NULL)",
            "CREATE TABLE IF NOT EXISTS TransitDamageClaims (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, ClaimNo TEXT NOT NULL DEFAULT '', DlvMnNo TEXT NOT NULL DEFAULT '', TransportReqNo TEXT NULL, Vin TEXT NOT NULL DEFAULT '', DealerCode TEXT NOT NULL DEFAULT '', TransporterCode TEXT NULL, DamageType TEXT NOT NULL DEFAULT 'MinorScratch', Description TEXT NOT NULL DEFAULT '', RepairEstimateVnd TEXT NOT NULL DEFAULT '0', CarrierLiabilityVnd TEXT NOT NULL DEFAULT '0', Status TEXT NOT NULL DEFAULT 'Pending', ResolvedBy TEXT NULL, CreatedAt TEXT NOT NULL DEFAULT '', SettledAt TEXT NULL)",
            "CREATE TABLE IF NOT EXISTS WarrantySettlementBatches (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, BatchNo TEXT NOT NULL DEFAULT '', DealerCode TEXT NOT NULL DEFAULT '', PeriodMonth TEXT NOT NULL DEFAULT '', ClaimCount INTEGER NOT NULL DEFAULT 0, TotalPartsVnd TEXT NOT NULL DEFAULT '0', TotalLaborVnd TEXT NOT NULL DEFAULT '0', TotalApprovedVnd TEXT NOT NULL DEFAULT '0', CreditMemoNo TEXT NULL, TaxInvoiceNo TEXT NULL, Status TEXT NOT NULL DEFAULT 'Open', CreatedAt TEXT NOT NULL DEFAULT '', SettledAt TEXT NULL)",
            "CREATE TABLE IF NOT EXISTS VehicleOwnerHistories (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, Vin TEXT NOT NULL DEFAULT '', OwnerName TEXT NOT NULL DEFAULT '', OwnerPhone TEXT NULL, IdentityOrTaxNo TEXT NULL, OwnerType TEXT NOT NULL DEFAULT 'Personal', PlateNo TEXT NULL, PlateStatus TEXT NOT NULL DEFAULT 'Active', IsAuctionPlate INTEGER NOT NULL DEFAULT 0, AcquiredAt TEXT NOT NULL DEFAULT '', TransferredAt TEXT NULL, Note TEXT NULL)",
            "CREATE TABLE IF NOT EXISTS FleetAssignments (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, AssignmentNo TEXT NOT NULL DEFAULT '', FleetCode TEXT NOT NULL DEFAULT '', Vin TEXT NOT NULL DEFAULT '', DriverName TEXT NOT NULL DEFAULT '', DriverPhone TEXT NULL, RouteName TEXT NULL, StartOdoKm INTEGER NOT NULL DEFAULT 0, CurrentOdoKm INTEGER NOT NULL DEFAULT 0, AssignedAt TEXT NOT NULL DEFAULT '', ReturnedAt TEXT NULL, Status TEXT NOT NULL DEFAULT 'Active', Note TEXT NULL)",
            "CREATE TABLE IF NOT EXISTS MaintenanceSchedules (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, ScheduleNo TEXT NOT NULL DEFAULT '', Vin TEXT NOT NULL DEFAULT '', PlanCode TEXT NOT NULL DEFAULT '', ServicePackageName TEXT NOT NULL DEFAULT '', TargetOdoKm INTEGER NOT NULL DEFAULT 0, TargetDate TEXT NOT NULL DEFAULT '', ActualOdoKm INTEGER NULL, CompletedAt TEXT NULL, EstimatedCostVnd TEXT NOT NULL DEFAULT '0', ActualCostVnd TEXT NULL, Status TEXT NOT NULL DEFAULT 'Scheduled', Note TEXT NULL)",
            "CREATE TABLE IF NOT EXISTS TaxInvoiceIntents (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, InvoiceNo TEXT NOT NULL DEFAULT '', RefType TEXT NOT NULL DEFAULT 'DeliveryOrder', RefNo TEXT NOT NULL DEFAULT '', DealerCode TEXT NOT NULL DEFAULT '', BuyerName TEXT NOT NULL DEFAULT '', BuyerTaxCode TEXT NOT NULL DEFAULT '', BuyerAddress TEXT NOT NULL DEFAULT '', NetAmountVnd TEXT NOT NULL DEFAULT '0', VatRatePct INTEGER NOT NULL DEFAULT 10, VatAmountVnd TEXT NOT NULL DEFAULT '0', TotalAmountVnd TEXT NOT NULL DEFAULT '0', AmountInWordsVi TEXT NOT NULL DEFAULT '', XmlPayload TEXT NOT NULL DEFAULT '', HiloStatus TEXT NOT NULL DEFAULT 'Draft', CqtCode TEXT NULL, CreatedAt TEXT NOT NULL DEFAULT '', SubmittedAt TEXT NULL)",
            "CREATE TABLE IF NOT EXISTS DocumentSequences (Id INTEGER PRIMARY KEY AUTOINCREMENT, OrgId TEXT NOT NULL, DocPrefix TEXT NOT NULL DEFAULT '', YearMonth INTEGER NOT NULL DEFAULT 0, LastNumber INTEGER NOT NULL DEFAULT 0)"
        };
        foreach (var s in alters)
        {
            try { await db.Database.ExecuteSqlRawAsync(s); }
            catch (Exception ex) { Log.Debug("SQLite schema check ({Sql}): {Msg}", s, ex.Message); }
        }
    }

    /// <summary>Tạo bảng/cột thêm-sau cho Postgres bằng ADO.NET DbCommand thuần (an toàn DDL trên Npgsql).</summary>
    private static async Task MigrateAsync(AppDbContext db)
    {
        if (!db.Database.IsNpgsql()) return;
        var stmts = new[]
        {
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"SpecCode\" text NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"ImageUrl\" text NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"VideoUrl\" text NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"PdfUrl\" text NULL",
            "CREATE TABLE IF NOT EXISTS public.\"MediaAssets\" (\"Id\" text PRIMARY KEY, \"OrgId\" uuid NOT NULL DEFAULT '44444444-4444-4444-4444-444444444444', \"OwnerType\" text NOT NULL DEFAULT '', \"OwnerId\" text NOT NULL DEFAULT '', \"ContentType\" text NOT NULL DEFAULT 'image/webp', \"Base64Data\" text NOT NULL DEFAULT '', \"UpdatedAtUtc\" timestamp NOT NULL DEFAULT now())",
            "ALTER TABLE public.\"MediaAssets\" ADD COLUMN IF NOT EXISTS \"OrgId\" uuid NOT NULL DEFAULT '44444444-4444-4444-4444-444444444444'",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"StorageCode\" text NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"PdiStatus\" text NOT NULL DEFAULT 'Pending'",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"PdiNote\" text NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"PdiAt\" timestamp NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"FuelType\" text NOT NULL DEFAULT 'ICE'",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"BatteryCapacityKwh\" numeric NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"BatterySohPct\" numeric NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"CurrentOdoKm\" integer NOT NULL DEFAULT 0",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"WholesalePrice\" numeric NOT NULL DEFAULT 0",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"MsrpPrice\" numeric NOT NULL DEFAULT 0",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"LifecycleStage\" text NOT NULL DEFAULT 'YardIn'",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"CustomClearanceNo\" text NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"CocNo\" text NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"RegistrationTaxRef\" text NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"PortArrivalDate\" timestamp NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"InspectionExpiry\" timestamp NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"InsuranceExpiry\" timestamp NULL",
            "ALTER TABLE public.\"DeliveryOrders\" ADD COLUMN IF NOT EXISTS \"OrderType\" text NOT NULL DEFAULT 'Wholesale'",
            "ALTER TABLE public.\"DeliveryOrders\" ADD COLUMN IF NOT EXISTS \"CreditOverrideApproved\" boolean NOT NULL DEFAULT false",
            "ALTER TABLE public.\"DeliveryOrders\" ADD COLUMN IF NOT EXISTS \"CreditOverrideReason\" text NULL",
            "ALTER TABLE public.\"DeliveryOrders\" ADD COLUMN IF NOT EXISTS \"FreightPaidBy\" text NULL DEFAULT 'OEM'",
            "ALTER TABLE public.\"DeliveryOrders\" ADD COLUMN IF NOT EXISTS \"TotalValueVnd\" numeric NOT NULL DEFAULT 0",
            "ALTER TABLE public.\"Recalls\" ADD COLUMN IF NOT EXISTS \"Severity\" text NOT NULL DEFAULT 'ServiceAction'",
            "ALTER TABLE public.\"Recalls\" ADD COLUMN IF NOT EXISTS \"VrNoticeNo\" text NULL",
            "ALTER TABLE public.\"Recalls\" ADD COLUMN IF NOT EXISTS \"DueDate\" timestamp NULL",
            "ALTER TABLE public.\"Recalls\" ADD COLUMN IF NOT EXISTS \"StandardLaborHours\" numeric NOT NULL DEFAULT 1.0",
            "ALTER TABLE public.\"VehicleRecalls\" ADD COLUMN IF NOT EXISTS \"AssignedDealerCode\" text NULL",
            "ALTER TABLE public.\"VehicleRecalls\" ADD COLUMN IF NOT EXISTS \"NotifiedAt\" timestamp NULL",
            "ALTER TABLE public.\"VehicleRecalls\" ADD COLUMN IF NOT EXISTS \"RepairOrderNo\" text NULL",
            "ALTER TABLE public.\"VehicleRecalls\" ADD COLUMN IF NOT EXISTS \"OdoKm\" integer NULL",
            "ALTER TABLE public.\"VehicleRecalls\" ADD COLUMN IF NOT EXISTS \"TechnicianName\" text NULL",
            "ALTER TABLE public.\"VehicleRecalls\" ADD COLUMN IF NOT EXISTS \"Note\" text NULL",
            "ALTER TABLE public.\"Claims\" ADD COLUMN IF NOT EXISTS \"OdoKm\" integer NOT NULL DEFAULT 0",
            "ALTER TABLE public.\"Claims\" ADD COLUMN IF NOT EXISTS \"OpCode\" text NULL",
            "ALTER TABLE public.\"Claims\" ADD COLUMN IF NOT EXISTS \"ComponentGroup\" text NULL",
            "ALTER TABLE public.\"Claims\" ADD COLUMN IF NOT EXISTS \"InspectorName\" text NULL",
            "ALTER TABLE public.\"Claims\" ADD COLUMN IF NOT EXISTS \"InspectedAt\" timestamp NULL",
            "ALTER TABLE public.\"Claims\" ADD COLUMN IF NOT EXISTS \"InspectionNote\" text NULL",
            "ALTER TABLE public.\"Claims\" ADD COLUMN IF NOT EXISTS \"ApprovalTier\" integer NOT NULL DEFAULT 1",
            "ALTER TABLE public.\"Claims\" ADD COLUMN IF NOT EXISTS \"RequiresRma\" boolean NOT NULL DEFAULT false",
            "ALTER TABLE public.\"Claims\" ADD COLUMN IF NOT EXISTS \"RmaStatus\" text NOT NULL DEFAULT 'None'",
            "ALTER TABLE public.\"Claims\" ADD COLUMN IF NOT EXISTS \"SettlementBatchNo\" text NULL",
            "ALTER TABLE public.\"TransportRequests\" ADD COLUMN IF NOT EXISTS \"RouteCode\" text NULL",
            "ALTER TABLE public.\"TransportRequests\" ADD COLUMN IF NOT EXISTS \"FreightFeeVnd\" numeric NOT NULL DEFAULT 0",
            "ALTER TABLE public.\"TransportRequests\" ADD COLUMN IF NOT EXISTS \"TollFeeVnd\" numeric NOT NULL DEFAULT 0",
            "ALTER TABLE public.\"TransportRequests\" ADD COLUMN IF NOT EXISTS \"FreightSettlementStatus\" text NOT NULL DEFAULT 'Unsettled'",
            "ALTER TABLE public.\"TransportRequests\" ADD COLUMN IF NOT EXISTS \"FreightSettledAt\" timestamp NULL",
            "ALTER TABLE public.\"Events\" ADD COLUMN IF NOT EXISTS \"ActorEmail\" text NULL",
            "ALTER TABLE public.\"Events\" ADD COLUMN IF NOT EXISTS \"OdoKm\" integer NULL",
            "ALTER TABLE public.\"Events\" ADD COLUMN IF NOT EXISTS \"SourceDocNo\" text NULL",
            "CREATE TABLE IF NOT EXISTS public.\"Recalls\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"Code\" text NOT NULL DEFAULT '', \"Title\" text NOT NULL DEFAULT '', \"Model\" text NULL, \"Reason\" text NULL, \"Remedy\" text NULL, \"Severity\" text NOT NULL DEFAULT 'ServiceAction', \"VrNoticeNo\" text NULL, \"DueDate\" timestamp NULL, \"StandardLaborHours\" numeric NOT NULL DEFAULT 1.0, \"Status\" text NOT NULL DEFAULT 'Open', \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"VehicleRecalls\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"CampaignId\" bigint NOT NULL, \"Vin\" text NOT NULL DEFAULT '', \"Status\" text NOT NULL DEFAULT 'Open', \"AssignedDealerCode\" text NULL, \"NotifiedAt\" timestamp NULL, \"DoneAt\" timestamp NULL, \"DoneBy\" text NULL, \"RepairOrderNo\" text NULL, \"OdoKm\" integer NULL, \"TechnicianName\" text NULL, \"Note\" text NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"Claims\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"ClaimNo\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"Issue\" text NOT NULL DEFAULT '', \"OdoKm\" integer NOT NULL DEFAULT 0, \"OpCode\" text NULL, \"ComponentGroup\" text NULL, \"PartsCost\" numeric NOT NULL DEFAULT 0, \"LaborCost\" numeric NOT NULL DEFAULT 0, \"Status\" text NOT NULL DEFAULT 'Submitted', \"InspectorName\" text NULL, \"InspectedAt\" timestamp NULL, \"InspectionNote\" text NULL, \"DecisionNote\" text NULL, \"ApprovalTier\" integer NOT NULL DEFAULT 1, \"RequiresRma\" boolean NOT NULL DEFAULT false, \"RmaStatus\" text NOT NULL DEFAULT 'None', \"SettlementBatchNo\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"DecidedAt\" timestamp NULL, \"SettledAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"DocRequests\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"Code\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"DocType\" text NOT NULL DEFAULT 'Registration', \"Status\" text NOT NULL DEFAULT 'Requested', \"Note\" text NULL, \"TrackingNo\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"ApprovedAt\" timestamp NULL, \"ShippedAt\" timestamp NULL, \"ReceivedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"Transfers\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"Code\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"FromDealer\" text NULL, \"ToDealer\" text NOT NULL DEFAULT '', \"Status\" text NOT NULL DEFAULT 'Requested', \"Note\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"ApprovedAt\" timestamp NULL, \"ReceivedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"DeliveryMinutes\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"DlvMnNo\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"DoNo\" text NULL, \"TransporterCode\" text NULL, \"DriverName\" text NULL, \"DriverPhone\" text NULL, \"TruckPlateNo\" text NULL, \"FromStorage\" text NULL, \"ToStorage\" text NULL, \"OdoKm\" integer NOT NULL DEFAULT 0, \"ExteriorCondition\" text NULL, \"InteriorCondition\" text NULL, \"HasSpareWheel\" boolean NOT NULL DEFAULT true, \"HasToolKit\" boolean NOT NULL DEFAULT true, \"KeyCount\" integer NOT NULL DEFAULT 2, \"HasGuarantyBooklet\" boolean NOT NULL DEFAULT true, \"HasUserManual\" boolean NOT NULL DEFAULT true, \"HasOriginalCertificate\" boolean NOT NULL DEFAULT true, \"DeliveredBy\" text NULL, \"ReceivedBy\" text NULL, \"Status\" text NOT NULL DEFAULT 'Draft', \"Remark\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"HandoverDate\" timestamp NULL, \"ConfirmedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"CarRetrieves\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"RetrieveNo\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"ToStorage\" text NULL, \"Reason\" text NULL, \"Status\" text NOT NULL DEFAULT 'Requested', \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"ApprovedAt\" timestamp NULL, \"ReceivedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"CarRetrieveLines\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"CarRetrieveId\" bigint NOT NULL, \"RetrieveNo\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"StorageCode\" text NULL, \"Remark\" text NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"TransportRequests\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"TransportReqNo\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"TransporterCode\" text NULL, \"TransportContractNo\" text NULL, \"TruckPlateNo\" text NULL, \"DriverName\" text NULL, \"DriverPhone\" text NULL, \"FromStorage\" text NULL, \"ToStorage\" text NULL, \"EstimatedDeparture\" timestamp NULL, \"EstimatedArrival\" timestamp NULL, \"Status\" text NOT NULL DEFAULT 'Pending', \"RouteCode\" text NULL, \"FreightFeeVnd\" numeric NOT NULL DEFAULT 0, \"TollFeeVnd\" numeric NOT NULL DEFAULT 0, \"FreightSettlementStatus\" text NOT NULL DEFAULT 'Unsettled', \"FreightSettledAt\" timestamp NULL, \"Remark\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"ApprovedAt\" timestamp NULL, \"DispatchedAt\" timestamp NULL, \"CompletedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"TransportRequestLines\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"TransportRequestId\" bigint NOT NULL, \"TransportReqNo\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"DeliveryOrderNo\" text NULL, \"StorageCode\" text NULL, \"Status\" text NOT NULL DEFAULT 'Pending', \"Remark\" text NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"VehicleModels\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"ModelCode\" text NOT NULL DEFAULT '', \"ModelName\" text NOT NULL DEFAULT '', \"SpecCode\" text NOT NULL DEFAULT '', \"SpecName\" text NOT NULL DEFAULT '', \"Segment\" text NOT NULL DEFAULT 'SUV', \"FuelType\" text NOT NULL DEFAULT 'ICE', \"EngineCc\" integer NOT NULL DEFAULT 0, \"BatteryKwh\" numeric NOT NULL DEFAULT 0, \"WarrantyMonths\" integer NOT NULL DEFAULT 36, \"WarrantyKm\" integer NOT NULL DEFAULT 100000, \"EvBatteryWarrantyMonths\" integer NOT NULL DEFAULT 96, \"InspectionCycleMonths\" integer NOT NULL DEFAULT 36, \"WholesalePrice\" numeric NOT NULL DEFAULT 0, \"MsrpPrice\" numeric NOT NULL DEFAULT 0, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"ColorMasters\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"ColorCode\" text NOT NULL DEFAULT '', \"ColorNameVi\" text NOT NULL DEFAULT '', \"ColorHex\" text NOT NULL DEFAULT '#FFFFFF', \"PaintType\" text NOT NULL DEFAULT 'Metallic', \"InteriorTrimCode\" text NOT NULL DEFAULT 'BLK-LTH', \"SurchargeVnd\" numeric NOT NULL DEFAULT 0, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"StorageYards\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"StorageCode\" text NOT NULL DEFAULT '', \"StorageName\" text NOT NULL DEFAULT '', \"YardType\" text NOT NULL DEFAULT 'RegionalHub', \"Region\" text NOT NULL DEFAULT 'North', \"ProvinceCode\" text NOT NULL DEFAULT 'HN', \"Address\" text NOT NULL DEFAULT '', \"TotalSlots\" integer NOT NULL DEFAULT 200, \"OccupiedSlots\" integer NOT NULL DEFAULT 0, \"HasPdiBay\" boolean NOT NULL DEFAULT true, \"HasEvCharger\" boolean NOT NULL DEFAULT false, \"ManagerName\" text NULL, \"ManagerPhone\" text NULL, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"Dealers\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"DealerCode\" text NOT NULL DEFAULT '', \"DealerName\" text NOT NULL DEFAULT '', \"DealerTier\" text NOT NULL DEFAULT '3S', \"TaxCode\" text NOT NULL DEFAULT '', \"Region\" text NOT NULL DEFAULT 'North', \"ProvinceCode\" text NOT NULL DEFAULT 'HN', \"Address\" text NOT NULL DEFAULT '', \"DefaultStorageCode\" text NOT NULL DEFAULT 'KHO-NB01', \"CreditLimitVnd\" numeric NOT NULL DEFAULT 0, \"CurrentArVnd\" numeric NOT NULL DEFAULT 0, \"IsDeliveryBlocked\" boolean NOT NULL DEFAULT false, \"ContactPerson\" text NULL, \"Phone\" text NULL, \"Email\" text NULL, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"WarrantyPolicies\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"PolicyCode\" text NOT NULL DEFAULT '', \"PolicyName\" text NOT NULL DEFAULT '', \"ModelCode\" text NOT NULL DEFAULT 'ALL', \"ComponentGroup\" text NOT NULL DEFAULT 'Basic', \"DurationMonths\" integer NOT NULL DEFAULT 36, \"MileageLimitKm\" integer NOT NULL DEFAULT 100000, \"AutoApproveLimitVnd\" numeric NOT NULL DEFAULT 5000000, \"RequireRmaAboveVnd\" numeric NOT NULL DEFAULT 15000000, \"HourlyRateVnd\" numeric NOT NULL DEFAULT 450000, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"Transporters\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"TransporterCode\" text NOT NULL DEFAULT '', \"CompanyName\" text NOT NULL DEFAULT '', \"TaxCode\" text NOT NULL DEFAULT '', \"ContractNo\" text NOT NULL DEFAULT '', \"TruckPlateNo\" text NOT NULL DEFAULT '', \"TrailerCapacity\" integer NOT NULL DEFAULT 6, \"DriverName\" text NOT NULL DEFAULT '', \"DriverPhone\" text NOT NULL DEFAULT '', \"SlaOnTimeTargetPct\" numeric NOT NULL DEFAULT 95, \"RatePerVehicleVnd\" numeric NOT NULL DEFAULT 4500000, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"PdiTemplates\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"TemplateCode\" text NOT NULL DEFAULT '', \"FuelTypeScope\" text NOT NULL DEFAULT 'ALL', \"GroupName\" text NOT NULL DEFAULT 'Ngoại thất', \"ItemCode\" text NOT NULL DEFAULT '', \"ItemName\" text NOT NULL DEFAULT '', \"Severity\" text NOT NULL DEFAULT 'Major', \"ExpectedSpec\" text NOT NULL DEFAULT 'Đạt', \"SortOrder\" integer NOT NULL DEFAULT 1, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"PdiRecords\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"RecordNo\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"TemplateCode\" text NOT NULL DEFAULT 'PDI-STD-2026', \"InspectorName\" text NOT NULL DEFAULT '', \"OdoKm\" integer NOT NULL DEFAULT 0, \"BatterySohPct\" numeric NULL, \"ItemsJson\" text NOT NULL DEFAULT '[]', \"PassedCount\" integer NOT NULL DEFAULT 0, \"FailedCount\" integer NOT NULL DEFAULT 0, \"OverallResult\" text NOT NULL DEFAULT 'Passed', \"ReworkRequired\" boolean NOT NULL DEFAULT false, \"ReworkStatus\" text NOT NULL DEFAULT 'None', \"ReworkNote\" text NULL, \"InspectedAt\" timestamp NOT NULL DEFAULT now(), \"ReworkCompletedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"FleetTelemetryLogs\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"Vin\" text NOT NULL DEFAULT '', \"DriverName\" text NULL, \"RouteName\" text NULL, \"OdoKm\" integer NOT NULL DEFAULT 0, \"FuelOrKwh\" numeric NOT NULL DEFAULT 0, \"BatterySohPct\" numeric NULL, \"CostVnd\" numeric NOT NULL DEFAULT 0, \"LogType\" text NOT NULL DEFAULT 'OdoFuel', \"ServiceDueKm\" integer NULL, \"NextInspectionDate\" timestamp NULL, \"PlateNo\" text NULL, \"AlertStatus\" text NOT NULL DEFAULT 'Normal', \"Note\" text NULL, \"LoggedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"TransportRoutes\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"RouteCode\" text NOT NULL DEFAULT '', \"RouteName\" text NOT NULL DEFAULT '', \"FromStorageCode\" text NOT NULL DEFAULT '', \"ToStorageCode\" text NOT NULL DEFAULT '', \"DistanceKm\" integer NOT NULL DEFAULT 0, \"StandardSlaHours\" integer NOT NULL DEFAULT 24, \"RatePerVehicleVnd\" numeric NOT NULL DEFAULT 0, \"FullTruckRateVnd\" numeric NOT NULL DEFAULT 0, \"TollFeeVnd\" numeric NOT NULL DEFAULT 0, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"FrtLaborRates\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"OpCode\" text NOT NULL DEFAULT '', \"OpName\" text NOT NULL DEFAULT '', \"ComponentGroup\" text NOT NULL DEFAULT 'Basic', \"StandardHours\" numeric NOT NULL DEFAULT 1, \"HourlyRateTier1Vnd\" numeric NOT NULL DEFAULT 450000, \"HourlyRateTier2Vnd\" numeric NOT NULL DEFAULT 520000, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"RegistrationCenters\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"CenterCode\" text NOT NULL DEFAULT '', \"CenterName\" text NOT NULL DEFAULT '', \"CenterType\" text NOT NULL DEFAULT 'DangKiem', \"ProvinceCode\" text NOT NULL DEFAULT 'HN', \"Address\" text NOT NULL DEFAULT '', \"Phone\" text NOT NULL DEFAULT '', \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"RegFeeSchedules\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"ScheduleCode\" text NOT NULL DEFAULT '', \"ProvinceCode\" text NOT NULL DEFAULT 'HN', \"VehicleType\" text NOT NULL DEFAULT '', \"FuelType\" text NOT NULL DEFAULT 'ICE', \"RegistrationTaxPct\" numeric NOT NULL DEFAULT 12, \"PlateFeeVnd\" numeric NOT NULL DEFAULT 20000000, \"InspectionFeeVnd\" numeric NOT NULL DEFAULT 350000, \"RoadFeeMonthlyVnd\" numeric NOT NULL DEFAULT 130000, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"VehicleOwners\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"OwnerCode\" text NOT NULL DEFAULT '', \"OwnerType\" text NOT NULL DEFAULT 'Personal', \"FullName\" text NOT NULL DEFAULT '', \"IdentityOrTaxNo\" text NOT NULL DEFAULT '', \"Phone\" text NOT NULL DEFAULT '', \"Email\" text NOT NULL DEFAULT '', \"ProvinceCode\" text NOT NULL DEFAULT 'HN', \"Address\" text NOT NULL DEFAULT '', \"PlateRetentionCount\" integer NOT NULL DEFAULT 0, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"FleetGroups\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"FleetCode\" text NOT NULL DEFAULT '', \"FleetName\" text NOT NULL DEFAULT '', \"TaxCode\" text NOT NULL DEFAULT '', \"ManagerName\" text NOT NULL DEFAULT '', \"ManagerPhone\" text NOT NULL DEFAULT '', \"Region\" text NOT NULL DEFAULT 'North', \"VehicleQuota\" integer NOT NULL DEFAULT 20, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"MaintenancePlans\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"PlanCode\" text NOT NULL DEFAULT '', \"ModelCode\" text NOT NULL DEFAULT 'ALL', \"FuelType\" text NOT NULL DEFAULT 'ICE', \"IntervalKm\" integer NOT NULL DEFAULT 5000, \"IntervalMonths\" integer NOT NULL DEFAULT 6, \"ServicePackageName\" text NOT NULL DEFAULT '', \"EstimatedLaborHours\" numeric NOT NULL DEFAULT 1.5, \"EstimatedCostVnd\" numeric NOT NULL DEFAULT 1800000, \"Active\" boolean NOT NULL DEFAULT true, \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"VehicleReservations\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"ReservationNo\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"CustomerName\" text NOT NULL DEFAULT '', \"CustomerPhone\" text NULL, \"DepositVnd\" numeric NOT NULL DEFAULT 0, \"ReservedAt\" timestamp NOT NULL DEFAULT now(), \"ExpiresAt\" timestamp NOT NULL DEFAULT now(), \"Status\" text NOT NULL DEFAULT 'Active', \"Note\" text NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"TransitDamageClaims\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"ClaimNo\" text NOT NULL DEFAULT '', \"DlvMnNo\" text NOT NULL DEFAULT '', \"TransportReqNo\" text NULL, \"Vin\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"TransporterCode\" text NULL, \"DamageType\" text NOT NULL DEFAULT 'MinorScratch', \"Description\" text NOT NULL DEFAULT '', \"RepairEstimateVnd\" numeric NOT NULL DEFAULT 0, \"CarrierLiabilityVnd\" numeric NOT NULL DEFAULT 0, \"Status\" text NOT NULL DEFAULT 'Pending', \"ResolvedBy\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"SettledAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"WarrantySettlementBatches\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"BatchNo\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"PeriodMonth\" text NOT NULL DEFAULT '', \"ClaimCount\" integer NOT NULL DEFAULT 0, \"TotalPartsVnd\" numeric NOT NULL DEFAULT 0, \"TotalLaborVnd\" numeric NOT NULL DEFAULT 0, \"TotalApprovedVnd\" numeric NOT NULL DEFAULT 0, \"CreditMemoNo\" text NULL, \"TaxInvoiceNo\" text NULL, \"Status\" text NOT NULL DEFAULT 'Open', \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"SettledAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"VehicleOwnerHistories\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"Vin\" text NOT NULL DEFAULT '', \"OwnerName\" text NOT NULL DEFAULT '', \"OwnerPhone\" text NULL, \"IdentityOrTaxNo\" text NULL, \"OwnerType\" text NOT NULL DEFAULT 'Personal', \"PlateNo\" text NULL, \"PlateStatus\" text NOT NULL DEFAULT 'Active', \"IsAuctionPlate\" boolean NOT NULL DEFAULT false, \"AcquiredAt\" timestamp NOT NULL DEFAULT now(), \"TransferredAt\" timestamp NULL, \"Note\" text NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"FleetAssignments\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"AssignmentNo\" text NOT NULL DEFAULT '', \"FleetCode\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"DriverName\" text NOT NULL DEFAULT '', \"DriverPhone\" text NULL, \"RouteName\" text NULL, \"StartOdoKm\" integer NOT NULL DEFAULT 0, \"CurrentOdoKm\" integer NOT NULL DEFAULT 0, \"AssignedAt\" timestamp NOT NULL DEFAULT now(), \"ReturnedAt\" timestamp NULL, \"Status\" text NOT NULL DEFAULT 'Active', \"Note\" text NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"MaintenanceSchedules\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"ScheduleNo\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"PlanCode\" text NOT NULL DEFAULT '', \"ServicePackageName\" text NOT NULL DEFAULT '', \"TargetOdoKm\" integer NOT NULL DEFAULT 0, \"TargetDate\" timestamp NOT NULL DEFAULT now(), \"ActualOdoKm\" integer NULL, \"CompletedAt\" timestamp NULL, \"EstimatedCostVnd\" numeric NOT NULL DEFAULT 0, \"ActualCostVnd\" numeric NULL, \"Status\" text NOT NULL DEFAULT 'Scheduled', \"Note\" text NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"TaxInvoiceIntents\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"InvoiceNo\" text NOT NULL DEFAULT '', \"RefType\" text NOT NULL DEFAULT 'DeliveryOrder', \"RefNo\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"BuyerName\" text NOT NULL DEFAULT '', \"BuyerTaxCode\" text NOT NULL DEFAULT '', \"BuyerAddress\" text NOT NULL DEFAULT '', \"NetAmountVnd\" numeric NOT NULL DEFAULT 0, \"VatRatePct\" integer NOT NULL DEFAULT 10, \"VatAmountVnd\" numeric NOT NULL DEFAULT 0, \"TotalAmountVnd\" numeric NOT NULL DEFAULT 0, \"AmountInWordsVi\" text NOT NULL DEFAULT '', \"XmlPayload\" text NOT NULL DEFAULT '', \"HiloStatus\" text NOT NULL DEFAULT 'Draft', \"CqtCode\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"SubmittedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"DocumentSequences\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"DocPrefix\" text NOT NULL DEFAULT '', \"YearMonth\" integer NOT NULL DEFAULT 0, \"LastNumber\" bigint NOT NULL DEFAULT 0)"
        };
        var conn = db.Database.GetDbConnection();
        if (conn.State != System.Data.ConnectionState.Open)
            await conn.OpenAsync();
        foreach (var s in stmts)
        {
            try
            {
                await using var cmd = conn.CreateCommand();
                cmd.CommandText = s;
                await cmd.ExecuteNonQueryAsync();
            }
            catch (Exception ex) { Log.Warning("Postgres schema migration ({Sql}): {Msg}", s, ex.Message); }
        }
    }
}
