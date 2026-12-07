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

        var now = DateTime.Now;

        // 1. Seed idempotent 20 xe Hyundai theo số khung VIN (kiểm tra theo VIN, hoạt động tốt trên DB đã có dữ liệu)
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
            new() { OrgId = org, Vin = "KMHCT41DBRU000020", Model = "Santa Fe Hybrid 1.6T", SpecCode = "SF-HEV", StorageCode = "KHO-NB01", Color = "Đen Ngọc", ModelYear = 2026, EngineNo = "G4FT002020", PdiStatus = "Passed", PdiNote = "Đủ bộ sạc và phụ kiện theo xe", PdiAt = now.AddHours(-12), Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-1) }
        };

        var existingVins = (await db.Vehicles.Where(v => v.OrgId == org).Select(v => v.Vin).ToListAsync())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var vehAdded = false;
        foreach (var v in seedVehicles)
        {
            if (!existingVins.Contains(v.Vin))
            {
                db.Vehicles.Add(v);
                existingVins.Add(v.Vin);
                vehAdded = true;
            }
        }
        if (vehAdded) await db.SaveChangesAsync();

        // 2. Lệnh giao xe (idempotent theo DoNo)
        var existingDos = (await db.DeliveryOrders.Where(x => x.OrgId == org).Select(x => x.DoNo).ToListAsync())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var doSeeds = new (string DoNo, string DealerCode, string Status, DateTime Created, DateTime? Delivered, string[] Vins)[]
        {
            ("DO26030101", "VN001", "Open", now.AddDays(-2), null, ["KMHCT41DBRU000004"]),
            ("DO26021502", "VN002", "Delivered", now.AddDays(-16), now.AddDays(-14), ["KMHCT41DBRU000005"]),
            ("DO26030503", "VN005", "Open", now.AddDays(-1), null, ["KMHCT41DBRU000015"]),
            ("DO26022004", "VN004", "Delivered", now.AddDays(-11), now.AddDays(-9), ["KMHCT41DBRU000011"])
        };
        foreach (var ds in doSeeds)
        {
            if (!existingDos.Contains(ds.DoNo))
            {
                var d = new DeliveryOrder { OrgId = org, DoNo = ds.DoNo, DealerCode = ds.DealerCode, Status = ds.Status, CreatedAt = ds.Created, DeliveredAt = ds.Delivered };
                db.DeliveryOrders.Add(d);
                await db.SaveChangesAsync();
                foreach (var vin in ds.Vins)
                    db.DeliveryOrderLines.Add(new DeliveryOrderLine { OrgId = org, DeliveryOrderId = d.Id, Vin = vin });
                await db.SaveChangesAsync();
            }
        }

        // 3. Biên bản giao nhận (idempotent theo DlvMnNo)
        var existingDmns = (await db.DeliveryMinutes.Where(x => x.OrgId == org).Select(x => x.DlvMnNo).ToListAsync())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var dmnSeeds = new List<DeliveryMinutes>
        {
            new() { OrgId = org, DlvMnNo = "DMN26030101", Vin = "KMHCT41DBRU000004", DealerCode = "VN001", DoNo = "DO26030101", TransporterCode = "TRACO-MB", DriverName = "Phạm Minh Tuấn", DriverPhone = "0904556677", TruckPlateNo = "29C-778.12", FromStorage = "KHO-NB01", ToStorage = "DL-VN001", OdoKm = 12, ExteriorCondition = "Đạt chuẩn, không trầy xước", InteriorCondition = "Sạch sẽ, đủ tem niêm phong", DeliveredBy = "Thủ kho Nguyễn Văn Bình", ReceivedBy = "KTV Lê Quang Huy", Status = "Inspected", HandoverDate = now.AddDays(-1), CreatedAt = now.AddDays(-2) },
            new() { OrgId = org, DlvMnNo = "DMN26021502", Vin = "KMHCT41DBRU000005", DealerCode = "VN002", DoNo = "DO26021502", TransporterCode = "NYK-AUTO", DriverName = "Trần Đức Mạnh", DriverPhone = "0915223344", TruckPlateNo = "30H-556.90", FromStorage = "KHO-NB01", ToStorage = "DL-VN002", OdoKm = 9, ExteriorCondition = "OK", InteriorCondition = "OK", DeliveredBy = "Thủ kho Hoàng Nam", ReceivedBy = "CVDV Đỗ Thị Lan", Status = "Confirmed", HandoverDate = now.AddDays(-14), ConfirmedAt = now.AddDays(-14), CreatedAt = now.AddDays(-15) },
            new() { OrgId = org, DlvMnNo = "DMN26030503", Vin = "KMHCT41DBRU000015", DealerCode = "VN005", DoNo = "DO26030503", TransporterCode = "LOGI-NAM", DriverName = "Nguyễn Hoàng Sơn", DriverPhone = "0908112299", TruckPlateNo = "51D-442.18", FromStorage = "KHO-HCM01", ToStorage = "DL-VN005", OdoKm = 14, ExteriorCondition = "Đạt chuẩn xuất xưởng", InteriorCondition = "Đầy đủ phụ kiện, 2 chìa", DeliveredBy = "Thủ kho Trần Tùng", ReceivedBy = "KTV Võ Văn Kiệt", Status = "Draft", CreatedAt = now.AddDays(-1) }
        };
        foreach (var dm in dmnSeeds)
            if (!existingDmns.Contains(dm.DlvMnNo)) db.DeliveryMinutes.Add(dm);

        // 4. Yêu cầu vận chuyển xe lồng (idempotent theo TransportReqNo)
        var existingTrs = (await db.TransportRequests.Where(x => x.OrgId == org).Select(x => x.TransportReqNo).ToListAsync())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        if (!existingTrs.Contains("TR26030101"))
        {
            var tr1 = new TransportRequest { OrgId = org, TransportReqNo = "TR26030101", DealerCode = "VN001", TransporterCode = "TRACO-MB", TransportContractNo = "HDVC-2026-08", TruckPlateNo = "29C-778.12", DriverName = "Phạm Minh Tuấn", DriverPhone = "0904556677", FromStorage = "KHO-NB01", ToStorage = "DL-VN001", EstimatedDeparture = now.AddDays(-1), EstimatedArrival = now.AddDays(1), Status = "InTransit", Remark = "Chuyến xe lồng tuyến Ninh Bình - Hà Nội", CreatedAt = now.AddDays(-2), ApprovedAt = now.AddDays(-2), DispatchedAt = now.AddDays(-1) };
            db.TransportRequests.Add(tr1); await db.SaveChangesAsync();
            db.TransportRequestLines.Add(new TransportRequestLine { OrgId = org, TransportRequestId = tr1.Id, TransportReqNo = tr1.TransportReqNo, Vin = "KMHCT41DBRU000004", DeliveryOrderNo = "DO26030101", StorageCode = "KHO-NB01", Status = "InTransit" });
        }
        if (!existingTrs.Contains("TR26030202"))
        {
            var tr2 = new TransportRequest { OrgId = org, TransportReqNo = "TR26030202", DealerCode = "VN003", TransporterCode = "LOGI-NAM", FromStorage = "KHO-HCM01", ToStorage = "DL-VN003", EstimatedDeparture = now.AddDays(1), EstimatedArrival = now.AddDays(2), Status = "Pending", Remark = "Chờ phân xe lồng giao đại lý Quận 7", CreatedAt = now.AddHours(-6) };
            db.TransportRequests.Add(tr2); await db.SaveChangesAsync();
            db.TransportRequestLines.Add(new TransportRequestLine { OrgId = org, TransportRequestId = tr2.Id, TransportReqNo = tr2.TransportReqNo, Vin = "KMHCT41DBRU000007", StorageCode = "KHO-HCM01", Status = "Pending" });
        }
        if (!existingTrs.Contains("TR26030503"))
        {
            var tr3 = new TransportRequest { OrgId = org, TransportReqNo = "TR26030503", DealerCode = "VN005", TransporterCode = "LOGI-NAM", TransportContractNo = "HDVC-2026-15", TruckPlateNo = "51D-442.18", DriverName = "Nguyễn Hoàng Sơn", DriverPhone = "0908112299", FromStorage = "KHO-HCM01", ToStorage = "DL-VN005", EstimatedDeparture = now.AddDays(-1), EstimatedArrival = now.AddHours(6), Status = "InTransit", Remark = "Tuyến TP.HCM - Bình Dương", CreatedAt = now.AddDays(-1), ApprovedAt = now.AddDays(-1), DispatchedAt = now.AddHours(-12) };
            db.TransportRequests.Add(tr3); await db.SaveChangesAsync();
            db.TransportRequestLines.Add(new TransportRequestLine { OrgId = org, TransportRequestId = tr3.Id, TransportReqNo = tr3.TransportReqNo, Vin = "KMHCT41DBRU000015", DeliveryOrderNo = "DO26030503", StorageCode = "KHO-HCM01", Status = "InTransit" });
        }

        // 5. Yêu cầu bảo hành (idempotent theo ClaimNo)
        var existingClaims = (await db.Claims.Where(x => x.OrgId == org).Select(x => x.ClaimNo).ToListAsync())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var claimSeeds = new List<WarrantyClaim>
        {
            new() { OrgId = org, ClaimNo = "WC26030101", Vin = "KMHCT41DBRU000005", DealerCode = "VN002", Issue = "Cảm biến áp suất lốp bánh trước trái báo lỗi chập chờn", PartsCost = 1_850_000m, LaborCost = 350_000m, Status = "Submitted", CreatedAt = now.AddDays(-1) },
            new() { OrgId = org, ClaimNo = "WC26022002", Vin = "KMHCT41DBRU000006", DealerCode = "VN001", Issue = "Mô-tơ gập gương chiếu hậu bên phụ phát tiếng kêu", PartsCost = 2_400_000m, LaborCost = 450_000m, Status = "Approved", DecisionNote = "Đủ điều kiện bảo hành chính hãng", CreatedAt = now.AddDays(-5), DecidedAt = now.AddDays(-3) },
            new() { OrgId = org, ClaimNo = "WC26022803", Vin = "KMHCT41DBRU000011", DealerCode = "VN004", Issue = "Màn hình giải trí AVN 10.25 inch bị treo khi kết nối CarPlay", PartsCost = 0m, LaborCost = 650_000m, Status = "Settled", DecisionNote = "Cập nhật firmware AVN & quyết toán", CreatedAt = now.AddDays(-7), DecidedAt = now.AddDays(-6), SettledAt = now.AddDays(-4) },
            new() { OrgId = org, ClaimNo = "WC26030404", Vin = "KMHCT41DBRU000016", DealerCode = "VN001", Issue = "Cần gạt nước mưa tự động phản hồi chậm", PartsCost = 920_000m, LaborCost = 250_000m, Status = "Submitted", CreatedAt = now.AddHours(-18) }
        };
        foreach (var c in claimSeeds)
            if (!existingClaims.Contains(c.ClaimNo)) db.Claims.Add(c);

        // 6. Chiến dịch triệu hồi (idempotent 5 chiến dịch theo Code)
        var existingRecalls = (await db.Recalls.Where(x => x.OrgId == org).Select(x => x.Code).ToListAsync())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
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
            if (!existingRecalls.Contains(camp.Code))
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
        var existingTransfers = (await db.Transfers.Where(x => x.OrgId == org).Select(x => x.Code).ToListAsync()).ToHashSet(StringComparer.OrdinalIgnoreCase);
        if (!existingTransfers.Contains("TF26030101"))
            db.Transfers.Add(new StockTransfer { OrgId = org, Code = "TF26030101", Vin = "KMHCT41DBRU000003", FromDealer = "VN001", ToDealer = "VN002", Status = "Requested", Note = "Điều chuyển đáp ứng khách đặt cọc tại VN002", CreatedAt = now.AddHours(-12) });
        if (!existingTransfers.Contains("TF26030202"))
            db.Transfers.Add(new StockTransfer { OrgId = org, Code = "TF26030202", Vin = "KMHCT41DBRU000010", FromDealer = "VN003", ToDealer = "VN005", Status = "Approved", Note = "Điều phối xe trưng bày showroom Bình Dương", CreatedAt = now.AddDays(-2), ApprovedAt = now.AddDays(-1) });

        var existingDocs = (await db.DocRequests.Where(x => x.OrgId == org).Select(x => x.Code).ToListAsync()).ToHashSet(StringComparer.OrdinalIgnoreCase);
        if (!existingDocs.Contains("DR26030101"))
            db.DocRequests.Add(new DocRequest { OrgId = org, Code = "DR26030101", Vin = "KMHCT41DBRU000005", DealerCode = "VN002", DocType = "Registration", Status = "Approved", Note = "Hồ sơ đăng kiểm & hóa đơn gốc", CreatedAt = now.AddDays(-3), ApprovedAt = now.AddDays(-2) });
        if (!existingDocs.Contains("DR26030202"))
            db.DocRequests.Add(new DocRequest { OrgId = org, Code = "DR26030202", Vin = "KMHCT41DBRU000011", DealerCode = "VN004", DocType = "COC", Status = "Shipped", TrackingNo = "EMS-992817", Note = "Phiếu kiểm tra chất lượng xuất xưởng", CreatedAt = now.AddDays(-5), ApprovedAt = now.AddDays(-4), ShippedAt = now.AddDays(-3) });

        var existingRets = (await db.CarRetrieves.Where(x => x.OrgId == org).Select(x => x.RetrieveNo).ToListAsync()).ToHashSet(StringComparer.OrdinalIgnoreCase);
        if (!existingRets.Contains("RET26030101"))
        {
            var ret = new CarRetrieve { OrgId = org, RetrieveNo = "RET26030101", DealerCode = "VN003", ToStorage = "KHO-HCM01", Reason = "Điều chỉnh kế hoạch phân bổ tồn kho quý 1", Status = "Requested", CreatedAt = now.AddDays(-1) };
            db.CarRetrieves.Add(ret);
            await db.SaveChangesAsync();
            db.CarRetrieveLines.Add(new CarRetrieveLine { OrgId = org, CarRetrieveId = ret.Id, RetrieveNo = ret.RetrieveNo, Vin = "KMHCT41DBRU000007", StorageCode = "KHO-HCM01" });
        }

        // 8. Lịch sử vòng đời & chuyển quyền sở hữu (idempotent theo cặp Vin + Kind)
        var existingEvents = (await db.Events.Where(x => x.OrgId == org).Select(x => new { x.Vin, x.Kind }).ToListAsync())
            .Select(e => $"{e.Vin}|{e.Kind}")
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var eventSeeds = new List<VehicleEvent>
        {
            new() { OrgId = org, Vin = "KMHCT41DBRU000001", Kind = "Created", Note = "Nhập kho KHO-NB01", At = now.AddDays(-7) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000001", Kind = "PDI", Note = "Passed — Đạt kiểm tra xuất xưởng", At = now.AddDays(-6) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000004", Kind = "DeliveryOrder", Note = "DO=DO26030101 Dealer=VN001", At = now.AddDays(-2) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000005", Kind = "Delivered", Note = "Giao xe cho Nguyễn Văn Hùng (30K-688.88)", At = now.AddDays(-14) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000006", Kind = "WarrantyClaimApproved", Note = "WC26022002 đã duyệt", At = now.AddDays(-3) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000011", Kind = "Delivered", Note = "Giao xe cho Trần Thị Minh Châu (51K-772.19)", At = now.AddDays(-9) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000013", Kind = "Delivered", Note = "Giao xe cho chủ đầu tiên Nguyễn Minh Tuấn", At = now.AddDays(-26) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000013", Kind = "Transferred", Note = "Sang tên chủ mới Phạm Quốc Bảo (30L-115.42)", At = now.AddDays(-10) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000016", Kind = "Delivered", Note = "Giao xe cho Công ty TNHH Hoàng Gia", At = now.AddDays(-35) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000016", Kind = "Transferred", Note = "Chuyển nhượng sang Lê Hoàng Nam (30K-889.01)", At = now.AddDays(-15) },
            new() { OrgId = org, Vin = "KMHCT41DBRU000014", Kind = "PDI", Note = "Failed — Xước nhẹ cản sau, đang xử lý sơn lại", At = now.AddDays(-1) }
        };
        foreach (var ev in eventSeeds)
        {
            if (!existingEvents.Contains($"{ev.Vin}|{ev.Kind}"))
            {
                db.Events.Add(ev);
                existingEvents.Add($"{ev.Vin}|{ev.Kind}");
            }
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
