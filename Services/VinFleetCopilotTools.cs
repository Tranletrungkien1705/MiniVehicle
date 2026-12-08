using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using MiniVehicle.Data;
using MiniVehicle.Models;
using VinaCore.Core.Copilot;

namespace MiniVehicle.Services;

internal static partial class VinCopilotHelper
{
    public static IServiceScope CreateTenantScope(IServiceScopeFactory scopeFactory, CopilotActorContext actor)
    {
        var scope = scopeFactory.CreateScope();
        var tenant = scope.ServiceProvider.GetRequiredService<ITenantContext>();
        if (Guid.TryParse(actor.TenantId, out var tid) && tid != Guid.Empty)
        {
            tenant.OrgId = tid;
        }
        return scope;
    }

    public static string? ExtractStringArg(IReadOnlyDictionary<string, object?> args, params string[] keys)
    {
        foreach (var k in keys)
        {
            if (args.TryGetValue(k, out var val) && val is not null)
            {
                var s = val.ToString()?.Trim();
                if (!string.IsNullOrWhiteSpace(s)) return s;
            }
        }
        return null;
    }

    public static int ExtractIntArg(IReadOnlyDictionary<string, object?> args, int fallback, params string[] keys)
    {
        foreach (var k in keys)
        {
            if (args.TryGetValue(k, out var val) && val is not null && int.TryParse(val.ToString(), out var parsed))
            {
                return parsed;
            }
        }
        return fallback;
    }

    public static decimal ExtractDecimalArg(IReadOnlyDictionary<string, object?> args, decimal fallback, params string[] keys)
    {
        foreach (var k in keys)
        {
            if (args.TryGetValue(k, out var val) && val is not null &&
                decimal.TryParse(val.ToString(), NumberStyles.Any, CultureInfo.InvariantCulture, out var parsed))
            {
                return parsed;
            }
        }
        return fallback;
    }

    public static string? ExtractVin(IReadOnlyDictionary<string, object?> args)
    {
        var explicitVin = ExtractStringArg(args, "vin", "code");
        if (!string.IsNullOrWhiteSpace(explicitVin) && !explicitVin.StartsWith("VN", StringComparison.OrdinalIgnoreCase))
        {
            return explicitVin.ToUpperInvariant();
        }
        var query = ExtractStringArg(args, "query") ?? string.Empty;
        var m = VinRegex().Match(query.ToUpperInvariant());
        if (m.Success) return m.Value;
        var dashVin = DashCodeRegex().Match(query.ToUpperInvariant());
        return dashVin.Success ? dashVin.Value : explicitVin?.ToUpperInvariant();
    }

    public static string ExtractDealerCode(IReadOnlyDictionary<string, object?> args, string fallback = "VN001")
    {
        var explicitCode = ExtractStringArg(args, "dealerCode", "dealer");
        if (!string.IsNullOrWhiteSpace(explicitCode)) return explicitCode.ToUpperInvariant();
        var query = ExtractStringArg(args, "query") ?? string.Empty;
        var m = DealerRegex().Match(query.ToUpperInvariant());
        return m.Success ? m.Value : fallback;
    }

    [GeneratedRegex(@"\b[A-HJ-NPR-Z0-9]{10,17}\b")]
    private static partial Regex VinRegex();

    [GeneratedRegex(@"\bVIN[-_A-Z0-9]{3,17}\b")]
    private static partial Regex DashCodeRegex();

    [GeneratedRegex(@"\bVN\d{3}\b")]
    private static partial Regex DealerRegex();

    [GeneratedRegex(@"(?:khách\s+hàng|khach\s+hang|khách|khach|anh|chị|chi|cô|co|chú|chu|ông|ong|bà|ba|kh)\s+([A-Za-zÀ-ỹĐđ\s]{2,40}?)(?=\s+0\d|\s+\d|$|,|\.)", RegexOptions.IgnoreCase)]
    private static partial Regex CustomerRegex();

    public static string? ExtractCustomerName(IReadOnlyDictionary<string, object?> args)
    {
        var explicitName = ExtractStringArg(args, "customerName", "customer");
        if (!string.IsNullOrWhiteSpace(explicitName)) return explicitName;
        var query = ExtractStringArg(args, "query") ?? string.Empty;
        var m = CustomerRegex().Match(query);
        return m.Success ? m.Groups[1].Value.Trim() : null;
    }
}

