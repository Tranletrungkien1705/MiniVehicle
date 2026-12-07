using System.Text.Json;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using MiniVehicle.Data;
using MiniVehicle.Models;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace MiniVehicle.Services;

public sealed record ExportTableRequest(string? Title, List<string>? Columns, List<List<JsonElement>>? Rows);

public interface IExportService
{
    Task<byte[]> ExportVehiclesExcelAsync(string? status = null, string? model = null, string? dealer = null, CancellationToken ct = default);
    Task<byte[]> ExportVehiclesPdfAsync(string? status = null, string? model = null, string? dealer = null, CancellationToken ct = default);
    Task<byte[]?> ExportVehicleDossierPdfAsync(string idOrVin, CancellationToken ct = default);
    byte[] ExportTableExcel(ExportTableRequest req);
    byte[] ExportTablePdf(ExportTableRequest req);
}

public sealed class ExportService(AppDbContext db, ITenantContext tenant) : IExportService
{
    private static readonly string PdfFont = OperatingSystem.IsLinux() ? "DejaVu Sans" : "Arial";

    static ExportService()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public async Task<byte[]> ExportVehiclesExcelAsync(string? status = null, string? model = null, string? dealer = null, CancellationToken ct = default)
    {
        var orgId = tenant.OrgId;
        var vehicles = await QueryVehicles(orgId, status, model, dealer).ToListAsync(ct);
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
                ("Số máy", 16),
                ("Màu sắc", 15),
                ("Năm SX", 10),
                ("Kho bãi", 14),
                ("PDI", 12),
                ("Đại lý", 12),
                ("Chủ xe", 24),
                ("SĐT chủ xe", 15),
                ("Biển số", 14),
                ("Trạng thái", 16),
                ("Hạn bảo hành", 16)
            ],
            vehicles.Select(v => new object?[]
            {
                v.Vin, v.Model, v.SpecCode ?? "", v.EngineNo ?? "", v.Color ?? "",
                v.ModelYear?.ToString() ?? "", v.StorageCode ?? "", v.PdiStatus,
                v.DealerCode ?? "", v.OwnerName ?? "", v.OwnerPhone ?? "", v.PlateNo ?? "",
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
        var vehicles = await QueryVehicles(orgId, status, model, dealer).ToListAsync(ct);

        return Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4.Landscape());
                page.Margin(12, Unit.Millimetre);
                page.DefaultTextStyle(x => x.FontFamily(PdfFont).FontSize(8.5f).FontColor("#0F172A"));

                page.Header().Column(col =>
                {
                    col.Item().Row(row =>
                    {
                        row.RelativeItem().Column(c =>
                        {
                            c.Item().Text("DANH SÁCH HỒ SƠ XE & TÀI SẢN THEO VIN").FontSize(14).Bold().FontColor("#0F766E");
                            c.Item().Text($"{orgName} · Tổng cộng: {vehicles.Count} xe").FontSize(9).FontColor("#475569");
                        });
                        row.ConstantItem(170).AlignRight().Text($"Xuất lúc: {DateTime.Now:dd/MM/yyyy HH:mm}").FontSize(8).FontColor("#64748B");
                    });
                    col.Item().PaddingTop(4).LineHorizontal(1.5f).LineColor("#0F766E");
                });

                page.Content().PaddingTop(8).Table(table =>
                {
                    table.ColumnsDefinition(cols =>
                    {
                        cols.ConstantColumn(24);
                        cols.ConstantColumn(116);
                        cols.RelativeColumn(1.4f);
                        cols.ConstantColumn(66);
                        cols.ConstantColumn(58);
                        cols.ConstantColumn(44);
                        cols.ConstantColumn(48);
                        cols.RelativeColumn(1.1f);
                        cols.ConstantColumn(68);
                    });

                    string[] headers = ["STT", "Số khung VIN", "Model / Số máy", "Màu / Năm", "Kho bãi", "PDI", "Đại lý", "Chủ xe / Biển số", "Trạng thái"];
                    table.Header(h =>
                    {
                        foreach (var title in headers)
                            h.Cell().Background("#0F766E").PaddingVertical(5).PaddingHorizontal(4).Text(title).FontColor("#FFFFFF").Bold().FontSize(8);
                    });

                    for (var i = 0; i < vehicles.Count; i++)
                    {
                        var v = vehicles[i];
                        var bg = i % 2 == 1 ? "#F8FAFC" : "#FFFFFF";
                        void CellText(string text, bool bold = false)
                        {
                            var cell = table.Cell().Background(bg).BorderBottom(0.5f).BorderColor("#E2E8F0").PaddingVertical(4).PaddingHorizontal(4);
                            if (bold) cell.Text(text).Bold();
                            else cell.Text(text);
                        }

                        CellText((i + 1).ToString());
                        CellText(v.Vin, true);
                        CellText($"{v.Model}\n{v.EngineNo ?? "—"}");
                        CellText($"{v.Color ?? "—"}\n{v.ModelYear?.ToString() ?? "—"}");
                        CellText(v.StorageCode ?? "—");
                        CellText(v.PdiStatus);
                        CellText(v.DealerCode ?? "—");
                        CellText($"{v.OwnerName ?? "—"}\n{v.PlateNo ?? "—"}");
                        CellText(StatusLabel(v.Status));
                    }

                    if (vehicles.Count == 0)
                        table.Cell().ColumnSpan(9).Padding(12).AlignCenter().Text("Không có hồ sơ xe nào.").FontColor("#64748B");
                });

                page.Footer().AlignCenter().Text(t =>
                {
                    t.Span("MiniVehicle · Trang ").FontSize(8).FontColor("#64748B");
                    t.CurrentPageNumber().FontSize(8).FontColor("#64748B");
                    t.Span(" / ").FontSize(8).FontColor("#64748B");
                    t.TotalPages().FontSize(8).FontColor("#64748B");
                });
            });
        }).GeneratePdf();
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

        return Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(14, Unit.Millimetre);
                page.DefaultTextStyle(x => x.FontFamily(PdfFont).FontSize(9.5f).FontColor("#0F172A"));

                page.Header().Column(col =>
                {
                    col.Item().Background("#0F766E").Padding(10).Row(r =>
                    {
                        r.RelativeItem().Column(c =>
                        {
                            c.Item().Text("LÝ LỊCH HỒ SƠ XE THEO SỐ KHUNG (VIN DOSSIER)").FontSize(13).Bold().FontColor("#FFFFFF");
                            c.Item().Text(orgName).FontSize(9).FontColor("#CCFBF1");
                        });
                        r.ConstantItem(160).AlignRight().Column(c =>
                        {
                            c.Item().Text($"VIN: {v.Vin}").FontSize(9.5f).Bold().FontColor("#FFFFFF");
                            c.Item().Text($"Trạng thái: {StatusLabel(v.Status)}").FontSize(8.5f).FontColor("#CCFBF1");
                        });
                    });
                });

                page.Content().PaddingTop(12).Column(col =>
                {
                    col.Spacing(10);

                    col.Item().Border(0.75f).BorderColor("#CBD5E1").Padding(10).Table(t =>
                    {
                        t.ColumnsDefinition(c => { c.RelativeColumn(); c.RelativeColumn(); });
                        void Pair(string k1, string v1, string k2, string v2)
                        {
                            t.Cell().PaddingBottom(5).Column(c =>
                            {
                                c.Item().Text(k1).FontSize(8).FontColor("#64748B");
                                c.Item().Text(v1).Bold();
                            });
                            t.Cell().PaddingBottom(5).Column(c =>
                            {
                                c.Item().Text(k2).FontSize(8).FontColor("#64748B");
                                c.Item().Text(v2).Bold();
                            });
                        }

                        Pair("Số khung (VIN)", v.Vin, "Dòng xe / Phiên bản", $"{v.Model} ({v.SpecCode ?? "STD"})");
                        Pair("Số máy", v.EngineNo ?? "—", "Màu sắc / Năm SX", $"{v.Color ?? "—"} · {v.ModelYear?.ToString() ?? "—"}");
                        Pair("Kho bãi hiện tại", v.StorageCode ?? "—", "Kiểm tra PDI", $"{v.PdiStatus}{(string.IsNullOrWhiteSpace(v.PdiNote) ? "" : $" ({v.PdiNote})")}");
                        Pair("Đại lý phân bổ", v.DealerCode ?? "Chưa phân bổ", "Biển số đăng ký", v.PlateNo ?? "Chưa đăng ký");
                        Pair("Chủ sở hữu", v.OwnerName ?? "—", "SĐT liên hệ", v.OwnerPhone ?? "—");
                        Pair("Ngày bàn giao", v.DeliveredAt?.ToString("dd/MM/yyyy") ?? "Chưa bàn giao",
                             "Bảo hành", v.WarrantyEnd.HasValue ? $"{v.WarrantyStart:dd/MM/yyyy} → {v.WarrantyEnd:dd/MM/yyyy} ({v.WarrantyMonths} tháng)" : $"{v.WarrantyMonths} tháng (chưa kích hoạt)");
                    });

                    col.Item().Text($"Nhật ký vòng đời xe ({events.Count} sự kiện)").FontSize(10).Bold().FontColor("#0F766E");
                    col.Item().Table(table =>
                    {
                        table.ColumnsDefinition(c =>
                        {
                            c.ConstantColumn(105);
                            c.ConstantColumn(95);
                            c.RelativeColumn();
                        });

                        table.Header(h =>
                        {
                            h.Cell().Background("#0F766E").Padding(4).Text("Thời gian").FontColor("#FFFFFF").Bold().FontSize(8.5f);
                            h.Cell().Background("#0F766E").Padding(4).Text("Mốc sự kiện").FontColor("#FFFFFF").Bold().FontSize(8.5f);
                            h.Cell().Background("#0F766E").Padding(4).Text("Chi tiết").FontColor("#FFFFFF").Bold().FontSize(8.5f);
                        });

                        for (var i = 0; i < events.Count; i++)
                        {
                            var ev = events[i];
                            var bg = i % 2 == 1 ? "#F8FAFC" : "#FFFFFF";
                            table.Cell().Background(bg).BorderBottom(0.5f).BorderColor("#E2E8F0").Padding(4).Text(ev.At.ToString("dd/MM/yyyy HH:mm"));
                            table.Cell().Background(bg).BorderBottom(0.5f).BorderColor("#E2E8F0").Padding(4).Text(ev.Kind).Bold();
                            table.Cell().Background(bg).BorderBottom(0.5f).BorderColor("#E2E8F0").Padding(4).Text(ev.Note ?? "—");
                        }

                        if (events.Count == 0)
                            table.Cell().ColumnSpan(3).Padding(8).AlignCenter().Text("Chưa có sự kiện vòng đời.").FontColor("#64748B");
                    });

                    if (claims.Count > 0)
                    {
                        col.Item().Text($"Lịch sử yêu cầu bảo hành ({claims.Count})").FontSize(10).Bold().FontColor("#0F766E");
                        col.Item().Table(table =>
                        {
                            table.ColumnsDefinition(c =>
                            {
                                c.ConstantColumn(85);
                                c.ConstantColumn(60);
                                c.RelativeColumn();
                                c.ConstantColumn(80);
                                c.ConstantColumn(70);
                            });
                            table.Header(h =>
                            {
                                h.Cell().Background("#0F766E").Padding(4).Text("Số Claim").FontColor("#FFFFFF").Bold().FontSize(8.5f);
                                h.Cell().Background("#0F766E").Padding(4).Text("Đại lý").FontColor("#FFFFFF").Bold().FontSize(8.5f);
                                h.Cell().Background("#0F766E").Padding(4).Text("Vấn đề kỹ thuật").FontColor("#FFFFFF").Bold().FontSize(8.5f);
                                h.Cell().Background("#0F766E").Padding(4).Text("Chi phí (đ)").FontColor("#FFFFFF").Bold().FontSize(8.5f);
                                h.Cell().Background("#0F766E").Padding(4).Text("Trạng thái").FontColor("#FFFFFF").Bold().FontSize(8.5f);
                            });
                            foreach (var cl in claims)
                            {
                                table.Cell().BorderBottom(0.5f).BorderColor("#E2E8F0").Padding(4).Text(cl.ClaimNo).Bold();
                                table.Cell().BorderBottom(0.5f).BorderColor("#E2E8F0").Padding(4).Text(cl.DealerCode);
                                table.Cell().BorderBottom(0.5f).BorderColor("#E2E8F0").Padding(4).Text(cl.Issue);
                                table.Cell().BorderBottom(0.5f).BorderColor("#E2E8F0").Padding(4).AlignRight().Text($"{cl.PartsCost + cl.LaborCost:N0}");
                                table.Cell().BorderBottom(0.5f).BorderColor("#E2E8F0").Padding(4).Text(cl.Status);
                            }
                        });
                    }
                });

                page.Footer().AlignCenter().Text($"In lúc {DateTime.Now:dd/MM/yyyy HH:mm} · MiniVehicle").FontSize(8).FontColor("#64748B");
            });
        }).GeneratePdf();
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

        return Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(cols.Count > 5 ? PageSizes.A4.Landscape() : PageSizes.A4);
                page.Margin(12, Unit.Millimetre);
                page.DefaultTextStyle(x => x.FontFamily(PdfFont).FontSize(8.5f).FontColor("#0F172A"));

                page.Header().Column(col =>
                {
                    col.Item().Text(title).FontSize(13).Bold().FontColor("#0F766E");
                    col.Item().Text($"Xuất lúc: {DateTime.Now:dd/MM/yyyy HH:mm} · {rows.Count} dòng").FontSize(8).FontColor("#64748B");
                    col.Item().PaddingTop(4).LineHorizontal(1.5f).LineColor("#0F766E");
                });

                page.Content().PaddingTop(8).Table(table =>
                {
                    table.ColumnsDefinition(cd =>
                    {
                        for (var i = 0; i < cols.Count; i++) cd.RelativeColumn();
                    });

                    table.Header(h =>
                    {
                        foreach (var c in cols)
                            h.Cell().Background("#0F766E").PaddingVertical(5).PaddingHorizontal(4).Text(c).FontColor("#FFFFFF").Bold().FontSize(8);
                    });

                    for (var rIdx = 0; rIdx < rows.Count; rIdx++)
                    {
                        var row = rows[rIdx];
                        var bg = rIdx % 2 == 1 ? "#F8FAFC" : "#FFFFFF";
                        for (var cIdx = 0; cIdx < cols.Count; cIdx++)
                        {
                            var val = cIdx < row.Count ? JsonCellToString(row[cIdx]) : "";
                            table.Cell().Background(bg).BorderBottom(0.5f).BorderColor("#E2E8F0").PaddingVertical(4).PaddingHorizontal(4).Text(val);
                        }
                    }
                });

                page.Footer().AlignCenter().Text(t =>
                {
                    t.Span("Trang ").FontSize(8).FontColor("#64748B");
                    t.CurrentPageNumber().FontSize(8).FontColor("#64748B");
                    t.Span(" / ").FontSize(8).FontColor("#64748B");
                    t.TotalPages().FontSize(8).FontColor("#64748B");
                });
            });
        }).GeneratePdf();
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
