using Microsoft.EntityFrameworkCore;
using MiniVehicle.Models;
using Serilog;

namespace MiniVehicle.Data;

public static class Seeder
{
    public static async Task SeedAsync(AppDbContext db)
    {
        await db.Database.EnsureCreatedAsync();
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

        // 1. Backfill 22 xe & tài sản giá trị cao theo số khung VIN (idempotent theo Vin)
        var seedVehicles = new List<Vehicle>
        {
            new() { OrgId = org, Vin = "KMHCT41DBRU000001", Model = "Accent 1.5 AT Đặc Biệt", SpecCode = "ACC-SPE", StorageCode = "KHO-NB01", Color = "Trắng", ModelYear = 2026, EngineNo = "G4FM000101", PdiStatus = "Passed", PdiNote = "Đạt kiểm tra xuất xưởng", PdiAt = now.AddDays(-6), Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-7) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000002", Model = "Creta 1.5 Cao cấp", SpecCode = "CRE-PRE", StorageCode = "KHO-NB01", Color = "Đen", ModelYear = 2026, EngineNo = "G4FL000202", PdiStatus = "Pending", Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-5) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000003", Model = "Tucson 2.0 Xăng Đặc Biệt", SpecCode = "TUC-SPE", StorageCode = "KHO-NB02", Color = "Xanh Dương", ModelYear = 2026, EngineNo = "G4NA000303", PdiStatus = "Passed", PdiNote = "PDI hoàn tất, đủ 2 chìa", PdiAt = now.AddDays(-4), Status = VehicleStatus.Allocated, DealerCode = "VN001", CreatedAt = now.AddDays(-6) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000004", Model = "Santa Fe 2.5 HTRAC", SpecCode = "SF25-CAL", StorageCode = "KHO-NB01", Color = "Bạc", ModelYear = 2026, EngineNo = "G4KN000404", PdiStatus = "Passed", PdiAt = now.AddDays(-4), Status = VehicleStatus.OnDelivery, DealerCode = "VN001", CreatedAt = now.AddDays(-8) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000005", Model = "Custin 1.5T Đặc Biệt", SpecCode = "CUS-SPE", StorageCode = "DL-VN002", Color = "Xám Kim Loại", ModelYear = 2026, EngineNo = "G4FP000505", PdiStatus = "Passed", PdiAt = now.AddDays(-18), Status = VehicleStatus.Delivered, DealerCode = "VN002", OwnerName = "Nguyễn Văn Hùng", OwnerPhone = "0912345678", PlateNo = "30K-688.88", DeliveredAt = now.AddDays(-14), WarrantyStart = now.AddDays(-14), WarrantyEnd = now.AddDays(-14).AddMonths(36), CreatedAt = now.AddDays(-20) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000006", Model = "Palisade 2.2D Exclusive", SpecCode = "PAL-EXC", StorageCode = "DL-VN001", Color = "Đen Ngọc Trai", ModelYear = 2026, EngineNo = "D4HB000606", PdiStatus = "Passed", PdiAt = now.AddDays(-25), Status = VehicleStatus.Delivered, DealerCode = "VN001", OwnerName = "Công ty CP Logistics An Phát", OwnerPhone = "0988112233", PlateNo = "29A-999.66", DeliveredAt = now.AddDays(-21), WarrantyStart = now.AddDays(-21), WarrantyEnd = now.AddDays(-21).AddMonths(36), CreatedAt = now.AddDays(-28) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000007", Model = "Elantra 1.6 Turbo N-Line", SpecCode = "ELA-N", StorageCode = "KHO-HCM01", Color = "Đỏ", ModelYear = 2026, EngineNo = "G4FP000707", PdiStatus = "Passed", PdiAt = now.AddDays(-3), Status = VehicleStatus.Allocated, DealerCode = "VN003", CreatedAt = now.AddDays(-4) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000008", Model = "Stargazer X 1.5 Cao cấp", SpecCode = "STG-PRE", StorageCode = "KHO-NB01", Color = "Trắng", ModelYear = 2026, EngineNo = "G4FL000808", PdiStatus = "Passed", PdiAt = now.AddDays(-2), Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-3) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000009", Model = "IONIQ 5 Exclusive 72.6kWh", SpecCode = "IQ5-EXC", StorageCode = "KHO-NB01", Color = "Xám Titan", ModelYear = 2026, EngineNo = "EV58000909", PdiStatus = "Passed", PdiNote = "Kiểm tra pin cao áp đạt 100%", PdiAt = now.AddDays(-3), Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-5) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000010", Model = "Santa Fe 2.5 Calligraphy", SpecCode = "SF25-CAL", StorageCode = "KHO-HCM01", Color = "Xanh Rừng", ModelYear = 2026, EngineNo = "G4KN001010", PdiStatus = "Passed", PdiAt = now.AddDays(-2), Status = VehicleStatus.Allocated, DealerCode = "VN003", CreatedAt = now.AddDays(-5) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000011", Model = "Tucson 1.6 Turbo HTRAC", SpecCode = "TUC-TRB", StorageCode = "DL-VN004", Color = "Trắng Ngọc", ModelYear = 2026, EngineNo = "G4FP001111", PdiStatus = "Passed", PdiAt = now.AddDays(-12), Status = VehicleStatus.Delivered, DealerCode = "VN004", OwnerName = "Trần Thị Minh Châu", OwnerPhone = "0903889911", PlateNo = "51K-772.19", DeliveredAt = now.AddDays(-9), WarrantyStart = now.AddDays(-9), WarrantyEnd = now.AddDays(-9).AddMonths(36), CreatedAt = now.AddDays(-15) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000012", Model = "Creta 1.5 Đặc Biệt", SpecCode = "CRE-SPE", StorageCode = "KHO-DN01", Color = "Đỏ Đô", ModelYear = 2026, EngineNo = "G4FL001212", PdiStatus = "Pending", PdiNote = "Đang chờ kiểm tra PDI tại kho Đà Nẵng", Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-2) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000013", Model = "Accent 1.5 AT Cao cấp", SpecCode = "ACC-PRE", StorageCode = "DL-VN002", Color = "Bạc", ModelYear = 2026, EngineNo = "G4FM001313", PdiStatus = "Passed", PdiAt = now.AddDays(-30), Status = VehicleStatus.Delivered, DealerCode = "VN002", OwnerName = "Phạm Quốc Bảo", OwnerPhone = "0936778899", PlateNo = "30L-115.42", DeliveredAt = now.AddDays(-26), WarrantyStart = now.AddDays(-26), WarrantyEnd = now.AddDays(-26).AddMonths(36), CreatedAt = now.AddDays(-32) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000014", Model = "Venue 1.0 Turbo Đặc Biệt", SpecCode = "VEN-SPE", StorageCode = "KHO-NB02", Color = "Vàng Cát", ModelYear = 2026, EngineNo = "G3LC001414", PdiStatus = "Failed", PdiNote = "Xước nhẹ cản sau, đang xử lý sơn lại tại xưởng PDI", PdiAt = now.AddDays(-1), Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-3) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000015", Model = "Custin 2.0T Cao cấp", SpecCode = "CUS-PRE", StorageCode = "KHO-HCM01", Color = "Đen", ModelYear = 2026, EngineNo = "G4KL001515", PdiStatus = "Passed", PdiAt = now.AddDays(-2), Status = VehicleStatus.OnDelivery, DealerCode = "VN005", CreatedAt = now.AddDays(-6) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000016", Model = "Palisade 2.2D Prestige", SpecCode = "PAL-PRE", StorageCode = "DL-VN001", Color = "Trắng Ngọc", ModelYear = 2026, EngineNo = "D4HB001616", PdiStatus = "Passed", PdiAt = now.AddDays(-40), Status = VehicleStatus.Delivered, DealerCode = "VN001", OwnerName = "Lê Hoàng Nam", OwnerPhone = "0977445566", PlateNo = "30K-889.01", DeliveredAt = now.AddDays(-35), WarrantyStart = now.AddDays(-35), WarrantyEnd = now.AddDays(-35).AddMonths(36), CreatedAt = now.AddDays(-42) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000017", Model = "Grand i10 1.2 AT Sedan", SpecCode = "I10-SED", StorageCode = "KHO-NB01", Color = "Xanh Lam", ModelYear = 2026, EngineNo = "G4LA001717", PdiStatus = "Passed", PdiAt = now.AddDays(-2), Status = VehicleStatus.Allocated, DealerCode = "VN002", CreatedAt = now.AddDays(-4) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000018", Model = "Stargazer 1.5 Tiêu chuẩn", SpecCode = "STG-STD", StorageCode = "KHO-DN01", Color = "Xám", ModelYear = 2026, EngineNo = "G4FL001818", PdiStatus = "Pending", Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-1) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000019", Model = "Elantra 2.0 AT Cao cấp", SpecCode = "ELA-PRE", StorageCode = "DL-VN003", Color = "Trắng", ModelYear = 2026, EngineNo = "G4NM001919", PdiStatus = "Passed", PdiAt = now.AddDays(-19), Status = VehicleStatus.Delivered, DealerCode = "VN003", OwnerName = "Vũ Minh Đức", OwnerPhone = "0909112244", PlateNo = "51K-349.88", DeliveredAt = now.AddDays(-16), WarrantyStart = now.AddDays(-16), WarrantyEnd = now.AddDays(-16).AddMonths(36), CreatedAt = now.AddDays(-22) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000020", Model = "Santa Fe Hybrid 1.6T", SpecCode = "SF-HEV", StorageCode = "KHO-NB01", Color = "Đen Ngọc", ModelYear = 2026, EngineNo = "G4FT002020", PdiStatus = "Passed", PdiNote = "Đủ bộ sạc và phụ kiện theo xe", PdiAt = now.AddHours(-12), Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-1) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000021", Model = "IONIQ 5 Prestige 72.6kWh", SpecCode = "IQ5-PRE", StorageCode = "DL-VN001", Color = "Xám Titan", ModelYear = 2026, EngineNo = "EV72002121", PdiStatus = "Passed", PdiNote = "Pin cao áp 100%, đã kích hoạt BH pin 8 năm", PdiAt = now.AddDays(-45), Status = VehicleStatus.Delivered, DealerCode = "VN001", OwnerName = "Công ty TNHH Công nghệ Xanh", OwnerPhone = "0913889977", PlateNo = "30L-518.90", DeliveredAt = now.AddDays(-42), WarrantyStart = now.AddDays(-42), WarrantyEnd = now.AddDays(-42).AddMonths(60), WarrantyMonths = 60, CreatedAt = now.AddDays(-48) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000022", Model = "Tucson 2.0 Dầu Đặc Biệt", SpecCode = "TUC-DSL", StorageCode = "DL-VN004", Color = "Đỏ Đô", ModelYear = 2025, EngineNo = "D4HA002222", PdiStatus = "Passed", PdiAt = now.AddDays(-120), Status = VehicleStatus.Delivered, DealerCode = "VN004", OwnerName = "Ngô Quang Vinh", OwnerPhone = "0919773344", PlateNo = "15K-209.55", DeliveredAt = now.AddDays(-115), WarrantyStart = now.AddDays(-115), WarrantyEnd = now.AddDays(-115).AddMonths(60), WarrantyMonths = 60, CreatedAt = now.AddDays(-125) }
        };
        foreach (var v in seedVehicles)
        {
            if (!await db.Vehicles.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.Vin == v.Vin))
                db.Vehicles.Add(v);
        }
        await db.SaveChangesAsync();

        // 2. Backfill 8 Lệnh giao xe (idempotent theo DoNo)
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
                var d = new DeliveryOrder { OrgId = org, DoNo = ds.DoNo, DealerCode = ds.DealerCode, Status = ds.Status, CreatedAt = ds.Created, DeliveredAt = ds.Delivered };
                db.DeliveryOrders.Add(d);
                await db.SaveChangesAsync();
                foreach (var vin in ds.Vins)
                    db.DeliveryOrderLines.Add(new DeliveryOrderLine { OrgId = org, DeliveryOrderId = d.Id, Vin = vin });
                await db.SaveChangesAsync();
            }
        }

        // 3. Backfill 6 Biên bản giao nhận kèm ODO km (idempotent theo DlvMnNo)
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
        {
            if (!await db.DeliveryMinutes.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.DlvMnNo == dm.DlvMnNo))
                db.DeliveryMinutes.Add(dm);
        }

        // 4. Yêu cầu vận chuyển xe lồng (idempotent theo TransportReqNo)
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

        // 5. Backfill 8 Yêu cầu bảo hành (idempotent theo ClaimNo)
        var claimSeeds = new List<WarrantyClaim>
        {
            new() { OrgId = org, ClaimNo = "WC26030101", Vin = "KMHCT41DBRU000005", DealerCode = "VN002", Issue = "Cảm biến áp suất lốp bánh trước trái báo lỗi chập chờn", PartsCost = 1_850_000m, LaborCost = 350_000m, Status = "Submitted", CreatedAt = now.AddDays(-1) },
            new() { OrgId = org, ClaimNo = "WC26022002", Vin = "KMHCT41DBRU000006", DealerCode = "VN001", Issue = "Mô-tơ gập gương chiếu hậu bên phụ phát tiếng kêu", PartsCost = 2_400_000m, LaborCost = 450_000m, Status = "Approved", DecisionNote = "Đủ điều kiện bảo hành chính hãng", CreatedAt = now.AddDays(-5), DecidedAt = now.AddDays(-3) },
            new() { OrgId = org, ClaimNo = "WC26022803", Vin = "KMHCT41DBRU000011", DealerCode = "VN004", Issue = "Màn hình giải trí AVN 10.25 inch bị treo khi kết nối CarPlay", PartsCost = 0m, LaborCost = 650_000m, Status = "Settled", DecisionNote = "Cập nhật firmware AVN & quyết toán", CreatedAt = now.AddDays(-7), DecidedAt = now.AddDays(-6), SettledAt = now.AddDays(-4) },
            new() { OrgId = org, ClaimNo = "WC26030404", Vin = "KMHCT41DBRU000016", DealerCode = "VN001", Issue = "Cần gạt nước mưa tự động phản hồi chậm", PartsCost = 920_000m, LaborCost = 250_000m, Status = "Submitted", CreatedAt = now.AddHours(-18) },
            new() { OrgId = org, ClaimNo = "WC26031005", Vin = "KMHCT41DBRU000021", DealerCode = "VN001", Issue = "Cổng sạc USB-C hàng ghế sau mất nguồn PD", PartsCost = 1_050_000m, LaborCost = 300_000m, Status = "Settled", DecisionNote = "Đã thay bo mạch nguồn USB-C mới theo bảo hành", CreatedAt = now.AddDays(-12), DecidedAt = now.AddDays(-10), SettledAt = now.AddDays(-8) },
            new() { OrgId = org, ClaimNo = "WC26031206", Vin = "KMHCT41DBRU000022", DealerCode = "VN004", Issue = "Van EGR báo lỗi khí thải tại 22.400 km", PartsCost = 3_600_000m, LaborCost = 850_000m, Status = "Approved", DecisionNote = "Duyệt thay cụm van EGR chính hãng", CreatedAt = now.AddDays(-6), DecidedAt = now.AddDays(-4) },
            new() { OrgId = org, ClaimNo = "WC26031507", Vin = "KMHCT41DBRU000013", DealerCode = "VN002", Issue = "Bóng đèn pha Halogen bên lái cháy sớm", PartsCost = 450_000m, LaborCost = 120_000m, Status = "Rejected", DecisionNote = "Vật tư tiêu hao quá thời hạn bảo hành 12 tháng", CreatedAt = now.AddDays(-9), DecidedAt = now.AddDays(-7) },
            new() { OrgId = org, ClaimNo = "WC26031808", Vin = "KMHCT41DBRU000019", DealerCode = "VN003", Issue = "Camera lùi bị mờ hơi ẩm bên trong ống kính", PartsCost = 2_150_000m, LaborCost = 400_000m, Status = "Settled", DecisionNote = "Đã thay mới camera chính hãng và quyết toán đại lý", CreatedAt = now.AddDays(-11), DecidedAt = now.AddDays(-9), SettledAt = now.AddDays(-7) }
        };
        foreach (var c in claimSeeds)
        {
            if (!await db.Claims.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.ClaimNo == c.ClaimNo))
                db.Claims.Add(c);
        }

        // 6. Chiến dịch triệu hồi (giữ đúng 5 chiến dịch idempotent theo Code để khớp bộ test chuẩn)
        var recallSeeds = new (RecallCampaign Campaign, string[] AffectedVins, bool FirstDone)[]
        {
            (new RecallCampaign { OrgId = org, Code = "RC-2026-ECU01", Title = "Cập nhật phần mềm điều khiển hộp số & ECU 2026", Model = "Santa Fe 2.5 HTRAC", Reason = "Tối ưu thuật toán sang số ở dải tốc độ thấp", Remedy = "Cập nhật phần mềm ECU miễn phí tại đại lý ủy quyền (30 phút)", Status = "Open", CreatedAt = now.AddDays(-10) }, ["KMHCT41DBRU000004"], false),
            (new RecallCampaign { OrgId = org, Code = "RC-2026-ABS02", Title = "Kiểm tra cảm biến tốc độ bánh xe ABS", Model = "Tucson 2.0 Xăng Đặc Biệt", Reason = "Nguy cơ nhiễu tín hiệu khi vận hành đường ngập nước", Remedy = "Thay thế chụp chống ẩm giắc cắm cảm biến ABS", Status = "Open", CreatedAt = now.AddDays(-8) }, ["KMHCT41DBRU000003"], false),
            (new RecallCampaign { OrgId = org, Code = "RC-2026-AIRBAG03", Title = "Hiệu chỉnh phần mềm hộp điều khiển túi khí ACU", Model = "Custin 1.5T Đặc Biệt", Reason = "Đảm bảo độ nhạy bung túi khí rèm bên phụ", Remedy = "Nạp lại tham số ACU bằng thiết bị chẩn đoán GDS", Status = "Open", CreatedAt = now.AddDays(-6) }, ["KMHCT41DBRU000005"], false),
            (new RecallCampaign { OrgId = org, Code = "RC-2026-FUEL04", Title = "Siết kiểm tra kẹp ống dẫn nhiên liệu áp suất cao", Model = "Palisade 2.2D Exclusive", Reason = "Phòng ngừa rò rỉ nhẹ tại đầu nối sau 10.000km", Remedy = "Kiểm tra mô-men siết và thay vòng đệm chuẩn", Status = "Closed", CreatedAt = now.AddDays(-20) }, ["KMHCT41DBRU000006"], true),
            (new RecallCampaign { OrgId = org, Code = "RC-2026-ADAS05", Title = "Cân chỉnh radar phanh khẩn cấp tự động FCA", Model = "IONIQ 5 Exclusive 72.6kWh", Reason = "Tăng độ chính xác nhận diện người đi bộ ban đêm", Remedy = "Cân chỉnh lại góc radar trước và cập nhật phần mềm ADAS", Status = "Open", CreatedAt = now.AddDays(-3) }, ["KMHCT41DBRU000009"], false)
        };
        foreach (var (camp, vins, done) in recallSeeds)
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
                        Status = done ? "Done" : "Open",
                        DoneAt = done ? now.AddDays(-12) : null,
                        DoneBy = done ? "VN001" : null
                    });
                }
                await db.SaveChangesAsync();
            }
        }

        // 7. Điều chuyển, ĐNGT, Thu hồi (idempotent theo mã phiếu)
        var transferSeeds = new[]
        {
            new StockTransfer { OrgId = org, Code = "TF26030101", Vin = "KMHCT41DBRU000003", FromDealer = "VN001", ToDealer = "VN002", Status = "Requested", Note = "Điều chuyển đáp ứng khách đặt cọc tại VN002", CreatedAt = now.AddHours(-12) },
            new StockTransfer { OrgId = org, Code = "TF26030202", Vin = "KMHCT41DBRU000010", FromDealer = "VN003", ToDealer = "VN005", Status = "Approved", Note = "Điều phối xe trưng bày showroom Bình Dương", CreatedAt = now.AddDays(-2), ApprovedAt = now.AddDays(-1) },
            new StockTransfer { OrgId = org, Code = "TF26031003", Vin = "KMHCT41DBRU000017", FromDealer = "VN002", ToDealer = "VN001", Status = "InTransit", Note = "Chuyển xe Grand i10 về Cầu Giấy giao khách", CreatedAt = now.AddDays(-3), ApprovedAt = now.AddDays(-2) },
            new StockTransfer { OrgId = org, Code = "TF26031404", Vin = "KMHCT41DBRU000007", FromDealer = "VN003", ToDealer = "VN004", Status = "Received", Note = "Đã nhận xe Elantra tại kho Hải Phòng", CreatedAt = now.AddDays(-8), ApprovedAt = now.AddDays(-7), ReceivedAt = now.AddDays(-5) },
            new StockTransfer { OrgId = org, Code = "TF26031805", Vin = "KMHCT41DBRU000009", FromDealer = "KHO-NB01", ToDealer = "VN001", Status = "Approved", Note = "Xuất xe IONIQ 5 trưng bày sự kiện lái thử EV", CreatedAt = now.AddDays(-1), ApprovedAt = now.AddHours(-6) }
        };
        foreach (var tf in transferSeeds)
        {
            if (!await db.Transfers.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.Code == tf.Code))
                db.Transfers.Add(tf);
        }

        var docSeeds = new[]
        {
            new DocRequest { OrgId = org, Code = "DR26030101", Vin = "KMHCT41DBRU000005", DealerCode = "VN002", DocType = "Registration", Status = "Approved", Note = "Hồ sơ đăng kiểm & hóa đơn gốc", CreatedAt = now.AddDays(-3), ApprovedAt = now.AddDays(-2) },
            new DocRequest { OrgId = org, Code = "DR26030202", Vin = "KMHCT41DBRU000011", DealerCode = "VN004", DocType = "COC", Status = "Shipped", TrackingNo = "EMS-992817", Note = "Phiếu kiểm tra chất lượng xuất xưởng", CreatedAt = now.AddDays(-5), ApprovedAt = now.AddDays(-4), ShippedAt = now.AddDays(-3) },
            new DocRequest { OrgId = org, Code = "DR26031003", Vin = "KMHCT41DBRU000006", DealerCode = "VN001", DocType = "Invoice", Status = "Received", TrackingNo = "VTP-881203", Note = "Hóa đơn GTGT gốc & tờ khai hải quan", CreatedAt = now.AddDays(-20), ApprovedAt = now.AddDays(-19), ShippedAt = now.AddDays(-18), ReceivedAt = now.AddDays(-17) },
            new DocRequest { OrgId = org, Code = "DR26031404", Vin = "KMHCT41DBRU000019", DealerCode = "VN003", DocType = "Warranty", Status = "Received", TrackingNo = "GHN-774011", Note = "Sổ bảo hành điện tử & chứng nhận xuất xưởng", CreatedAt = now.AddDays(-15), ApprovedAt = now.AddDays(-14), ShippedAt = now.AddDays(-13), ReceivedAt = now.AddDays(-12) },
            new DocRequest { OrgId = org, Code = "DR26031805", Vin = "KMHCT41DBRU000021", DealerCode = "VN001", DocType = "COC", Status = "Received", TrackingNo = "EMS-662091", Note = "Giấy chứng nhận an toàn kỹ thuật xe điện EV", CreatedAt = now.AddDays(-40), ApprovedAt = now.AddDays(-39), ShippedAt = now.AddDays(-38), ReceivedAt = now.AddDays(-37) }
        };
        foreach (var dr in docSeeds)
        {
            if (!await db.DocRequests.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.Code == dr.Code))
                db.DocRequests.Add(dr);
        }

        if (!await db.CarRetrieves.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.RetrieveNo == "RET26030101"))
        {
            var ret = new CarRetrieve { OrgId = org, RetrieveNo = "RET26030101", DealerCode = "VN003", ToStorage = "KHO-HCM01", Reason = "Điều chỉnh kế hoạch phân bổ tồn kho quý 1", Status = "Requested", CreatedAt = now.AddDays(-1) };
            db.CarRetrieves.Add(ret);
            await db.SaveChangesAsync();
            db.CarRetrieveLines.Add(new CarRetrieveLine { OrgId = org, CarRetrieveId = ret.Id, RetrieveNo = ret.RetrieveNo, Vin = "KMHCT41DBRU000007", StorageCode = "KHO-HCM01" });
        }

        // 8. Backfill 24 mốc lịch sử vòng đời, ODO km & bảo dưỡng xe (idempotent theo cặp Vin + Kind)
        var eventSeeds = new List<VehicleEvent>
        {
            new() { OrgId = org, Vin = "KMHCT41DBRU000001", Kind = "Created", Note = "Nhập kho KHO-NB01 (ODO: 4 km)", At = now.AddDays(-7) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000001", Kind = "PDI", Note = "Passed — Đạt kiểm tra xuất xưởng", At = now.AddDays(-6) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000003", Kind = "Allocated", Note = "Phân bổ cho đại lý VN001 (ODO: 6 km)", At = now.AddDays(-4) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000004", Kind = "DeliveryOrder", Note = "DO=DO26030101 Dealer=VN001 (ODO: 12 km)", At = now.AddDays(-2) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000005", Kind = "Delivered", Note = "Giao xe cho Nguyễn Văn Hùng (30K-688.88) — BH 36 tháng", At = now.AddDays(-14) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000005", Kind = "Service5kKm", Note = "Bảo dưỡng định kỳ 5.000 km (ODO: 5.120 km) tại VN002", At = now.AddDays(-2) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000006", Kind = "Delivered", Note = "Giao xe cho Công ty CP Logistics An Phát (29A-999.66)", At = now.AddDays(-21) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000006", Kind = "WarrantyClaimApproved", Note = "WC26022002 đã duyệt thay mô-tơ gập gương (ODO: 3.400 km)", At = now.AddDays(-3) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000011", Kind = "Delivered", Note = "Giao xe cho Trần Thị Minh Châu (51K-772.19)", At = now.AddDays(-9) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000011", Kind = "WarrantySettled", Note = "WC26022803 cập nhật firmware AVN tại ODO 1.850 km", At = now.AddDays(-4) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000013", Kind = "Delivered", Note = "Giao xe cho chủ đầu tiên Nguyễn Minh Tuấn", At = now.AddDays(-26) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000013", Kind = "Transferred", Note = "Sang tên chủ mới Phạm Quốc Bảo (30L-115.42)", At = now.AddDays(-10) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000013", Kind = "Service10kKm", Note = "Bảo dưỡng 10.000 km tại xưởng Cầu Giấy (ODO: 10.050 km)", At = now.AddDays(-3) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000014", Kind = "PDI", Note = "Failed — Xước nhẹ cản sau, đang xử lý sơn lại", At = now.AddDays(-1) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000016", Kind = "Delivered", Note = "Giao xe cho Công ty TNHH Hoàng Gia", At = now.AddDays(-35) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000016", Kind = "Transferred", Note = "Chuyển nhượng sang Lê Hoàng Nam (30K-889.01)", At = now.AddDays(-15) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000019", Kind = "Delivered", Note = "Giao xe cho Vũ Minh Đức (51K-349.88) tại VN003", At = now.AddDays(-16) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000019", Kind = "WarrantySettled", Note = "WC26031808 thay camera lùi bảo hành (ODO: 2.310 km)", At = now.AddDays(-7) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000021", Kind = "Created", Note = "Nhập kho xe điện IONIQ 5 KHO-NB01 (ODO: 5 km)", At = now.AddDays(-48) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000021", Kind = "Delivered", Note = "Bàn giao cho Công ty TNHH Công nghệ Xanh (30L-518.90)", At = now.AddDays(-42) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000021", Kind = "Service10kKm", Note = "Kiểm tra pin cao áp SOH 100% & cập nhật BMS (ODO: 9.800 km)", At = now.AddDays(-15) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000022", Kind = "Delivered", Note = "Giao xe cho Ngô Quang Vinh (15K-209.55) tại VN004", At = now.AddDays(-115) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000022", Kind = "Service10kKm", Note = "Bảo dưỡng định kỳ 10.000 km tại Hải Phòng (ODO: 10.420 km)", At = now.AddDays(-65) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000022", Kind = "Service20kKm", Note = "Bảo dưỡng 20.000 km & kiểm tra van EGR (ODO: 22.400 km)", At = now.AddDays(-6) }
        };
        foreach (var ev in eventSeeds)
        {
            if (!await db.Events.IgnoreQueryFilters().AnyAsync(x => x.OrgId == org && x.Vin == ev.Vin && x.Kind == ev.Kind))
                db.Events.Add(ev);
        }

        await db.SaveChangesAsync();
    }

    private static async Task MigrateSqliteAutoAsync(AppDbContext db)
    {
        if (!db.Database.IsSqlite()) return;
        var alters = new[]
        {
            "ALTER TABLE Vehicles ADD COLUMN SpecCode TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN StorageCode TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN PdiStatus TEXT NOT NULL DEFAULT 'Pending'",
            "ALTER TABLE Vehicles ADD COLUMN PdiNote TEXT NULL",
            "ALTER TABLE Vehicles ADD COLUMN PdiAt TEXT NULL"
        };
        foreach (var s in alters)
        {
            try { await db.Database.ExecuteSqlRawAsync(s); }
            catch (Exception ex) { Log.Debug("SQLite schema check ({Sql}): {Msg}", s, ex.Message); }
        }
    }

    /// <summary>Tạo bảng/cột thêm-sau cho Postgres (EnsureCreated chỉ tạo khi DB chưa tồn tại).</summary>
    private static async Task MigrateAsync(AppDbContext db)
    {
        if (!db.Database.IsNpgsql()) return;
        var stmts = new[]
        {
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"SpecCode\" text NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"StorageCode\" text NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"PdiStatus\" text NOT NULL DEFAULT 'Pending'",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"PdiNote\" text NULL",
            "ALTER TABLE public.\"Vehicles\" ADD COLUMN IF NOT EXISTS \"PdiAt\" timestamp NULL",
            "CREATE TABLE IF NOT EXISTS public.\"Recalls\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"Code\" text NOT NULL DEFAULT '', \"Title\" text NOT NULL DEFAULT '', \"Model\" text NULL, \"Reason\" text NULL, \"Remedy\" text NULL, \"Status\" text NOT NULL DEFAULT 'Open', \"CreatedAt\" timestamp NOT NULL DEFAULT now())",
            "CREATE TABLE IF NOT EXISTS public.\"VehicleRecalls\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"CampaignId\" bigint NOT NULL, \"Vin\" text NOT NULL DEFAULT '', \"Status\" text NOT NULL DEFAULT 'Open', \"DoneAt\" timestamp NULL, \"DoneBy\" text NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"Claims\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"ClaimNo\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"Issue\" text NOT NULL DEFAULT '', \"PartsCost\" numeric NOT NULL DEFAULT 0, \"LaborCost\" numeric NOT NULL DEFAULT 0, \"Status\" text NOT NULL DEFAULT 'Submitted', \"DecisionNote\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"DecidedAt\" timestamp NULL, \"SettledAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"DocRequests\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"Code\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"DocType\" text NOT NULL DEFAULT 'Registration', \"Status\" text NOT NULL DEFAULT 'Requested', \"Note\" text NULL, \"TrackingNo\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"ApprovedAt\" timestamp NULL, \"ShippedAt\" timestamp NULL, \"ReceivedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"Transfers\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"Code\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"FromDealer\" text NULL, \"ToDealer\" text NOT NULL DEFAULT '', \"Status\" text NOT NULL DEFAULT 'Requested', \"Note\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"ApprovedAt\" timestamp NULL, \"ReceivedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"DeliveryMinutes\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"DlvMnNo\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"DoNo\" text NULL, \"TransporterCode\" text NULL, \"DriverName\" text NULL, \"DriverPhone\" text NULL, \"TruckPlateNo\" text NULL, \"FromStorage\" text NULL, \"ToStorage\" text NULL, \"OdoKm\" integer NOT NULL DEFAULT 0, \"ExteriorCondition\" text NULL, \"InteriorCondition\" text NULL, \"HasSpareWheel\" boolean NOT NULL DEFAULT true, \"HasToolKit\" boolean NOT NULL DEFAULT true, \"KeyCount\" integer NOT NULL DEFAULT 2, \"HasGuarantyBooklet\" boolean NOT NULL DEFAULT true, \"HasUserManual\" boolean NOT NULL DEFAULT true, \"HasOriginalCertificate\" boolean NOT NULL DEFAULT true, \"DeliveredBy\" text NULL, \"ReceivedBy\" text NULL, \"Status\" text NOT NULL DEFAULT 'Draft', \"Remark\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"HandoverDate\" timestamp NULL, \"ConfirmedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"CarRetrieves\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"RetrieveNo\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"ToStorage\" text NULL, \"Reason\" text NULL, \"Status\" text NOT NULL DEFAULT 'Requested', \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"ApprovedAt\" timestamp NULL, \"ReceivedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"CarRetrieveLines\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"CarRetrieveId\" bigint NOT NULL, \"RetrieveNo\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"StorageCode\" text NULL, \"Remark\" text NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"TransportRequests\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"TransportReqNo\" text NOT NULL DEFAULT '', \"DealerCode\" text NOT NULL DEFAULT '', \"TransporterCode\" text NULL, \"TransportContractNo\" text NULL, \"TruckPlateNo\" text NULL, \"DriverName\" text NULL, \"DriverPhone\" text NULL, \"FromStorage\" text NULL, \"ToStorage\" text NULL, \"EstimatedDeparture\" timestamp NULL, \"EstimatedArrival\" timestamp NULL, \"Status\" text NOT NULL DEFAULT 'Pending', \"Remark\" text NULL, \"CreatedAt\" timestamp NOT NULL DEFAULT now(), \"ApprovedAt\" timestamp NULL, \"DispatchedAt\" timestamp NULL, \"CompletedAt\" timestamp NULL)",
            "CREATE TABLE IF NOT EXISTS public.\"TransportRequestLines\" (\"Id\" bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, \"OrgId\" uuid NOT NULL, \"TransportRequestId\" bigint NOT NULL, \"TransportReqNo\" text NOT NULL DEFAULT '', \"Vin\" text NOT NULL DEFAULT '', \"DeliveryOrderNo\" text NULL, \"StorageCode\" text NULL, \"Status\" text NOT NULL DEFAULT 'Pending', \"Remark\" text NULL)",
        };
        foreach (var s in stmts)
        {
            try { await db.Database.ExecuteSqlRawAsync(s); }
            catch (Exception ex) { Log.Warning("Postgres schema migration ({Sql}): {Msg}", s, ex.Message); }
        }
    }
}