public sealed class LookupVinLifecycleTool(IServiceScopeFactory scopeFactory) : IVinaCopilotTool
{
    public string Name => "lookup_vin_lifecycle";
    public string DisplayName => "Tra cứu Vòng đời VIN & PDI";
    public string Description => "Tra cứu trạng thái hiện tại, giai đoạn vòng đời 12 bước, kết quả PDI, đại lý phân bổ và cảnh báo triệu hồi của số khung VIN.";
    public CopilotAccessMode AccessMode => CopilotAccessMode.ReadOnly;
    public IReadOnlyList<string> AllowedRoles => ["Admin", "DieuVan", "Dispatcher", "KhoXe", "Warehouse", "Sales", "Manager", "ServiceAdvisor", "User"];
    public IReadOnlyList<VinaCopilotParameter> Parameters =>
    [
        new("vin", "string", "Số khung VIN (VD: KMHCT41DBRU000005) hoặc từ khóa dòng xe / biển số", true)
    ];
    public IReadOnlyList<string> VietnameseKeywords =>
        ["tra cuu vin", "vong doi vin", "tim vin", "trang thai vin", "kiem tra vin", "so khung", "pdi", "ho so xe", "vin"];

    public async Task<CopilotToolResult> ExecuteAsync(IReadOnlyDictionary<string, object?> arguments, CopilotActorContext actor, CancellationToken ct = default)
    {
        using var scope = VinCopilotHelper.CreateTenantScope(scopeFactory, actor);
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var org = scope.ServiceProvider.GetRequiredService<ITenantContext>().OrgId;

        var rawKey = VinCopilotHelper.ExtractVin(arguments)
            ?? VinCopilotHelper.ExtractStringArg(arguments, "query")
            ?? string.Empty;
        var keyUpper = rawKey.Trim().ToUpperInvariant();

        var vehicles = await db.Vehicles.AsNoTracking().Where(v => v.OrgId == org).ToListAsync(ct);
        var matched = vehicles
            .Where(v => string.IsNullOrWhiteSpace(keyUpper)
                || v.Vin.Contains(keyUpper, StringComparison.OrdinalIgnoreCase)
                || (v.PlateNo != null && v.PlateNo.Contains(keyUpper, StringComparison.OrdinalIgnoreCase))
                || v.Model.Contains(rawKey, StringComparison.OrdinalIgnoreCase))
            .OrderByDescending(v => string.Equals(v.Vin, keyUpper, StringComparison.OrdinalIgnoreCase))
            .ThenByDescending(v => v.Id)
            .Take(8)
            .ToList();

        if (matched.Count == 0)
        {
            return new CopilotToolResult($"Không tìm thấy xe nào khớp với '{rawKey}'. Vui lòng kiểm tra lại số khung VIN hoặc biển số.");
        }

        var vins = matched.Select(v => v.Vin).ToList();
        var openRecalls = await (from vr in db.VehicleRecalls.AsNoTracking()
                                 join rc in db.Recalls.AsNoTracking() on vr.CampaignId equals rc.Id
                                 where vr.OrgId == org && vins.Contains(vr.Vin) && vr.Status != "Done"
                                 select new { vr.Vin, rc.Code, rc.Severity })
                                .ToListAsync(ct);

        var activeReservations = await db.VehicleReservations.AsNoTracking()
            .Where(r => r.OrgId == org && vins.Contains(r.Vin) && r.Status == "Active")
            .ToListAsync(ct);

        var rows = matched.Select(v =>
        {
            var recalls = openRecalls.Where(r => r.Vin == v.Vin).Select(r => $"{r.Code} ({r.Severity})").ToList();
            var res = activeReservations.FirstOrDefault(r => r.Vin == v.Vin);
            var recallStr = recalls.Count > 0 ? string.Join(", ", recalls) : "An toàn (0)";
            var loc = !string.IsNullOrWhiteSpace(v.DealerCode) ? $"ĐL {v.DealerCode}" : (v.StorageCode ?? "—");
            if (res != null) loc += $" · Giữ {res.ReservationNo}";
            return (IReadOnlyList<string>)new[]
            {
                v.Vin,
                v.Model,
                v.LifecycleStage,
                v.Status.ToString(),
                v.PdiStatus,
                loc,
                recallStr
            };
        }).ToList();

        var first = matched[0];
        var summary = matched.Count == 1
            ? $"VIN **{first.Vin}** ({first.Model}): Trạng thái **{first.Status}**, bước vòng đời **{first.LifecycleStage}**, PDI **{first.PdiStatus}**, vị trí **{first.DealerCode ?? first.StorageCode ?? "Kho OEM"}**."
            : $"Tìm thấy **{matched.Count} xe** phù hợp với truy vấn '{rawKey}' (hiển thị đầu tiên: {first.Vin} - {first.Model}).";

        return new CopilotToolResult(
            Summary: summary,
            Table: new CopilotTableData(
                Title: "Kết quả Tra cứu Vòng đời VIN",
                Columns: ["VIN", "Dòng xe", "Vòng đời", "Trạng thái", "PDI", "Vị trí / Giữ chỗ", "Triệu hồi mở"],
                Rows: rows),
            ExportLinks:
            [
                new("Tải Lý lịch VIN (PDF)", "pdf", $"/api/v1/export/vehicles/{Uri.EscapeDataString(first.Vin)}/dossier.pdf"),
                new("Danh sách Xe (Excel)", "xlsx", "/api/v1/export/vehicles.xlsx")
            ],
            EntityCode: first.Vin);
    }
}

