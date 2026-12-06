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
            db.Orgs.Add(new Org { Id = org, Name = "Trung tâm Phân phối Xe Miền Bắc", ApiKey = "demo-vehicle" });

        if (!await db.Vehicles.AnyAsync())
        {
            var now = DateTime.Now;
            db.Vehicles.AddRange(
                new Vehicle { OrgId = org, Vin = "KMHCT41DBRU000001", Model = "Accent 1.5 AT Đặc Biệt", SpecCode = "ACC-SPE", StorageCode = "KHO-NB01", Color = "Trắng", ModelYear = 2026, EngineNo = "G4FM000101", PdiStatus = "Passed", PdiNote = "Đạt kiểm tra xuất xưởng", PdiAt = now.AddDays(-6), Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-7) },
                new Vehicle { OrgId = org, Vin = "KMHCT41DBRU000002", Model = "Creta 1.5 Cao cấp", SpecCode = "CRE-PRE", StorageCode = "KHO-NB01", Color = "Đen", ModelYear = 2026, EngineNo = "G4FL000202", PdiStatus = "Pending", Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-5) },
                new Vehicle { OrgId = org, Vin = "KMHCT41DBRU000003", Model = "Tucson 2.0 Xăng Đặc Biệt", SpecCode = "TUC-SPE", StorageCode = "KHO-NB02", Color = "Xanh Dương", ModelYear = 2026, EngineNo = "G4NA000303", PdiStatus = "Passed", PdiNote = "PDI hoàn tất, đủ 2 chìa", PdiAt = now.AddDays(-4), Status = VehicleStatus.Allocated, DealerCode = "VN001", CreatedAt = now.AddDays(-6) },
                new Vehicle { OrgId = org, Vin = "KMHCT41DBRU000004", Model = "Santa Fe 2.5 HTRAC", SpecCode = "SF25-CAL", StorageCode = "KHO-NB01", Color = "Bạc", ModelYear = 2026, EngineNo = "G4KN000404", PdiStatus = "Passed", PdiAt = now.AddDays(-4), Status = VehicleStatus.OnDelivery, DealerCode = "VN001", CreatedAt = now.AddDays(-8) },
                new Vehicle { OrgId = org, Vin = "KMHCT41DBRU000005", Model = "Custin 1.5T Đặc Biệt", SpecCode = "CUS-SPE", StorageCode = "DL-VN002", Color = "Xám Kim Loại", ModelYear = 2026, EngineNo = "G4FP000505", PdiStatus = "Passed", PdiAt = now.AddDays(-18), Status = VehicleStatus.Delivered, DealerCode = "VN002", OwnerName = "Nguyễn Văn Hùng", OwnerPhone = "0912345678", PlateNo = "30K-688.88", DeliveredAt = now.AddDays(-14), WarrantyStart = now.AddDays(-14), WarrantyEnd = now.AddDays(-14).AddMonths(36), CreatedAt = now.AddDays(-20) },
                new Vehicle { OrgId = org, Vin = "KMHCT41DBRU000006", Model = "Palisade 2.2D Exclusive", SpecCode = "PAL-EXC", StorageCode = "DL-VN001", Color = "Đen Ngọc Trai", ModelYear = 2026, EngineNo = "D4HB000606", PdiStatus = "Passed", PdiAt = now.AddDays(-25), Status = VehicleStatus.Delivered, DealerCode = "VN001", OwnerName = "Công ty CP Logistics An Phát", OwnerPhone = "0988112233", PlateNo = "29A-999.66", DeliveredAt = now.AddDays(-21), WarrantyStart = now.AddDays(-21), WarrantyEnd = now.AddDays(-21).AddMonths(36), CreatedAt = now.AddDays(-28) },
                new Vehicle { OrgId = org, Vin = "KMHCT41DBRU000007", Model = "Elantra 1.6 Turbo N-Line", SpecCode = "ELA-N", StorageCode = "KHO-HCM01", Color = "Đỏ", ModelYear = 2026, EngineNo = "G4FP000707", PdiStatus = "Passed", PdiAt = now.AddDays(-3), Status = VehicleStatus.Allocated, DealerCode = "VN003", CreatedAt = now.AddDays(-4) },
                new Vehicle { OrgId = org, Vin = "KMHCT41DBRU000008", Model = "Stargazer X 1.5 Cao cấp", SpecCode = "STG-PRE", StorageCode = "KHO-NB01", Color = "Trắng", ModelYear = 2026, EngineNo = "G4FL000808", PdiStatus = "Passed", PdiAt = now.AddDays(-2), Status = VehicleStatus.InStock, CreatedAt = now.AddDays(-3) }
            );
            await db.SaveChangesAsync();

            // Lệnh giao xe
            var do1 = new DeliveryOrder { OrgId = org, DoNo = "DO26030101", DealerCode = "VN001", Status = "Open", CreatedAt = now.AddDays(-2) };
            var do2 = new DeliveryOrder { OrgId = org, DoNo = "DO26021502", DealerCode = "VN002", Status = "Delivered", CreatedAt = now.AddDays(-16), DeliveredAt = now.AddDays(-14) };
            db.DeliveryOrders.AddRange(do1, do2);
            await db.SaveChangesAsync();
            db.DeliveryOrderLines.AddRange(
                new DeliveryOrderLine { OrgId = org, DeliveryOrderId = do1.Id, Vin = "KMHCT41DBRU000004" },
                new DeliveryOrderLine { OrgId = org, DeliveryOrderId = do2.Id, Vin = "KMHCT41DBRU000005" }
            );

            // Biên bản giao nhận
            db.DeliveryMinutes.AddRange(
                new DeliveryMinutes
                {
                    OrgId = org, DlvMnNo = "DMN26030101", Vin = "KMHCT41DBRU000004", DealerCode = "VN001", DoNo = "DO26030101",
                    TransporterCode = "TRACO-MB", DriverName = "Phạm Minh Tuấn", DriverPhone = "0904556677", TruckPlateNo = "29C-778.12",
                    FromStorage = "KHO-NB01", ToStorage = "DL-VN001", OdoKm = 12, ExteriorCondition = "Đạt chuẩn, không trầy xước", InteriorCondition = "Sạch sẽ, đủ tem niêm phong",
                    DeliveredBy = "Thủ kho Nguyễn Văn Bình", ReceivedBy = "KTV Lê Quang Huy", Status = "Inspected", HandoverDate = now.AddDays(-1), CreatedAt = now.AddDays(-2)
                },
                new DeliveryMinutes
                {
                    OrgId = org, DlvMnNo = "DMN26021502", Vin = "KMHCT41DBRU000005", DealerCode = "VN002", DoNo = "DO26021502",
                    TransporterCode = "NYK-AUTO", DriverName = "Trần Đức Mạnh", DriverPhone = "0915223344", TruckPlateNo = "30H-556.90",
                    FromStorage = "KHO-NB01", ToStorage = "DL-VN002", OdoKm = 9, ExteriorCondition = "OK", InteriorCondition = "OK",
                    DeliveredBy = "Thủ kho Hoàng Nam", ReceivedBy = "CVDV Đỗ Thị Lan", Status = "Confirmed", HandoverDate = now.AddDays(-14), ConfirmedAt = now.AddDays(-14), CreatedAt = now.AddDays(-15)
                }
            );

            // Yêu cầu vận chuyển xe lồng
            var tr1 = new TransportRequest
            {
                OrgId = org, TransportReqNo = "TR26030101", DealerCode = "VN001", TransporterCode = "TRACO-MB",
                TransportContractNo = "HDVC-2026-08", TruckPlateNo = "29C-778.12", DriverName = "Phạm Minh Tuấn", DriverPhone = "0904556677",
                FromStorage = "KHO-NB01", ToStorage = "DL-VN001", EstimatedDeparture = now.AddDays(-1), EstimatedArrival = now.AddDays(1),
                Status = "InTransit", Remark = "Chuyến xe lồng tuyến Ninh Bình - Hà Nội", CreatedAt = now.AddDays(-2), ApprovedAt = now.AddDays(-2), DispatchedAt = now.AddDays(-1)
            };
            var tr2 = new TransportRequest
            {
                OrgId = org, TransportReqNo = "TR26030202", DealerCode = "VN003", TransporterCode = "LOGI-NAM",
                FromStorage = "KHO-HCM01", ToStorage = "DL-VN003", EstimatedDeparture = now.AddDays(1), EstimatedArrival = now.AddDays(2),
                Status = "Pending", Remark = "Chờ phân xe lồng giao đại lý Quận 7", CreatedAt = now.AddHours(-6)
            };
            db.TransportRequests.AddRange(tr1, tr2);
            await db.SaveChangesAsync();
            db.TransportRequestLines.AddRange(
                new TransportRequestLine { OrgId = org, TransportRequestId = tr1.Id, TransportReqNo = tr1.TransportReqNo, Vin = "KMHCT41DBRU000004", DeliveryOrderNo = "DO26030101", StorageCode = "KHO-NB01", Status = "InTransit" },
                new TransportRequestLine { OrgId = org, TransportRequestId = tr2.Id, TransportReqNo = tr2.TransportReqNo, Vin = "KMHCT41DBRU000007", StorageCode = "KHO-HCM01", Status = "Pending" }
            );

            // Yêu cầu bảo hành
            db.Claims.AddRange(
                new WarrantyClaim { OrgId = org, ClaimNo = "WC26030101", Vin = "KMHCT41DBRU000005", DealerCode = "VN002", Issue = "Cảm biến áp suất lốp bánh trước trái báo lỗi chập chờn", PartsCost = 1_850_000m, LaborCost = 350_000m, Status = "Submitted", CreatedAt = now.AddDays(-1) },
                new WarrantyClaim { OrgId = org, ClaimNo = "WC26022002", Vin = "KMHCT41DBRU000006", DealerCode = "VN001", Issue = "Mô-tơ gập gương chiếu hậu bên phụ phát tiếng kêu", PartsCost = 2_400_000m, LaborCost = 450_000m, Status = "Approved", DecisionNote = "Đủ điều kiện bảo hành chính hãng", CreatedAt = now.AddDays(-5), DecidedAt = now.AddDays(-3) }
            );

            // Chiến dịch triệu hồi
            var rc = new RecallCampaign
            {
                OrgId = org, Code = "RC-2026-ECU01", Title = "Cập nhật phần mềm điều khiển hộp số & ECU 2026",
                Model = "Santa Fe 2.5 HTRAC", Reason = "Tối ưu thuật toán sang số ở dải tốc độ thấp", Remedy = "Cập nhật phần mềm ECU miễn phí tại đại lý ủy quyền (30 phút)", Status = "Open", CreatedAt = now.AddDays(-10)
            };
            db.Recalls.Add(rc);
            await db.SaveChangesAsync();
            db.VehicleRecalls.Add(new VehicleRecall { OrgId = org, CampaignId = rc.Id, Vin = "KMHCT41DBRU000004", Status = "Open" });

            // Điều chuyển, ĐNGT, Thu hồi
            db.Transfers.Add(new StockTransfer { OrgId = org, Code = "TF26030101", Vin = "KMHCT41DBRU000003", FromDealer = "VN001", ToDealer = "VN002", Status = "Requested", Note = "Điều chuyển đáp ứng khách đặt cọc tại VN002", CreatedAt = now.AddHours(-12) });
            db.DocRequests.Add(new DocRequest { OrgId = org, Code = "DR26030101", Vin = "KMHCT41DBRU000005", DealerCode = "VN002", DocType = "Registration", Status = "Approved", Note = "Hồ sơ đăng kiểm & hóa đơn gốc", CreatedAt = now.AddDays(-3), ApprovedAt = now.AddDays(-2) });

            var ret = new CarRetrieve { OrgId = org, RetrieveNo = "RET26030101", DealerCode = "VN003", ToStorage = "KHO-HCM01", Reason = "Điều chỉnh kế hoạch phân bổ tồn kho quý 1", Status = "Requested", CreatedAt = now.AddDays(-1) };
            db.CarRetrieves.Add(ret);
            await db.SaveChangesAsync();
            db.CarRetrieveLines.Add(new CarRetrieveLine { OrgId = org, CarRetrieveId = ret.Id, RetrieveNo = ret.RetrieveNo, Vin = "KMHCT41DBRU000007", StorageCode = "KHO-HCM01" });

            // Lịch sử vòng đời
            db.Events.AddRange(
                new VehicleEvent { OrgId = org, Vin = "KMHCT41DBRU000001", Kind = "Created", Note = "Nhập kho KHO-NB01", At = now.AddDays(-7) },
                new VehicleEvent { OrgId = org, Vin = "KMHCT41DBRU000001", Kind = "PDI", Note = "Passed — Đạt kiểm tra xuất xưởng", At = now.AddDays(-6) },
                new VehicleEvent { OrgId = org, Vin = "KMHCT41DBRU000004", Kind = "DeliveryOrder", Note = "DO=DO26030101 Dealer=VN001", At = now.AddDays(-2) },
                new VehicleEvent { OrgId = org, Vin = "KMHCT41DBRU000005", Kind = "Delivered", Note = "Giao xe cho Nguyễn Văn Hùng (30K-688.88)", At = now.AddDays(-14) },
                new VehicleEvent { OrgId = org, Vin = "KMHCT41DBRU000006", Kind = "WarrantyClaimApproved", Note = "WC26022002 đã duyệt", At = now.AddDays(-3) }
            );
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
