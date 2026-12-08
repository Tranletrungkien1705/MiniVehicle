using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MiniVehicle.Data;
using MiniVehicle.Models;
using MiniVehicle.Services;

namespace MiniVehicle.Endpoints;

public static class EnterpriseEndpoints
{
    public static void MapEnterpriseEndpoints(this WebApplication app)
    {
        // ===== 1. VIN LIFECYCLE STATE MACHINE & PDI CHECKLIST =====
        app.MapPost("/api/v1/vehicles/{vin}/lifecycle", async (string vin, LifecycleTransitionDto dto, EnterpriseFlowService svc) =>
        {
            if (string.IsNullOrWhiteSpace(dto.TargetStage))
                return Results.BadRequest(new { error = "Cần TargetStage." });
            try
            {
                var r = await svc.TransitionLifecycleAsync(vin, dto);
                return r is null ? Results.NotFound(new { vin, error = "Không tìm thấy xe." }) : Results.Ok(r);
            }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapGet("/api/v1/pdi/records", async (string? vin, string? result, EnterpriseFlowService svc) =>
            Results.Ok(await svc.ListPdiRecordsAsync(vin, result))).RequireAuthorization();

        app.MapPost("/api/v1/vehicles/{vin}/pdi-checklist", async (string vin, PdiChecklistSubmitDto dto, EnterpriseFlowService svc) =>
        {
            try
            {
                var r = await svc.SubmitPdiChecklistAsync(vin, dto);
                return r is null ? Results.NotFound(new { vin, error = "Không tìm thấy xe." }) : Results.Ok(r);
            }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapPost("/api/v1/pdi/records/{id:long}/complete-rework", async (long id, CompleteReworkDto dto, EnterpriseFlowService svc) =>
        {
            var r = await svc.CompletePdiReworkAsync(id, dto);
            return r is null ? Results.NotFound(new { id, error = "Không tìm thấy phiếu PDI." }) : Results.Ok(r);
        }).RequireAuthorization();

        // ===== 2. RECALL EXECUTION TRACKER =====
        app.MapPost("/api/v1/recalls", async (CreateRecallExtendedDto dto, AppDbContext db, ITenantContext tenant) =>
        {
            if (string.IsNullOrWhiteSpace(dto.Code) || string.IsNullOrWhiteSpace(dto.Title))
                return Results.BadRequest(new { error = "Cần Code và Title." });
            var code = dto.Code.Trim().ToUpperInvariant();
            if (await db.Recalls.AnyAsync(r => r.OrgId == tenant.OrgId && r.Code == code))
                return Results.Conflict(new { error = $"Mã triệu hồi {code} đã tồn tại." });

            var c = new RecallCampaign
            {
                OrgId = tenant.OrgId,
                Code = code,
                Title = dto.Title.Trim(),
                Model = dto.Model?.Trim(),
                Reason = dto.Reason?.Trim(),
                Remedy = dto.Remedy?.Trim(),
                Severity = string.IsNullOrWhiteSpace(dto.Severity) ? "ServiceAction" : dto.Severity.Trim(),
                VrNoticeNo = dto.VrNoticeNo?.Trim(),
                DueDate = dto.DueDate,
                StandardLaborHours = dto.StandardLaborHours ?? 1.0m,
                Status = "Open"
            };
            db.Recalls.Add(c);
            await db.SaveChangesAsync();

            var affected = new List<Vehicle>();
            if (!string.IsNullOrWhiteSpace(dto.Model))
                affected.AddRange(await db.Vehicles.Where(v => v.OrgId == tenant.OrgId && v.Model == dto.Model.Trim()).ToListAsync());
            if (dto.Vins is { Count: > 0 })
            {
                var vins = dto.Vins.Select(s => s.Trim().ToUpperInvariant()).ToList();
                affected.AddRange(await db.Vehicles.Where(v => v.OrgId == tenant.OrgId && vins.Contains(v.Vin)).ToListAsync());
            }
            var uniq = affected.GroupBy(v => v.Vin).Select(g => g.First()).ToList();
            foreach (var v in uniq)
            {
                db.VehicleRecalls.Add(new VehicleRecall
                {
                    OrgId = tenant.OrgId,
                    CampaignId = c.Id,
                    Vin = v.Vin,
                    AssignedDealerCode = v.DealerCode,
                    Status = "Open"
                });
                db.Events.Add(new VehicleEvent { OrgId = tenant.OrgId, Vin = v.Vin, Kind = "Recall", Note = $"Campaign={code} ({c.Severity})", SourceDocNo = code });
            }
            await db.SaveChangesAsync();
            return Results.Ok(new { c.Code, c.Title, c.Severity, c.VrNoticeNo, affected = uniq.Count });
        }).RequireAuthorization();

        app.MapPost("/api/v1/recalls/{code}/notify", async (string code, RecallNotifyDto? dto, EnterpriseFlowService svc) =>
        {
            var r = await svc.NotifyRecallVinsAsync(code, dto);
            return r is null ? Results.NotFound(new { code, error = "Không tìm thấy chiến dịch." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapPost("/api/v1/recalls/{code}/done", async (string code, RecallDoneExtendedDto dto, EnterpriseFlowService svc) =>
        {
            var r = await svc.MarkRecallDoneExtendedAsync(code, dto);
            return r is null ? Results.NotFound(new { code, dto.Vin, error = "Không thấy chiến dịch hoặc VIN." }) : Results.Ok(r);
        }).RequireAuthorization();

        // ===== 3. WARRANTY CLAIM ADJUDICATION (Draft -> Submitted -> Inspected -> Approved/Rejected -> Settled) =====
        app.MapPost("/api/v1/claims", async (CreateExtendedClaimDto dto, EnterpriseFlowService svc) =>
        {
            if (string.IsNullOrWhiteSpace(dto.Vin) || string.IsNullOrWhiteSpace(dto.Issue))
                return Results.BadRequest(new { error = "Cần Vin và Issue." });
            try { return Results.Ok(await svc.CreateExtendedClaimAsync(dto)); }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapPost("/api/v1/claims/{claimNo}/submit", async (string claimNo, EnterpriseFlowService svc) =>
        {
            var r = await svc.SubmitDraftClaimAsync(claimNo);
            return r is null ? Results.NotFound(new { claimNo, error = "Không thấy claim nháp (Draft)." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapPost("/api/v1/claims/{claimNo}/inspect", async (string claimNo, ClaimInspectDto dto, EnterpriseFlowService svc) =>
        {
            var r = await svc.InspectClaimAsync(claimNo, dto);
            return r is null ? Results.NotFound(new { claimNo, error = "Claim phải ở trạng thái Submitted." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapPost("/api/v1/claims/{claimNo}/rma-receive", async (string claimNo, ClaimDecisionDto? dto, EnterpriseFlowService svc) =>
        {
            var r = await svc.ReceiveClaimRmaAsync(claimNo, dto?.Note);
            return r is null ? Results.NotFound(new { claimNo, error = "Không tìm thấy claim yêu cầu RMA." }) : Results.Ok(r);
        }).RequireAuthorization();

        // ===== 4. FLEET TELEMETRY, MAINTENANCE & REGISTRATION/INSPECTION VN 2026 =====
        app.MapGet("/api/v1/fleet/telemetry", async (string? vin, string? logType, string? alertStatus, EnterpriseFlowService svc) =>
            Results.Ok(await svc.ListFleetTelemetryAsync(vin, logType, alertStatus))).RequireAuthorization();

        app.MapPost("/api/v1/fleet/telemetry", async (FleetTelemetryDto dto, EnterpriseFlowService svc) =>
        {
            if (string.IsNullOrWhiteSpace(dto.Vin)) return Results.BadRequest(new { error = "Cần Vin." });
            try { return Results.Ok(await svc.LogFleetTelemetryAsync(dto)); }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapPost("/api/v1/vehicles/{vin}/registration-inspection", async (string vin, RegInspectionDto dto, EnterpriseFlowService svc) =>
        {
            var r = await svc.UpdateRegistrationInspectionAsync(vin, dto);
            return r is null ? Results.NotFound(new { vin, error = "Không tìm thấy xe." }) : Results.Ok(r);
        }).RequireAuthorization();

        // ===== 5. VEHICLE & WARRANTY BI REPORTS =====
        app.MapGet("/api/v1/reports/overview", async (EnterpriseFlowService svc) =>
            Results.Ok(await svc.GetBiReportsOverviewAsync())).RequireAuthorization();

        app.MapGet("/api/v1/reports/bi.xlsx", async (IExportService exp, CancellationToken ct) =>
            Results.File(await exp.ExportBiReportExcelAsync(ct), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"bao-cao-bi-minivehicle-{DateTime.Now:yyyyMMdd}.xlsx")).RequireAuthorization();

        app.MapGet("/api/v1/reports/bi.pdf", async (IExportService exp, CancellationToken ct) =>
            Results.File(await exp.ExportBiReportPdfAsync(ct), "application/pdf", $"bao-cao-bi-minivehicle-{DateTime.Now:yyyyMMdd}.pdf")).RequireAuthorization();

        // ===== 6. MASTER DATA CRUD + PAGINATION (15/25/50) + EXPORT =====
        MapMasterCrud<VehicleModelMaster>(
            app, "/api/v1/masters/models", "Danh mục Dòng xe & Phiên bản",
            (q, kw) => q.Where(x => x.ModelCode.ToLower().Contains(kw) || x.ModelName.ToLower().Contains(kw) || x.SpecCode.ToLower().Contains(kw) || x.SpecName.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.ModelCode).ThenBy(x => x.SpecCode),
            (db, org, body) => db.VehicleModels.AnyAsync(x => x.OrgId == org && x.SpecCode == body.SpecCode),
            (existing, body) =>
            {
                existing.ModelCode = body.ModelCode; existing.ModelName = body.ModelName;
                existing.SpecCode = body.SpecCode; existing.SpecName = body.SpecName;
                existing.Segment = body.Segment; existing.FuelType = body.FuelType;
                existing.EngineCc = body.EngineCc; existing.BatteryKwh = body.BatteryKwh;
                existing.WarrantyMonths = body.WarrantyMonths; existing.WarrantyKm = body.WarrantyKm;
                existing.EvBatteryWarrantyMonths = body.EvBatteryWarrantyMonths;
                existing.InspectionCycleMonths = body.InspectionCycleMonths;
                existing.WholesalePrice = body.WholesalePrice; existing.MsrpPrice = body.MsrpPrice;
                existing.Active = body.Active;
            },
            ["Mã dòng", "Tên dòng", "Mã PB", "Phiên bản", "Phân khúc", "Nhiên liệu", "Giá sỉ", "Giá niêm yết", "Trạng thái"],
            x => [x.ModelCode, x.ModelName, x.SpecCode, x.SpecName, x.Segment, x.FuelType, $"{x.WholesalePrice:N0}", $"{x.MsrpPrice:N0}", x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<ColorMaster>(
            app, "/api/v1/masters/colors", "Danh mục Màu Sơn & Nội thất",
            (q, kw) => q.Where(x => x.ColorCode.ToLower().Contains(kw) || x.ColorNameVi.ToLower().Contains(kw) || x.PaintType.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.ColorCode),
            (db, org, body) => db.ColorMasters.AnyAsync(x => x.OrgId == org && x.ColorCode == body.ColorCode),
            (existing, body) =>
            {
                existing.ColorCode = body.ColorCode; existing.ColorNameVi = body.ColorNameVi;
                existing.ColorHex = body.ColorHex; existing.PaintType = body.PaintType;
                existing.InteriorTrimCode = body.InteriorTrimCode; existing.SurchargeVnd = body.SurchargeVnd;
                existing.Active = body.Active;
            },
            ["Mã màu", "Tên màu", "Hex", "Loại sơn", "Nội thất", "Phụ thu (VND)", "Trạng thái"],
            x => [x.ColorCode, x.ColorNameVi, x.ColorHex, x.PaintType, x.InteriorTrimCode, $"{x.SurchargeVnd:N0}", x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<StorageYard>(
            app, "/api/v1/masters/storages", "Danh mục Kho bãi & Bãi xe",
            (q, kw) => q.Where(x => x.StorageCode.ToLower().Contains(kw) || x.StorageName.ToLower().Contains(kw) || x.Region.ToLower().Contains(kw) || x.ProvinceCode.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.StorageCode),
            (db, org, body) => db.StorageYards.AnyAsync(x => x.OrgId == org && x.StorageCode == body.StorageCode),
            (existing, body) =>
            {
                existing.StorageCode = body.StorageCode; existing.StorageName = body.StorageName;
                existing.YardType = body.YardType; existing.Region = body.Region;
                existing.ProvinceCode = body.ProvinceCode; existing.Address = body.Address;
                existing.TotalSlots = body.TotalSlots; existing.OccupiedSlots = body.OccupiedSlots;
                existing.HasPdiBay = body.HasPdiBay; existing.HasEvCharger = body.HasEvCharger;
                existing.ManagerName = body.ManagerName; existing.ManagerPhone = body.ManagerPhone;
                existing.Active = body.Active;
            },
            ["Mã kho", "Tên kho bãi", "Loại", "Miền", "Tỉnh", "Sức chứa", "Đang đỗ", "PDI Bay", "Trạng thái"],
            x => [x.StorageCode, x.StorageName, x.YardType, x.Region, x.ProvinceCode, x.TotalSlots.ToString(), x.OccupiedSlots.ToString(), x.HasPdiBay ? "Có" : "Không", x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<DealerMaster>(
            app, "/api/v1/masters/dealers", "Mạng lưới Đại lý & Hạn mức",
            (q, kw) => q.Where(x => x.DealerCode.ToLower().Contains(kw) || x.DealerName.ToLower().Contains(kw) || x.TaxCode.ToLower().Contains(kw) || x.ProvinceCode.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.DealerCode),
            (db, org, body) => db.Dealers.AnyAsync(x => x.OrgId == org && x.DealerCode == body.DealerCode),
            (existing, body) =>
            {
                existing.DealerCode = body.DealerCode; existing.DealerName = body.DealerName;
                existing.DealerTier = body.DealerTier; existing.TaxCode = body.TaxCode;
                existing.Region = body.Region; existing.ProvinceCode = body.ProvinceCode;
                existing.Address = body.Address; existing.DefaultStorageCode = body.DefaultStorageCode;
                existing.CreditLimitVnd = body.CreditLimitVnd; existing.CurrentArVnd = body.CurrentArVnd;
                existing.IsDeliveryBlocked = body.IsDeliveryBlocked; existing.ContactPerson = body.ContactPerson;
                existing.Phone = body.Phone; existing.Email = body.Email; existing.Active = body.Active;
            },
            ["Mã ĐL", "Tên Đại lý", "Hạng", "MST", "Khu vực", "Hạn mức (VND)", "Công nợ (VND)", "Khóa giao", "Trạng thái"],
            x => [x.DealerCode, x.DealerName, x.DealerTier, x.TaxCode, x.Region, $"{x.CreditLimitVnd:N0}", $"{x.CurrentArVnd:N0}", x.IsDeliveryBlocked ? "Đang khóa" : "Mở", x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<WarrantyPolicyMaster>(
            app, "/api/v1/masters/warranty-policies", "Chính sách Bảo hành & Định mức",
            (q, kw) => q.Where(x => x.PolicyCode.ToLower().Contains(kw) || x.PolicyName.ToLower().Contains(kw) || x.ModelCode.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.PolicyCode),
            (db, org, body) => db.WarrantyPolicies.AnyAsync(x => x.OrgId == org && x.PolicyCode == body.PolicyCode),
            (existing, body) =>
            {
                existing.PolicyCode = body.PolicyCode; existing.PolicyName = body.PolicyName;
                existing.ModelCode = body.ModelCode; existing.ComponentGroup = body.ComponentGroup;
                existing.DurationMonths = body.DurationMonths; existing.MileageLimitKm = body.MileageLimitKm;
                existing.AutoApproveLimitVnd = body.AutoApproveLimitVnd; existing.RequireRmaAboveVnd = body.RequireRmaAboveVnd;
                existing.HourlyRateVnd = body.HourlyRateVnd; existing.Active = body.Active;
            },
            ["Mã CS", "Tên chính sách", "Dòng xe", "Nhóm cụm", "Tháng BH", "Giới hạn km", "Duyệt nhanh", "Ngưỡng RMA", "Trạng thái"],
            x => [x.PolicyCode, x.PolicyName, x.ModelCode, x.ComponentGroup, x.DurationMonths.ToString(), $"{x.MileageLimitKm:N0}", $"{x.AutoApproveLimitVnd:N0}", $"{x.RequireRmaAboveVnd:N0}", x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<TransporterMaster>(
            app, "/api/v1/masters/transporters", "Đơn vị Vận tải & Xe lồng",
            (q, kw) => q.Where(x => x.TransporterCode.ToLower().Contains(kw) || x.CompanyName.ToLower().Contains(kw) || x.TruckPlateNo.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.TransporterCode),
            (db, org, body) => db.Transporters.AnyAsync(x => x.OrgId == org && x.TransporterCode == body.TransporterCode),
            (existing, body) =>
            {
                existing.TransporterCode = body.TransporterCode; existing.CompanyName = body.CompanyName;
                existing.TaxCode = body.TaxCode; existing.ContractNo = body.ContractNo;
                existing.TruckPlateNo = body.TruckPlateNo; existing.TrailerCapacity = body.TrailerCapacity;
                existing.DriverName = body.DriverName; existing.DriverPhone = body.DriverPhone;
                existing.SlaOnTimeTargetPct = body.SlaOnTimeTargetPct; existing.RatePerVehicleVnd = body.RatePerVehicleVnd;
                existing.Active = body.Active;
            },
            ["Mã NVT", "Đơn vị vận tải", "Hợp đồng", "Xe lồng", "Sức chở", "Tài xế", "SĐT", "Cước/xe (VND)", "Trạng thái"],
            x => [x.TransporterCode, x.CompanyName, x.ContractNo, x.TruckPlateNo, x.TrailerCapacity.ToString(), x.DriverName, x.DriverPhone, $"{x.RatePerVehicleVnd:N0}", x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<PdiChecklistTemplate>(
            app, "/api/v1/masters/pdi-templates", "Bộ Tiêu chí Kiểm tra PDI",
            (q, kw) => q.Where(x => x.ItemCode.ToLower().Contains(kw) || x.ItemName.ToLower().Contains(kw) || x.GroupName.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.SortOrder).ThenBy(x => x.ItemCode),
            (db, org, body) => db.PdiTemplates.AnyAsync(x => x.OrgId == org && x.TemplateCode == body.TemplateCode && x.ItemCode == body.ItemCode),
            (existing, body) =>
            {
                existing.TemplateCode = body.TemplateCode; existing.FuelTypeScope = body.FuelTypeScope;
                existing.GroupName = body.GroupName; existing.ItemCode = body.ItemCode;
                existing.ItemName = body.ItemName; existing.Severity = body.Severity;
                existing.ExpectedSpec = body.ExpectedSpec; existing.SortOrder = body.SortOrder;
                existing.Active = body.Active;
            },
            ["Mẫu PDI", "Mã mục", "Nhóm hạng mục", "Tên hạng mục kiểm tra", "Động cơ", "Mức độ", "Tiêu chuẩn", "Thứ tự", "Trạng thái"],
            x => [x.TemplateCode, x.ItemCode, x.GroupName, x.ItemName, x.FuelTypeScope, x.Severity, x.ExpectedSpec, x.SortOrder.ToString(), x.Active ? "Hoạt động" : "Ngưng"]);
    }

    private static void MapMasterCrud<T>(
        WebApplication app,
        string baseRoute,
        string title,
        Func<IQueryable<T>, string, IQueryable<T>> searchFilter,
        Func<IQueryable<T>, IOrderedQueryable<T>> orderBy,
        Func<AppDbContext, Guid, T, Task<bool>> duplicateCheck,
        Action<T, T> applyUpdate,
        string[] exportHeaders,
        Func<T, string[]> exportRow) where T : class
    {
        app.MapGet(baseRoute, async (AppDbContext db, ITenantContext tenant, string? search, int? page, int? pageSize) =>
        {
            var p = Math.Max(1, page ?? 1);
            var ps = pageSize is 15 or 25 or 50 ? pageSize.Value : 15;
            var q = db.Set<T>().AsNoTracking().Where(e => EF.Property<Guid>(e, "OrgId") == tenant.OrgId);
            if (!string.IsNullOrWhiteSpace(search))
                q = searchFilter(q, search.Trim().ToLowerInvariant());

            var total = await q.CountAsync();
            var items = await orderBy(q).Skip((p - 1) * ps).Take(ps).ToListAsync();
            return Results.Ok(new { page = p, pageSize = ps, total, totalPages = Math.Max(1, (int)Math.Ceiling(total / (double)ps)), items });
        }).RequireAuthorization();

        app.MapPost(baseRoute, async (T body, AppDbContext db, ITenantContext tenant) =>
        {
            typeof(T).GetProperty("OrgId")?.SetValue(body, tenant.OrgId);
            typeof(T).GetProperty("Id")?.SetValue(body, 0L);
            typeof(T).GetProperty("CreatedAt")?.SetValue(body, DateTime.Now);
            if (await duplicateCheck(db, tenant.OrgId, body))
                return Results.Conflict(new { error = "Mã danh mục đã tồn tại." });
            db.Set<T>().Add(body);
            await db.SaveChangesAsync();
            return Results.Ok(body);
        }).RequireAuthorization();

        app.MapPut($"{baseRoute}/{{id:long}}", async (long id, T body, AppDbContext db, ITenantContext tenant) =>
        {
            var existing = await db.Set<T>().FirstOrDefaultAsync(e => EF.Property<Guid>(e, "OrgId") == tenant.OrgId && EF.Property<long>(e, "Id") == id);
            if (existing is null) return Results.NotFound(new { error = "Không tìm thấy bản ghi." });
            applyUpdate(existing, body);
            await db.SaveChangesAsync();
            return Results.Ok(existing);
        }).RequireAuthorization();

        app.MapDelete($"{baseRoute}/{{id:long}}", async (long id, AppDbContext db, ITenantContext tenant) =>
        {
            var existing = await db.Set<T>().FirstOrDefaultAsync(e => EF.Property<Guid>(e, "OrgId") == tenant.OrgId && EF.Property<long>(e, "Id") == id);
            if (existing is null) return Results.NotFound(new { error = "Không tìm thấy bản ghi." });
            db.Set<T>().Remove(existing);
            await db.SaveChangesAsync();
            return Results.Ok(new { deleted = true, id });
        }).RequireAuthorization();

        app.MapGet($"{baseRoute}/export.xlsx", async (AppDbContext db, ITenantContext tenant, IExportService exp, string? search) =>
        {
            var q = db.Set<T>().AsNoTracking().Where(e => EF.Property<Guid>(e, "OrgId") == tenant.OrgId);
            if (!string.IsNullOrWhiteSpace(search))
                q = searchFilter(q, search.Trim().ToLowerInvariant());
            var list = await orderBy(q).ToListAsync();
            var rows = list.Select(r => exportRow(r).Select(v => JsonSerializer.SerializeToElement(v)).ToList()).ToList();
            return Results.File(exp.ExportTableExcel(new ExportTableRequest(title, exportHeaders.ToList(), rows)),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"master-{DateTime.Now:yyyyMMdd}.xlsx");
        }).RequireAuthorization();

        app.MapGet($"{baseRoute}/export.pdf", async (AppDbContext db, ITenantContext tenant, IExportService exp, string? search) =>
        {
            var q = db.Set<T>().AsNoTracking().Where(e => EF.Property<Guid>(e, "OrgId") == tenant.OrgId);
            if (!string.IsNullOrWhiteSpace(search))
                q = searchFilter(q, search.Trim().ToLowerInvariant());
            var list = await orderBy(q).ToListAsync();
            var rows = list.Select(r => exportRow(r).Select(v => JsonSerializer.SerializeToElement(v)).ToList()).ToList();
            return Results.File(exp.ExportTablePdf(new ExportTableRequest(title, exportHeaders.ToList(), rows)),
                "application/pdf", $"master-{DateTime.Now:yyyyMMdd}.pdf");
        }).RequireAuthorization();
    }
}

public record CreateRecallExtendedDto(string Code, string Title, string? Model, string? Reason, string? Remedy, string? Severity, string? VrNoticeNo, DateTime? DueDate, decimal? StandardLaborHours, List<string>? Vins);