public sealed class ListAgingVehiclesTool(IServiceScopeFactory scopeFactory) : IVinaCopilotTool
{
    public string Name => "list_aging_vehicles";
    public string DisplayName => "Danh sách Xe Tồn kho lâu (>60 ngày)";
    public string Description => "Thống kê các xe chưa bàn giao có tuổi tồn kho lớn hơn 60 ngày tại các kho bãi OEM nhằm giải phóng vốn tồn đọng.";
    public CopilotAccessMode AccessMode => CopilotAccessMode.ReadOnly;
    public IReadOnlyList<string> AllowedRoles => ["Admin", "DieuVan", "Dispatcher", "KhoXe", "Warehouse", "Manager"];
    public IReadOnlyList<VinaCopilotParameter> Parameters =>
    [
        new("minDays", "integer", "Số ngày tồn kho tối thiểu (mặc định 60)", false),
        new("storageCode", "string", "Mã kho bãi cần lọc (tùy chọn)", false)
    ];
    public IReadOnlyList<string> VietnameseKeywords =>
        ["ton kho lau", "qua 60 ngay", "aging", "60 ngay", ">60d", "xe ton", "ton bai", "giam von"];

    public async Task<CopilotToolResult> ExecuteAsync(IReadOnlyDictionary<string, object?> arguments, CopilotActorContext actor, CancellationToken ct = default)
    {
        using var scope = VinCopilotHelper.CreateTenantScope(scopeFactory, actor);
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var org = scope.ServiceProvider.GetRequiredService<ITenantContext>().OrgId;

        var minDays = Math.Max(1, VinCopilotHelper.ExtractIntArg(arguments, 60, "minDays", "days", "count"));
        var storageCode = VinCopilotHelper.ExtractStringArg(arguments, "storageCode");

        var now = DateTime.Now;
        var unsold = await db.Vehicles.AsNoTracking()
            .Where(v => v.OrgId == org && v.Status != VehicleStatus.Delivered)
            .ToListAsync(ct);

        var aging = unsold
            .Select(v => new
            {
                v.Vin,
                v.Model,
                Storage = string.IsNullOrWhiteSpace(v.StorageCode) ? "Chưa gán kho" : v.StorageCode!,
                Status = v.Status.ToString(),
                v.PdiStatus,
                Days = Math.Max(0, (int)(now - (v.PortArrivalDate ?? v.CreatedAt)).TotalDays),
                v.WholesalePrice
            })
            .Where(x => x.Days >= minDays && (string.IsNullOrWhiteSpace(storageCode) || x.Storage.Equals(storageCode, StringComparison.OrdinalIgnoreCase)))
            .OrderByDescending(x => x.Days)
            .ToList();

        if (aging.Count == 0)
        {
            return new CopilotToolResult($"Hiện không có xe tồn kho nào quá {minDays} ngày.");
        }

        var totalCap = aging.Sum(x => x.WholesalePrice);
        var rows = aging.Take(20).Select(x => (IReadOnlyList<string>)new[]
        {
            x.Vin,
            x.Model,
            x.Storage,
            x.Status,
            x.PdiStatus,
            $"{x.Days} ngày",
            $"{x.WholesalePrice:N0} đ"
        }).ToList();

        return new CopilotToolResult(
            Summary: $"Phát hiện **{aging.Count} xe** chưa bàn giao có tuổi tồn >= **{minDays} ngày**, tổng vốn sỉ đang đọng **{totalCap:N0} đ**.",
            Table: new CopilotTableData(
                Title: $"Xe Tồn kho lâu (>= {minDays} ngày)",
                Columns: ["VIN", "Dòng xe", "Kho bãi", "Trạng thái", "PDI", "Tuổi tồn", "Giá vốn sỉ"],
                Rows: rows),
            ExportLinks:
            [
                new("Xuất Excel Xe (.xlsx)", "xlsx", "/api/v1/export/vehicles.xlsx"),
                new("In Báo cáo BI (PDF)", "pdf", "/api/v1/reports/bi.pdf")
            ]);
    }
}

