using System.Text.Json;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using MiniVehicle.Data;
using MiniVehicle.Models;

namespace MiniVehicle.Services;

public sealed record ExportTableRequest(string? Title, List<string>? Columns, List<List<JsonElement>>? Rows);

public interface IExportService
{
    Task<byte[]> ExportVehiclesExcelAsync(string? status = null, string? model = null, string? dealer = null, CancellationToken ct = default);
    Task<byte[]> ExportVehiclesPdfAsync(string? status = null, string? model = null, string? dealer = null, CancellationToken ct = default);
    Task<byte[]?> ExportVehicleDossierPdfAsync(string idOrVin, CancellationToken ct = default);
    Task<byte[]> ExportBiReportExcelAsync(CancellationToken ct = default);
    Task<byte[]> ExportBiReportPdfAsync(CancellationToken ct = default);
    byte[] ExportTableExcel(ExportTableRequest req);
    byte[] ExportTablePdf(ExportTableRequest req);
}

public sealed class ExportService(AppDbContext db, ITenantContext tenant) : IExportService
{
    public async Task<byte[]> ExportVehiclesExcelAsync(string? status = null, string? model = null, string? dealer = null, CancellationToken ct = default)
    {
        var orgId = tenant.OrgId;
        var vehicles = await QueryVehicles(orgId, status, model, dealer).AsNoTracking().ToListAsync(ct);
        var modelSummary = vehicles
            .GroupBy(v => string.IsNullOrWhiteSpace(v.Model) ? "Khác" : v.Model)
            .Select(g => new
            {
                Model = g.Key,
                Total = g.Count(),
                InStock = g.Count(x => x.Status == VehicleStatus.InStock),
                Allocated = g.Count(x => x.Status == VehicleStatus.Allocated),
                OnDelivery = g.Count(x => x.Status == VehicleStatus.OnDelivery),
                Delivered = g.Count(x => x.Status == VehicleStatus.Delivered)
            })
            .OrderByDescending(x => x.Total)
            .ToList();

        var events = await db.Events.AsNoTracking()
            .Where(e => e.OrgId == orgId)
            .OrderByDescending(e => e.At)
            .Take(500)
            .ToListAsync(ct);

        using var wb = new XLWorkbook();

        AddSheet(
            wb,
            "HoSoXe",
            [
                ("Số khung VIN", 22),
                ("Dòng xe (Model)", 26),
                ("Phiên bản", 14),
                ("Nhiên liệu", 11),
                ("Số máy", 16),
                ("Màu sắc", 15),
                ("Năm SX", 10),
                ("Kho bãi", 14),
                ("PDI", 12),
                ("Giai đoạn vòng đời", 18),
                ("ODO (km)", 12),
                ("Đại lý", 12),
                ("Chủ xe", 24),
                ("Biển số", 14),
                ("Trạng thái", 16),
                ("Hạn bảo hành", 16)
            ],
            vehicles.Select(v => new object?[]
            {
                v.Vin, v.Model, v.SpecCode ?? "", v.FuelType, v.EngineNo ?? "", v.Color ?? "",
                v.ModelYear?.ToString() ?? "", v.StorageCode ?? "", v.PdiStatus, v.LifecycleStage,
                v.CurrentOdoKm, v.DealerCode ?? "", v.OwnerName ?? "", v.PlateNo ?? "",
                StatusLabel(v.Status), v.WarrantyEnd?.ToString("dd/MM/yyyy") ?? ""
            }));

        AddSheet(
            wb,
            "TongHopModel",
            [
                ("Dòng xe (Model)", 28),
                ("Tổng VIN", 12),
                ("Trong kho", 12),
                ("Đã phân bổ", 14),
                ("Đang giao", 14),
                ("Đã bàn giao", 14)
            ],
            modelSummary.Select(m => new object?[]
            {
                m.Model, m.Total, m.InStock, m.Allocated, m.OnDelivery, m.Delivered
            }));

        AddSheet(
            wb,
            "LichSuSuKien",
            [
                ("Thời gian", 19),
                ("Số khung VIN", 22),
                ("Sự kiện", 18),
                ("Chi tiết nghiệp vụ", 44)
            ],
            events.Select(e => new object?[]
            {
                e.At.ToString("dd/MM/yyyy HH:mm"), e.Vin, e.Kind, e.Note ?? ""
            }));

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    public async Task<byte[]> ExportVehiclesPdfAsync(string? status = null, string? model = null, string? dealer = null, CancellationToken ct = default)
    {
        var orgId = tenant.OrgId;
        var orgName = await db.Orgs.AsNoTracking().Where(o => o.Id == orgId).Select(o => o.Name).FirstOrDefaultAsync(ct) ?? "Trung tâm Quản lý Xe";
        var vehicles = await QueryVehicles(orgId, status, model, dealer).AsNoTracking().ToListAsync(ct);

        using var pdf = new LowMemPdfWriter(
            "MINIVEHICLE · HỆ THỐNG QUẢN LÝ VÒNG ĐỜI XE & ĐỘI XE",
            "DANH SÁCH HỒ SƠ XE & TÀI SẢN THEO SỐ KHUNG (VIN)",
            $"{orgName} · Tổng cộng: {vehicles.Count} xe",
            [$"Xuất lúc: {DateTime.Now:dd/MM/yyyy HH:mm}", $"Bộ lọc: {status ?? "Tất cả"} / {dealer ?? "Toàn mạng lưới"}"],
            "MiniVehicle Enterprise · Báo cáo Danh sách VIN",
            landscape: true);

        pdf.AddKpiRow([
            ("TỔNG SỐ XE", vehicles.Count.ToString("N0"), "Toàn bộ VIN theo bộ lọc"),
            ("TRONG KHO", vehicles.Count(v => v.Status == VehicleStatus.InStock).ToString("N0"), "Sẵn sàng / chờ PDI"),
            ("ĐÃ PHÂN BỔ / ĐANG GIAO", vehicles.Count(v => v.Status is VehicleStatus.Allocated or VehicleStatus.OnDelivery).ToString("N0"), "Điều phối đại lý"),
            ("ĐÃ BÀN GIAO", vehicles.Count(v => v.Status == VehicleStatus.Delivered).ToString("N0"), "Đã kích hoạt bảo hành")
        ]);

        var rows = vehicles.Select((v, i) => (IReadOnlyList<string>)new[]
        {
            (i + 1).ToString(),
            v.Vin,
            $"{v.Model} ({v.SpecCode ?? "STD"})",
            $"{v.Color ?? "—"} · {v.ModelYear?.ToString() ?? "—"}",
            v.StorageCode ?? "—",
            v.PdiStatus,
            v.LifecycleStage,
            v.DealerCode ?? "—",
            $"{v.OwnerName ?? "—"} ({v.PlateNo ?? "—"})",
            StatusLabel(v.Status)
        }).ToList();

        pdf.AddTable(
            ["STT", "Số khung VIN", "Model / Phiên bản", "Màu / Năm", "Kho bãi", "PDI", "Vòng đời", "Đại lý", "Chủ xe / Biển số", "Trạng thái"],
            [0.45f, 1.55f, 1.55f, 0.9f, 0.8f, 0.65f, 0.95f, 0.65f, 1.45f, 0.9f],
            rows,
            "Không có hồ sơ xe nào.");

        return pdf.Finish();
    }

    public async Task<byte[]?> ExportVehicleDossierPdfAsync(string idOrVin, CancellationToken ct = default)
    {
        var orgId = tenant.OrgId;
        var key = idOrVin.Trim();
        Vehicle? v = null;
        if (long.TryParse(key, out var numId))
            v = await db.Vehicles.AsNoTracking().FirstOrDefaultAsync(x => x.OrgId == orgId && x.Id == numId, ct);
        var upperVin = key.ToUpperInvariant();
        v ??= await db.Vehicles.AsNoTracking().FirstOrDefaultAsync(x => x.OrgId == orgId && x.Vin == upperVin, ct);
        if (v is null) return null;

        var orgName = await db.Orgs.AsNoTracking().Where(o => o.Id == orgId).Select(o => o.Name).FirstOrDefaultAsync(ct) ?? "Trung tâm Quản lý Xe";
        var events = await db.Events.AsNoTracking()
            .Where(e => e.OrgId == orgId && e.Vin == v.Vin)
            .OrderByDescending(e => e.At)
            .ToListAsync(ct);
        var claims = await db.Claims.AsNoTracking()
            .Where(c => c.OrgId == orgId && c.Vin == v.Vin)
            .OrderByDescending(c => c.CreatedAt)
            .ToListAsync(ct);

        using var pdf = new LowMemPdfWriter(
            "MINIVEHICLE · LÝ LỊCH KỸ THUẬT & VÒNG ĐỜI XE",
            $"HỒ SƠ LÝ LỊCH XE — VIN: {v.Vin}",
            $"{orgName} · {v.Model} ({v.SpecCode ?? "STD"})",
            [$"Trạng thái: {StatusLabel(v.Status)}", $"Giai đoạn: {v.LifecycleStage}", $"Xuất lúc: {DateTime.Now:dd/MM/yyyy HH:mm}"],
            $"MiniVehicle Enterprise · Dossier {v.Vin}",
            landscape: false);

        pdf.AddSectionHeading("1. Thông tin định danh & Kỹ thuật");
        pdf.AddKeyValuePairs([
            ("Số khung (VIN)", v.Vin),
            ("Dòng xe / Phiên bản", $"{v.Model} ({v.SpecCode ?? "STD"})"),
            ("Số máy / Nhiên liệu", $"{v.EngineNo ?? "—"} · {v.FuelType}"),
            ("Màu sắc / Năm SX", $"{v.Color ?? "—"} · {v.ModelYear?.ToString() ?? "—"}"),
            ("Kho bãi hiện tại", v.StorageCode ?? "—"),
            ("Kiểm tra PDI", $"{v.PdiStatus}{(string.IsNullOrWhiteSpace(v.PdiNote) ? "" : $" ({v.PdiNote})")}"),
            ("Đại lý phân bổ", v.DealerCode ?? "Chưa phân bổ"),
            ("Biển số / ODO hiện tại", $"{v.PlateNo ?? "Chưa đăng ký"} · {v.CurrentOdoKm:N0} km"),
            ("Chủ sở hữu", v.OwnerName ?? "—"),
            ("SĐT liên hệ", v.OwnerPhone ?? "—"),
            ("Ngày bàn giao", v.DeliveredAt?.ToString("dd/MM/yyyy") ?? "Chưa bàn giao"),
            ("Bảo hành", v.WarrantyEnd.HasValue ? $"{v.WarrantyStart:dd/MM/yyyy} -> {v.WarrantyEnd:dd/MM/yyyy} ({v.WarrantyMonths} tháng)" : $"{v.WarrantyMonths} tháng (chưa kích hoạt)")
        ]);

        pdf.AddSectionHeading($"2. Nhật ký vòng đời xe ({events.Count} sự kiện)");
        pdf.AddTable(
            ["Thời gian", "Mốc sự kiện", "ODO (km)", "Chi tiết"],
            [1.1f, 1.1f, 0.7f, 2.6f],
            events.Select(e => (IReadOnlyList<string>)new[]
            {
                e.At.ToString("dd/MM/yyyy HH:mm"),
                e.Kind,
                e.OdoKm?.ToString("N0") ?? "—",
                e.Note ?? "—"
            }).ToList(),
            "Chưa có sự kiện vòng đời.");

        if (claims.Count > 0)
        {
            pdf.AddSectionHeading($"3. Lịch sử yêu cầu bảo hành ({claims.Count})");
            pdf.AddTable(
                ["Số Claim", "Đại lý", "Vấn đề kỹ thuật", "Chi phí (đ)", "Trạng thái"],
                [1.0f, 0.7f, 2.3f, 0.9f, 0.9f],
                claims.Select(cl => (IReadOnlyList<string>)new[]
                {
                    cl.ClaimNo,
                    cl.DealerCode,
                    cl.Issue,
                    $"{cl.PartsCost + cl.LaborCost:N0}",
                    cl.Status
                }).ToList());
        }

        return pdf.Finish();
    }

    public async Task<byte[]> ExportBiReportExcelAsync(CancellationToken ct = default)
    {
        var orgId = tenant.OrgId;
        var now = DateTime.Now;
        var vehicles = await db.Vehicles.AsNoTracking().Where(v => v.OrgId == orgId).ToListAsync(ct);
        var claims = await db.Claims.AsNoTracking().Where(c => c.OrgId == orgId).ToListAsync(ct);
        var recalls = await db.Recalls.AsNoTracking().Where(r => r.OrgId == orgId).ToListAsync(ct);
        var vRecalls = await db.VehicleRecalls.AsNoTracking().Where(vr => vr.OrgId == orgId).ToListAsync(ct);

        using var wb = new XLWorkbook();

        var agingRows = vehicles.Where(v => v.Status != VehicleStatus.Delivered)
            .Select(v =>
            {
                var refDate = v.PortArrivalDate ?? v.CreatedAt;
                var days = Math.Max(0, (int)(now - refDate).TotalDays);
                var bucket = days <= 15 ? "0-15 ngày" : days <= 30 ? "16-30 ngày" : days <= 60 ? "31-60 ngày" : ">60 ngày (Cảnh báo)";
                return new object?[] { v.Vin, v.Model, v.StorageCode ?? "", v.DealerCode ?? "", StatusLabel(v.Status), days, bucket, v.WholesalePrice };
            }).ToList();

        AddSheet(wb, "TonKhoVaTuoiTon",
            [("VIN", 22), ("Model", 24), ("Kho bãi", 14), ("Đại lý", 12), ("Trạng thái", 15), ("Số ngày tồn", 14), ("Nhóm tuổi tồn", 20), ("Giá vốn sỉ (VND)", 18)],
            agingRows);

        var recallRows = recalls.Select(r =>
        {
            var aff = vRecalls.Count(x => x.CampaignId == r.Id);
            var noti = vRecalls.Count(x => x.CampaignId == r.Id && x.NotifiedAt != null);
            var done = vRecalls.Count(x => x.CampaignId == r.Id && x.Status == "Done");
            var pct = aff > 0 ? Math.Round(done * 100.0 / aff, 1) : 0;
            return new object?[] { r.Code, r.Title, r.Severity, r.Status, aff, noti, done, $"{pct}%" };
        }).ToList();
        AddSheet(wb, "TienDoTrieuHoi",
            [("Mã chiến dịch", 18), ("Tiêu đề", 36), ("Mức độ", 16), ("Trạng thái", 12), ("Xe ảnh hưởng", 14), ("Đã thông báo", 14), ("Hoàn thành", 14), ("Tỷ lệ %", 12)],
            recallRows);

        var vMap = vehicles.ToDictionary(v => v.Vin, v => v.Model);
        var claimByModel = claims
            .GroupBy(c => vMap.TryGetValue(c.Vin, out var m) ? m : "Khác")
            .Select(g => new object?[]
            {
                g.Key,
                g.Count(),
                g.Count(c => c.Status is "Approved" or "Settled"),
                g.Count(c => c.Status == "Rejected"),
                g.Where(c => c.Status is "Approved" or "Settled").Sum(c => c.PartsCost + c.LaborCost)
            }).ToList();
        AddSheet(wb, "ChiPhiBaoHanh",
            [("Dòng xe (Model)", 26), ("Tổng Claim", 14), ("Đã duyệt/QT", 14), ("Từ chối", 12), ("Tổng chi phí duyệt (VND)", 24)],
            claimByModel);

        var dealers = await db.Dealers.AsNoTracking().Where(d => d.OrgId == orgId).OrderBy(d => d.DealerCode).ToListAsync(ct);
        AddSheet(wb, "CongNoDaiLyAR",
            [("Mã ĐL", 12), ("Tên đại lý", 28), ("Hạng", 10), ("Hạn mức TD (VND)", 20), ("Công nợ hiện tại (VND)", 20), ("Tỷ lệ dùng %", 14), ("Khóa giao", 14)],
            dealers.Select(d => new object?[]
            {
                d.DealerCode, d.DealerName, d.DealerTier, d.CreditLimitVnd, d.CurrentArVnd,
                d.CreditLimitVnd > 0 ? Math.Round((double)(d.CurrentArVnd * 100m / d.CreditLimitVnd), 1) : 0,
                d.IsDeliveryBlocked ? "Đang khóa" : "Mở"
            }));

        var dmgClaims = await db.TransitDamageClaims.AsNoTracking().Where(x => x.OrgId == orgId).OrderByDescending(x => x.CreatedAt).ToListAsync(ct);
        AddSheet(wb, "KhieuNaiVanTai",
            [("Mã KN", 16), ("Biên bản", 16), ("VIN", 22), ("Nhà xe", 14), ("Loại hư hỏng", 18), ("Dự toán sửa", 16), ("Nhà xe bồi thường", 18), ("Trạng thái", 14)],
            dmgClaims.Select(c => new object?[] { c.ClaimNo, c.DlvMnNo, c.Vin, c.TransporterCode ?? "", c.DamageType, c.RepairEstimateVnd, c.CarrierLiabilityVnd, c.Status }));

        var deliveredComp = vehicles.Where(v => v.Status == VehicleStatus.Delivered).Select(v => new object?[]
        {
            v.Vin, v.Model, v.PlateNo ?? "Chưa biển", v.OwnerName ?? "", v.RegistrationTaxRef ?? "",
            v.InspectionExpiry?.ToString("dd/MM/yyyy") ?? "—",
            v.InsuranceExpiry?.ToString("dd/MM/yyyy") ?? "—",
            v.WarrantyEnd?.ToString("dd/MM/yyyy") ?? "—"
        }).ToList();
        AddSheet(wb, "TuanThuPhapLy2026",
            [("VIN", 22), ("Dòng xe", 24), ("Biển định danh", 16), ("Chủ sở hữu", 24), ("eTax", 18), ("Hạn Đăng kiểm", 16), ("Hạn TNDS", 16), ("Hạn Bảo hành", 16)],
            deliveredComp);

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    public async Task<byte[]> ExportBiReportPdfAsync(CancellationToken ct = default)
    {
        var orgId = tenant.OrgId;
        var now = DateTime.Now;
        var vehicles = await db.Vehicles.AsNoTracking().Where(v => v.OrgId == orgId).ToListAsync(ct);
        var claims = await db.Claims.AsNoTracking().Where(c => c.OrgId == orgId).ToListAsync(ct);
        var recalls = await db.Recalls.AsNoTracking().Where(r => r.OrgId == orgId).ToListAsync(ct);
        var vRecalls = await db.VehicleRecalls.AsNoTracking().Where(vr => vr.OrgId == orgId).ToListAsync(ct);
        var pdiRecords = await db.PdiRecords.AsNoTracking().Where(p => p.OrgId == orgId).ToListAsync(ct);

        var unsold = vehicles.Where(v => v.Status != VehicleStatus.Delivered).ToList();
        var over60 = unsold.Count(v => (now - (v.PortArrivalDate ?? v.CreatedAt)).TotalDays > 60);
        var pdiTotal = vehicles.Count(v => v.PdiStatus is "Passed" or "Failed");
        var pdiPass = vehicles.Count(v => v.PdiStatus == "Passed");
        var pdiRate = pdiTotal > 0 ? Math.Round(pdiPass * 100.0 / pdiTotal, 1) : 100.0;
        var approvedCost = claims.Where(c => c.Status is "Approved" or "Settled").Sum(c => c.PartsCost + c.LaborCost);
        var rTotal = vRecalls.Count;
        var rDone = vRecalls.Count(x => x.Status == "Done");
        var recallPct = rTotal > 0 ? Math.Round(rDone * 100.0 / rTotal, 1) : 100.0;

        using var pdf = new LowMemPdfWriter(
            "MINIVEHICLE BI · BÁO CÁO PHÂN TÍCH QUẢN TRỊ ĐA CHIỀU",
            "BÁO CÁO HIỆU SUẤT TỒN KHO, PDI, TRIỆU HỒI & CHI PHÍ BẢO HÀNH",
            $"Tổng hợp dữ liệu vận hành theo thời gian thực · {vehicles.Count} VIN trong hệ thống",
            [$"Ngày báo cáo: {now:dd/MM/yyyy HH:mm}", "Phạm vi: Toàn mạng lưới OEM & Đại lý"],
            "MiniVehicle Enterprise · Vehicle & Warranty BI Report",
            landscape: true);

        pdf.AddKpiRow([
            ("TỒN KHO > 60 NGÀY", over60.ToString("N0"), $"Trên tổng {unsold.Count} xe chưa giao"),
            ("TỶ LỆ ĐẠT PDI (FPY)", $"{pdiRate}%", $"{pdiPass}/{pdiTotal} xe đạt chuẩn · {pdiRecords.Count} phiếu"),
            ("HOÀN TẤT TRIỆU HỒI", $"{recallPct}%", $"{rDone}/{rTotal} VIN đã khắc phục"),
            ("CHI PHÍ BẢO HÀNH DUYỆT", $"{approvedCost:N0} đ", $"{claims.Count} hồ sơ bảo hành")
        ]);

        pdf.AddSectionHeading("1. Phân tích Tuổi tồn kho cảnh báo > 60 ngày");
        var agingRows = unsold
            .Select(v => new { v, days = Math.Max(0, (int)(now - (v.PortArrivalDate ?? v.CreatedAt)).TotalDays) })
            .OrderByDescending(x => x.days)
            .Take(15)
            .Select(x => (IReadOnlyList<string>)new[]
            {
                x.v.Vin,
                x.v.Model,
                x.v.StorageCode ?? "—",
                x.v.DealerCode ?? "Kho OEM",
                StatusLabel(x.v.Status),
                $"{x.days} ngày",
                x.days > 60 ? "CẢNH BÁO >60d" : "Bình thường",
                $"{x.v.WholesalePrice:N0} đ"
            }).ToList();
        pdf.AddTable(["VIN", "Model", "Kho bãi", "Đại lý", "Trạng thái", "Tuổi tồn", "Cảnh báo", "Giá vốn sỉ"],
            [1.4f, 1.5f, 0.8f, 0.8f, 0.9f, 0.7f, 1.0f, 1.0f], agingRows);

        pdf.AddSectionHeading("2. Tiến độ Chiến dịch Triệu hồi (Recall Tracker)");
        var recallRows = recalls.Select(r =>
        {
            var aff = vRecalls.Count(x => x.CampaignId == r.Id);
            var noti = vRecalls.Count(x => x.CampaignId == r.Id && x.NotifiedAt != null);
            var done = vRecalls.Count(x => x.CampaignId == r.Id && x.Status == "Done");
            var pct = aff > 0 ? Math.Round(done * 100.0 / aff, 1) : 0;
            return (IReadOnlyList<string>)new[] { r.Code, r.Title, r.Severity, aff.ToString(), noti.ToString(), done.ToString(), $"{pct}%", r.Status };
        }).ToList();
        pdf.AddTable(["Mã CD", "Tên chiến dịch", "Mức độ", "Ảnh hưởng", "Thông báo", "Hoàn tất", "Tỷ lệ", "Trạng thái"],
            [1.0f, 2.2f, 1.0f, 0.7f, 0.7f, 0.7f, 0.6f, 0.7f], recallRows);

        var dealers = await db.Dealers.AsNoTracking().Where(d => d.OrgId == orgId).OrderBy(d => d.DealerCode).ToListAsync(ct);
        pdf.AddSectionHeading("3. Hạn mức Tín dụng Đại lý & Rủi ro Công nợ (Floorplan AR)");
        var arRows = dealers.Select(d =>
        {
            var util = d.CreditLimitVnd > 0 ? Math.Round((double)(d.CurrentArVnd * 100m / d.CreditLimitVnd), 1) : 0;
            return (IReadOnlyList<string>)new[] { d.DealerCode, d.DealerName, d.DealerTier, $"{d.CreditLimitVnd:N0} đ", $"{d.CurrentArVnd:N0} đ", $"{util}%", d.IsDeliveryBlocked ? "Khóa giao" : "Mở" };
        }).ToList();
        pdf.AddTable(["Mã ĐL", "Tên Đại lý", "Hạng", "Hạn mức", "Công nợ AR", "Tỷ lệ %", "Tình trạng"],
            [0.8f, 2.0f, 0.6f, 1.2f, 1.2f, 0.7f, 0.9f], arRows);

        return pdf.Finish();
    }

    public byte[] ExportTableExcel(ExportTableRequest req)
    {
        var cols = req.Columns is { Count: > 0 } ? req.Columns : ["Dữ liệu"];
        var rows = req.Rows ?? [];

        using var wb = new XLWorkbook();
        var colDefs = cols.Select(c => (c, Math.Clamp(c.Length + 8, 14.0, 36.0))).ToArray();
        AddSheet(
            wb,
            SanitizeSheetName(req.Title ?? "DuLieu"),
            colDefs,
            rows.Select(r => Enumerable.Range(0, cols.Count).Select(i => (object?)(i < r.Count ? JsonCellToString(r[i]) : "")).ToArray()));

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    public byte[] ExportTablePdf(ExportTableRequest req)
    {
        var title = string.IsNullOrWhiteSpace(req.Title) ? "BÁO CÁO HỒ SƠ XE" : req.Title.Trim();
        var cols = req.Columns is { Count: > 0 } ? req.Columns : ["Nội dung"];
        var rows = req.Rows ?? [];

        using var pdf = new LowMemPdfWriter(
            "MINIVEHICLE · XUẤT BÁO CÁO DỮ LIỆU",
            title.ToUpperInvariant(),
            $"Tổng số dòng xuất: {rows.Count}",
            [$"Xuất lúc: {DateTime.Now:dd/MM/yyyy HH:mm}"],
            "MiniVehicle Enterprise",
            landscape: cols.Count > 5);

        var weights = Enumerable.Repeat(1.0f, cols.Count).ToArray();
        var formatted = rows.Select(r => (IReadOnlyList<string>)Enumerable.Range(0, cols.Count).Select(i => i < r.Count ? JsonCellToString(r[i]) : "").ToList()).ToList();
        pdf.AddTable(cols, weights, formatted);
        return pdf.Finish();
    }

    private IQueryable<Vehicle> QueryVehicles(Guid orgId, string? status, string? model, string? dealer)
    {
        var query = db.Vehicles.AsNoTracking().Where(v => v.OrgId == orgId);
        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<VehicleStatus>(status, true, out var st))
            query = query.Where(v => v.Status == st);
        if (!string.IsNullOrWhiteSpace(model))
        {
            var k = model.Trim();
            query = query.Where(v => v.Model.Contains(k) || v.Vin.Contains(k) || (v.EngineNo != null && v.EngineNo.Contains(k)) || (v.PlateNo != null && v.PlateNo.Contains(k)));
        }
        if (!string.IsNullOrWhiteSpace(dealer))
            query = query.Where(v => v.DealerCode == dealer);
        return query.OrderByDescending(v => v.CreatedAt);
    }

    private static void AddSheet(XLWorkbook wb, string sheetName, (string Header, double Width)[] columns, IEnumerable<object?[]> rows)
    {
        var ws = wb.Worksheets.Add(sheetName);
        ws.SheetView.FreezeRows(1);
        ws.Row(1).Height = 24;

        for (var c = 0; c < columns.Length; c++)
        {
            ws.Column(c + 1).Width = columns[c].Width;
            var cell = ws.Cell(1, c + 1);
            cell.Value = columns[c].Header;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#0F766E");
            cell.Style.Font.FontColor = XLColor.White;
            cell.Style.Font.Bold = true;
            cell.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
            cell.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            cell.Style.Border.OutsideBorderColor = XLColor.FromHtml("#0D5E57");
        }

        var rowIndex = 2;
        foreach (var row in rows)
        {
            for (var c = 0; c < columns.Length; c++)
            {
                var cell = ws.Cell(rowIndex, c + 1);
                var val = c < row.Length ? row[c] : null;
                switch (val)
                {
                    case null:
                        cell.Value = "";
                        break;
                    case int iv:
                        cell.Value = iv;
                        break;
                    case long lv:
                        cell.Value = lv;
                        break;
                    case decimal dv:
                        cell.Value = dv;
                        cell.Style.NumberFormat.Format = "#,##0";
                        break;
                    case double dbv:
                        cell.Value = dbv;
                        break;
                    default:
                        cell.Value = val.ToString() ?? "";
                        break;
                }
                cell.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
                cell.Style.Border.OutsideBorderColor = XLColor.FromHtml("#E2E8F0");
                cell.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
            }
            rowIndex++;
        }
    }

    private static string StatusLabel(VehicleStatus s) => s switch
    {
        VehicleStatus.InStock => "Trong kho",
        VehicleStatus.Allocated => "Đã phân bổ",
        VehicleStatus.OnDelivery => "Đang giao",
        VehicleStatus.Delivered => "Đã bàn giao",
        _ => s.ToString()
    };

    private static string JsonCellToString(JsonElement el) => el.ValueKind switch
    {
        JsonValueKind.String => el.GetString() ?? "",
        JsonValueKind.Null or JsonValueKind.Undefined => "",
        _ => el.ToString()
    };

    private static string SanitizeSheetName(string name)
    {
        var invalid = new[] { '\\', '/', '?', '*', '[', ']', ':' };
        var cleaned = new string(name.Where(ch => !invalid.Contains(ch)).ToArray()).Trim();
        if (string.IsNullOrEmpty(cleaned)) cleaned = "DuLieu";
        return cleaned.Length > 31 ? cleaned[..31] : cleaned;
    }
}