public sealed class CreateVehicleReservationDraftTool(IServiceScopeFactory scopeFactory) : IVinaCopilotTool
{
    public string Name => "create_vehicle_reservation_draft";
    public string DisplayName => "Tạo phiếu Giữ chỗ / Đặt cọc VIN";
    public string Description => "Tạo phiếu giữ chỗ (Reservation) cho một số khung VIN đang InStock cho khách hàng tại đại lý (bắt buộc xác nhận trước khi ghi DB).";
    public CopilotAccessMode AccessMode => CopilotAccessMode.Mutating;
    public IReadOnlyList<string> AllowedRoles => ["Admin", "Sales", "DieuVan", "Dispatcher", "Manager"];
    public IReadOnlyList<VinaCopilotParameter> Parameters =>
    [
        new("vin", "string", "Số khung VIN cần giữ chỗ", true),
        new("customerName", "string", "Họ tên khách hàng đặt cọc", true),
        new("customerPhone", "string", "Số điện thoại khách hàng", false),
        new("dealerCode", "string", "Mã đại lý (VD: VN001)", false),
        new("depositVnd", "number", "Số tiền đặt cọc VND (mặc định 20.000.000)", false),
        new("holdDays", "integer", "Số ngày giữ chỗ (1-30, mặc định 5)", false)
    ];
    public IReadOnlyList<string> VietnameseKeywords =>
        ["giu cho", "dat coc", "giu xe", "reservation", "phieu giu cho", "coc xe"];

    public async Task<CopilotToolResult> ExecuteAsync(IReadOnlyDictionary<string, object?> arguments, CopilotActorContext actor, CancellationToken ct = default)
    {
        using var scope = VinCopilotHelper.CreateTenantScope(scopeFactory, actor);
        var ent = scope.ServiceProvider.GetRequiredService<EnterpriseFlowService>();

        var vin = VinCopilotHelper.ExtractVin(arguments);
        if (string.IsNullOrWhiteSpace(vin))
        {
            return new CopilotToolResult("Không xác định được số khung VIN hợp lệ để giữ chỗ. Vui lòng ghi rõ mã VIN (VD: KMHCT41DBRU000008).");
        }

        var dealerCode = VinCopilotHelper.ExtractDealerCode(arguments, "VN001");
        var customerName = VinCopilotHelper.ExtractCustomerName(arguments) ?? "Khách hàng ưu tiên";
        var phone = VinCopilotHelper.ExtractStringArg(arguments, "customerPhone", "phone");
        var deposit = VinCopilotHelper.ExtractDecimalArg(arguments, 20_000_000m, "depositVnd", "deposit");
        var holdDays = Math.Clamp(VinCopilotHelper.ExtractIntArg(arguments, 5, "holdDays", "days"), 1, 30);

        try
        {
            var created = (VehicleReservation)await ent.CreateReservationAsync(new CreateReservationDto(
                Vin: vin,
                DealerCode: dealerCode,
                CustomerName: customerName,
                CustomerPhone: phone,
                DepositVnd: deposit,
                HoldDays: holdDays,
                Note: $"Tạo qua VinFleetCopilot bởi {actor.FullName ?? actor.UserId}"));

            return new CopilotToolResult(
                Summary: $"Đã lập phiếu giữ chỗ **{created.ReservationNo}** cho VIN **{created.Vin}** tại đại lý **{created.DealerCode}**, khách **{created.CustomerName}** (cọc {created.DepositVnd:N0} đ, hiệu lực đến {created.ExpiresAt:dd/MM/yyyy}).",
                Table: new CopilotTableData(
                    Title: "Phiếu Giữ chỗ VIN vừa tạo",
                    Columns: ["Mã giữ chỗ", "VIN", "Đại lý", "Khách hàng", "SĐT", "Tiền cọc", "Hết hạn", "Trạng thái"],
                    Rows:
                    [[
                        created.ReservationNo,
                        created.Vin,
                        created.DealerCode,
                        created.CustomerName,
                        created.CustomerPhone ?? "—",
                        $"{created.DepositVnd:N0} đ",
                        created.ExpiresAt.ToString("dd/MM/yyyy"),
                        created.Status
                    ]]),
                EntityCode: created.ReservationNo);
        }
        catch (InvalidOperationException ex)
        {
            return new CopilotToolResult($"Không thể giữ chỗ VIN {vin}: {ex.Message}");
        }
    }
}

public sealed class CheckSafetyRecallsTool(IServiceScopeFactory scopeFactory) : IVinaCopilotTool
{
    public string Name => "check_safety_recalls";
    public string DisplayName => "Kiểm tra Triệu hồi An toàn (Stop-Sale & VR)";
    public string Description => "Tra cứu các chiến dịch triệu hồi đang mở, xe bị khóa Stop-Sale và tiến độ khắc phục theo Cục Đăng kiểm.";
    public CopilotAccessMode AccessMode => CopilotAccessMode.ReadOnly;
    public IReadOnlyList<string> AllowedRoles => ["Admin", "DieuVan", "Dispatcher", "KhoXe", "Warehouse", "Sales", "Manager", "ServiceAdvisor", "User"];
    public IReadOnlyList<VinaCopilotParameter> Parameters =>
    [
        new("query", "string", "Mã VIN, mã chiến dịch hoặc dòng xe (bỏ trống để xem tất cả chiến dịch mở)", false)
    ];
    public IReadOnlyList<string> VietnameseKeywords =>
        ["trieu hoi", "recall", "stop sale", "stop-sale", "chien dich an toan", "canh bao an toan"];

    public async Task<CopilotToolResult> ExecuteAsync(IReadOnlyDictionary<string, object?> arguments, CopilotActorContext actor, CancellationToken ct = default)
    {
        using var scope = VinCopilotHelper.CreateTenantScope(scopeFactory, actor);
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var org = scope.ServiceProvider.GetRequiredService<ITenantContext>().OrgId;

        var vinArg = VinCopilotHelper.ExtractVin(arguments);
        var rawQuery = VinCopilotHelper.ExtractStringArg(arguments, "query") ?? string.Empty;
        var normQuery = VinaVietnameseIntentRouter.Normalize(rawQuery);
        var isGeneric = string.IsNullOrWhiteSpace(vinArg) &&
            (string.IsNullOrWhiteSpace(normQuery) || normQuery.Contains("trieu hoi") || normQuery.Contains("recall") || normQuery.Contains("stop"));

        var items = await (from vr in db.VehicleRecalls.AsNoTracking()
                           join rc in db.Recalls.AsNoTracking() on vr.CampaignId equals rc.Id
                           where vr.OrgId == org
                           orderby rc.Severity == "SafetyStopSale" ? 0 : 1, vr.Status
                           select new
                           {
                               rc.Code,
                               rc.Title,
                               rc.Severity,
                               CampaignStatus = rc.Status,
                               vr.Vin,
                               vr.Status,
                               vr.AssignedDealerCode
                           }).ToListAsync(ct);

        if (!string.IsNullOrWhiteSpace(vinArg))
        {
            items = items.Where(x => x.Vin.Contains(vinArg, StringComparison.OrdinalIgnoreCase)).ToList();
        }
        else if (!isGeneric && !string.IsNullOrWhiteSpace(rawQuery))
        {
            items = items.Where(x =>
                x.Code.Contains(rawQuery, StringComparison.OrdinalIgnoreCase)
                || x.Title.Contains(rawQuery, StringComparison.OrdinalIgnoreCase)
                || x.Vin.Contains(rawQuery, StringComparison.OrdinalIgnoreCase)).ToList();
        }

        var openItems = items.Where(x => x.Status != "Done").ToList();
        var stopSaleCount = openItems.Count(x => x.Severity == "SafetyStopSale");

        if (items.Count == 0)
        {
            return new CopilotToolResult("Không có bản ghi triệu hồi nào khớp với tiêu chí tra cứu.");
        }

        var rows = (openItems.Count > 0 ? openItems : items).Take(15).Select(x => (IReadOnlyList<string>)new[]
        {
            x.Code,
            x.Severity,
            x.Vin,
            x.Status,
            x.AssignedDealerCode ?? "OEM",
            x.Title
        }).ToList();

        return new CopilotToolResult(
            Summary: $"Hiện có **{openItems.Count} xe** chưa hoàn tất triệu hồi (trong đó **{stopSaleCount} xe bị khóa SafetyStopSale** không được phép xuất DO).",
            Table: new CopilotTableData(
                Title: "Cảnh báo Chiến dịch Triệu hồi (Recall)",
                Columns: ["Mã chiến dịch", "Mức độ", "VIN", "Tiến độ", "Đại lý", "Nội dung"],
                Rows: rows),
            ExportLinks:
            [
                new("In Báo cáo BI (PDF)", "pdf", "/api/v1/reports/bi.pdf")
            ]);
    }
}
