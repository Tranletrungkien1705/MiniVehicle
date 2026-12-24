using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MiniVehicle.Data;
using MiniVehicle.Models;
using MiniVehicle.Services;

namespace MiniVehicle.Endpoints;

public static class EnterpriseEndpoints
{
    public static void MapEnterpriseEndpoints(this IEndpointRouteBuilder app)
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

        app.MapGet("/api/v1/pdi/records/{idOrNo}", async (string idOrNo, AppDbContext db, ITenantContext tenant) =>
        {
            var key = idOrNo.Trim();
            PdiInspectionRecord? rec = null;
            if (long.TryParse(key, out var numId))
                rec = await db.PdiRecords.AsNoTracking().FirstOrDefaultAsync(x => x.OrgId == tenant.OrgId && x.Id == numId);
            rec ??= await db.PdiRecords.AsNoTracking().FirstOrDefaultAsync(x => x.OrgId == tenant.OrgId && x.RecordNo == key.ToUpperInvariant());
            if (rec is null) return Results.NotFound(new { id = idOrNo, error = "Không tìm thấy phiếu kiểm tra PDI." });
            var vehicle = await db.Vehicles.AsNoTracking()
                .Where(v => v.OrgId == tenant.OrgId && v.Vin == rec.Vin)
                .Select(v => new { v.Vin, v.Model, v.SpecCode, v.Color, v.ModelYear, v.FuelType, v.StorageCode, v.ImageUrl, v.PdiStatus, v.LifecycleStage, v.CurrentOdoKm, v.BatterySohPct })
                .FirstOrDefaultAsync();
            return Results.Ok(new { record = rec, vehicle });
        }).RequireAuthorization();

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
                affected.AddRange(await db.Vehicles.AsNoTracking().Where(v => v.OrgId == tenant.OrgId && v.Model == dto.Model.Trim()).ToListAsync());
            if (dto.Vins is { Count: > 0 })
            {
                var vins = dto.Vins.Select(s => s.Trim().ToUpperInvariant()).ToList();
                affected.AddRange(await db.Vehicles.AsNoTracking().Where(v => v.OrgId == tenant.OrgId && vins.Contains(v.Vin)).ToListAsync());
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

        app.MapGet("/api/v1/recalls/stop-sale-vins", async (AppDbContext db, ITenantContext tenant) =>
        {
            var vehicles = await db.Vehicles.AsNoTracking().Where(v => v.OrgId == tenant.OrgId).OrderBy(v => v.Vin).ToListAsync();
            var stopRecalls = await (from vr in db.VehicleRecalls.AsNoTracking()
                                     join rc in db.Recalls.AsNoTracking() on vr.CampaignId equals rc.Id
                                     where vr.OrgId == tenant.OrgId && vr.Status != "Done"
                                     select new { vr.Vin, rc.Code, rc.Title, rc.Severity }).ToListAsync();
            var recallByVin = stopRecalls.GroupBy(x => x.Vin).ToDictionary(g => g.Key, g => g.ToList());
            var items = vehicles.Select(v =>
            {
                var recs = recallByVin.TryGetValue(v.Vin, out var list) ? list : [];
                var hasStopSale = recs.Any(r => r.Severity == "SafetyStopSale");
                var pdiFailed = string.Equals(v.PdiStatus, "Failed", StringComparison.OrdinalIgnoreCase);
                var manualLock = string.Equals(v.LifecycleStage, "StopSaleLocked", StringComparison.OrdinalIgnoreCase);
                var isLocked = hasStopSale || pdiFailed || manualLock;
                return new
                {
                    v.Vin, v.Model, v.Color, v.StorageCode, v.DealerCode,
                    status = v.Status.ToString(),
                    v.PdiStatus,
                    v.LifecycleStage,
                    isLocked,
                    hasStopSale,
                    pdiFailed,
                    manualLock,
                    lockReason = manualLock ? "Khóa thủ công kiểm soát" : hasStopSale ? $"Stop-Sale Recall ({string.Join(", ", recs.Where(r => r.Severity == "SafetyStopSale").Select(r => r.Code))})" : pdiFailed ? "Chưa đạt PDI (Failed)" : recs.Count > 0 ? $"Cảnh báo {recs[0].Code}" : "Sẵn sàng xuất kho",
                    openCampaigns = recs.Select(r => new { r.Code, r.Title, r.Severity }).ToList()
                };
            }).OrderByDescending(x => x.isLocked).ThenBy(x => x.Vin).ToList();
            return Results.Ok(new { total = items.Count, lockedCount = items.Count(x => x.isLocked), items });
        }).RequireAuthorization();

        app.MapPost("/api/v1/vehicles/{vin}/stop-sale-lock", async (string vin, StopSaleLockDto dto, AppDbContext db, ITenantContext tenant) =>
        {
            var normVin = vin.Trim().ToUpperInvariant();
            var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == tenant.OrgId && x.Vin == normVin);
            if (v is null) return Results.NotFound(new { vin = normVin, error = "Không tìm thấy xe VIN." });
            if (v.Status == VehicleStatus.Delivered)
                return Results.BadRequest(new { error = "Xe đã bàn giao không thể khóa xuất kho." });
            v.LifecycleStage = dto.Lock ? "StopSaleLocked" : (string.Equals(v.PdiStatus, "Passed", StringComparison.OrdinalIgnoreCase) ? "YardIn" : "PDI_Check");
            db.Events.Add(new VehicleEvent
            {
                OrgId = tenant.OrgId,
                Vin = v.Vin,
                Kind = dto.Lock ? "StopSaleLock" : "StopSaleUnlock",
                Note = string.IsNullOrWhiteSpace(dto.Reason) ? (dto.Lock ? "Khóa kiểm soát Stop-Sale" : "Mở khóa xuất kho VIN") : dto.Reason.Trim()
            });
            await db.SaveChangesAsync();
            return Results.Ok(new { v.Vin, v.LifecycleStage, locked = dto.Lock });
        }).RequireAuthorization();

        // ===== 3. WARRANTY CLAIM ADJUDICATION (Draft -> Submitted -> Inspected -> Approved/Rejected -> Settled) =====
        app.MapGet("/api/v1/claims/{claimNo}", async (string claimNo, AppDbContext db, ITenantContext tenant) =>
        {
            var norm = claimNo.Trim().ToUpperInvariant();
            var c = await db.Claims.AsNoTracking().FirstOrDefaultAsync(x => x.OrgId == tenant.OrgId && x.ClaimNo == norm);
            if (c is null) return Results.NotFound(new { claimNo = norm, error = "Không tìm thấy hồ sơ bảo hành." });
            var vehicle = await db.Vehicles.AsNoTracking()
                .Where(v => v.OrgId == tenant.OrgId && v.Vin == c.Vin)
                .Select(v => new
                {
                    v.Vin, v.Model, v.SpecCode, v.Color, v.ModelYear, v.FuelType, v.ImageUrl,
                    v.DealerCode, v.OwnerName, v.OwnerPhone, v.PlateNo, v.CurrentOdoKm,
                    v.DeliveredAt, v.WarrantyStart, v.WarrantyEnd, v.WarrantyMonths,
                    status = v.Status.ToString(), v.LifecycleStage
                })
                .FirstOrDefaultAsync();
            var dealer = await db.Dealers.AsNoTracking()
                .Where(d => d.OrgId == tenant.OrgId && d.DealerCode == c.DealerCode)
                .Select(d => new { d.DealerCode, d.DealerName, d.DealerTier, d.TaxCode, d.Region, d.Phone, d.ContactPerson })
                .FirstOrDefaultAsync();
            return Results.Ok(new
            {
                claim = new
                {
                    c.Id, c.ClaimNo, c.Vin, c.DealerCode, c.Issue, c.OdoKm, c.OpCode, c.ComponentGroup,
                    c.PartsCost, c.LaborCost, total = c.PartsCost + c.LaborCost,
                    c.Status, c.InspectorName, c.InspectedAt, c.InspectionNote, c.DecisionNote,
                    c.ApprovalTier, c.RequiresRma, c.RmaStatus, c.SettlementBatchNo,
                    c.CreatedAt, c.DecidedAt, c.SettledAt
                },
                vehicle,
                dealer
            });
        }).RequireAuthorization();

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

        // ===== 4b. WAVE 2-3 ENTERPRISE WORKFLOWS (RESERVATIONS, DO LIFECYCLE, DAMAGE CLAIMS, SETTLEMENT, TT79, TT78, FLEET) =====
        app.MapGet("/api/v1/reservations", async (string? status, string? dealer, EnterpriseFlowService svc) =>
            Results.Ok(await svc.ListReservationsAsync(status, dealer))).RequireAuthorization();

        app.MapPost("/api/v1/reservations", async (CreateReservationDto dto, EnterpriseFlowService svc) =>
        {
            if (string.IsNullOrWhiteSpace(dto.Vin) || string.IsNullOrWhiteSpace(dto.DealerCode) || string.IsNullOrWhiteSpace(dto.CustomerName))
                return Results.BadRequest(new { error = "Cần Vin, DealerCode và CustomerName." });
            try { return Results.Ok(await svc.CreateReservationAsync(dto)); }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapPost("/api/v1/reservations/{resNo}/{action}", async (string resNo, string action, EnterpriseFlowService svc) =>
        {
            if (action is not ("release" or "expire")) return Results.BadRequest(new { error = "action = release|expire" });
            var r = await svc.ReleaseReservationAsync(resNo, action);
            return r is null ? Results.NotFound(new { resNo, error = "Không thấy phiếu giữ chỗ Active." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapPost("/api/v1/delivery-orders/{doNo}/approve", async (string doNo, IVehicleService svc) =>
        {
            var r = await svc.ApproveDeliveryOrderAsync(doNo);
            return r is null ? Results.NotFound(new { doNo, error = "DO phải ở trạng thái Open." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapPost("/api/v1/delivery-orders/{doNo}/credit-override", async (string doNo, ClaimDecisionDto? dto, IVehicleService svc) =>
        {
            var r = await svc.CreditOverrideDeliveryOrderAsync(doNo, dto?.Note ?? "Duyệt ngoại lệ công nợ");
            return r is null ? Results.NotFound(new { doNo, error = "Không tìm thấy DO." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapPost("/api/v1/delivery-orders/{doNo}/cancel", async (string doNo, ClaimDecisionDto? dto, IVehicleService svc) =>
        {
            var r = await svc.CancelDeliveryOrderAsync(doNo, dto?.Note);
            return r is null ? Results.NotFound(new { doNo, error = "Không thể hủy DO (chỉ Open/Approved)." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapPost("/api/delivery-minutes/{dlvMnNo}/partial-resolve", async (string dlvMnNo, PartialResolveMinutesDto dto, IVehicleService svc) =>
        {
            var r = await svc.PartialResolveDeliveryMinutesAsync(dlvMnNo, dto);
            return r is null ? Results.NotFound(new { dlvMnNo, error = "Không thấy biên bản hoặc đã xác nhận." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapGet("/api/v1/damage-claims", async (string? status, EnterpriseFlowService svc) =>
            Results.Ok(await svc.ListDamageClaimsAsync(status))).RequireAuthorization();

        app.MapPost("/api/v1/damage-claims", async (CreateDamageClaimDto dto, EnterpriseFlowService svc) =>
        {
            if (string.IsNullOrWhiteSpace(dto.Vin)
                || string.IsNullOrWhiteSpace(dto.DlvMnNo)
                || string.IsNullOrWhiteSpace(dto.DealerCode)
                || string.IsNullOrWhiteSpace(dto.Description))
            {
                return Results.BadRequest(new { error = "Cần nhập đầy đủ Vin, DlvMnNo, DealerCode và Description." });
            }
            try { return Results.Ok(await svc.CreateDamageClaimAsync(dto)); }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapPost("/api/v1/damage-claims/{claimNo}/{action}", async (string claimNo, string action, ClaimDecisionDto? dto, EnterpriseFlowService svc) =>
        {
            var r = await svc.TransitionDamageClaimAsync(claimNo, action, dto?.Note);
            return r is null ? Results.NotFound(new { claimNo, error = "Không thấy khiếu nại hoặc sai trạng thái." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapPost("/api/transport-requests/{transportReqNo}/freight-settle", async (string transportReqNo, FreightSettleDto? dto, IVehicleService svc) =>
        {
            var r = await svc.SettleTransportFreightAsync(transportReqNo, dto?.RouteCode);
            return r is null ? Results.NotFound(new { transportReqNo, error = "Không tìm thấy lệnh vận chuyển." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapGet("/api/v1/claims/settlement-batches", async (string? dealer, EnterpriseFlowService svc) =>
            Results.Ok(await svc.ListSettlementBatchesAsync(dealer))).RequireAuthorization();

        app.MapPost("/api/v1/claims/settlement-batches", async (CreateSettlementBatchDto dto, EnterpriseFlowService svc) =>
        {
            try { return Results.Ok(await svc.CreateSettlementBatchAsync(dto)); }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapPost("/api/v1/claims/settlement-batches/{batchNo}/settle", async (string batchNo, EnterpriseFlowService svc) =>
        {
            var r = await svc.SettleBatchAsync(batchNo);
            return r is null ? Results.NotFound(new { batchNo, error = "Không thấy bảng kê hoặc đã quyết toán." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapGet("/api/v1/compliance/dossiers", async (string? vin, EnterpriseFlowService svc) =>
            Results.Ok(await svc.ListComplianceDossiersAsync(vin))).RequireAuthorization();

        app.MapPost("/api/v1/vehicles/{vin}/transfer-ownership", async (string vin, OwnershipTransferComplianceDto dto, EnterpriseFlowService svc) =>
        {
            if (string.IsNullOrWhiteSpace(dto.NewOwnerName)) return Results.BadRequest(new { error = "Cần NewOwnerName." });
            var r = await svc.TransferOwnershipComplianceAsync(vin, dto);
            return r is null ? Results.NotFound(new { vin, error = "Không thấy xe hoặc xe chưa bàn giao." }) : Results.Ok(r);
        }).RequireAuthorization();

        app.MapGet("/api/v1/invoices/tt78", async (EnterpriseFlowService svc) =>
            Results.Ok(await svc.ListTaxInvoicesAsync())).RequireAuthorization();

        app.MapPost("/api/v1/invoices/tt78/generate", async (GenerateTt78InvoiceDto dto, EnterpriseFlowService svc) =>
        {
            if (string.IsNullOrWhiteSpace(dto.RefNo)) return Results.BadRequest(new { error = "Cần RefNo." });
            try { return Results.Ok(await svc.GenerateTt78XmlAsync(dto)); }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapPost("/api/v1/invoices/tt78/{invoiceNo}/submit-hilo", async (string invoiceNo, EnterpriseFlowService svc) =>
        {
            try
            {
                var r = await svc.SubmitHiloInvoiceAsync(invoiceNo);
                return r is null ? Results.NotFound(new { invoiceNo, error = "Không tìm thấy hóa đơn." }) : Results.Ok(r);
            }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapGet("/api/v1/fleet/assignments", async (string? fleetCode, string? status, EnterpriseFlowService svc) =>
            Results.Ok(await svc.ListFleetAssignmentsAsync(fleetCode, status))).RequireAuthorization();

        app.MapPost("/api/v1/fleet/assignments", async (CreateFleetAssignmentDto dto, EnterpriseFlowService svc) =>
        {
            try { return Results.Ok(await svc.CreateFleetAssignmentAsync(dto)); }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapPost("/api/v1/fleet/assignments/{assignmentNo}/complete", async (string assignmentNo, CompleteFleetAssignmentDto dto, EnterpriseFlowService svc) =>
        {
            try
            {
                var r = await svc.CompleteFleetAssignmentAsync(assignmentNo, dto);
                return r is null ? Results.NotFound(new { assignmentNo, error = "Không thấy phân công Active." }) : Results.Ok(r);
            }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapGet("/api/v1/fleet/maintenance-schedules", async (string? vin, string? status, EnterpriseFlowService svc) =>
            Results.Ok(await svc.ListMaintenanceSchedulesAsync(vin, status))).RequireAuthorization();

        app.MapPost("/api/v1/fleet/maintenance-schedules", async (CreateMaintenanceScheduleDto dto, EnterpriseFlowService svc) =>
        {
            try { return Results.Ok(await svc.CreateMaintenanceScheduleAsync(dto)); }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
        }).RequireAuthorization();

        app.MapPost("/api/v1/fleet/maintenance-schedules/{scheduleNo}/complete", async (string scheduleNo, CompleteMaintenanceScheduleDto dto, EnterpriseFlowService svc) =>
        {
            try
            {
                var r = await svc.CompleteMaintenanceScheduleAsync(scheduleNo, dto);
                return r is null ? Results.NotFound(new { scheduleNo, error = "Không thấy lịch bảo dưỡng hoặc đã hoàn tất." }) : Results.Ok(r);
            }
            catch (InvalidOperationException ex) { return Results.BadRequest(new { error = ex.Message }); }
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
            (db, org, body, excludeId) => db.VehicleModels.AnyAsync(x => x.OrgId == org && x.SpecCode == body.SpecCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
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
            (db, org, body, excludeId) => db.ColorMasters.AnyAsync(x => x.OrgId == org && x.ColorCode == body.ColorCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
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
            (db, org, body, excludeId) => db.StorageYards.AnyAsync(x => x.OrgId == org && x.StorageCode == body.StorageCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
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
            (db, org, body, excludeId) => db.Dealers.AnyAsync(x => x.OrgId == org && x.DealerCode == body.DealerCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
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
            (db, org, body, excludeId) => db.WarrantyPolicies.AnyAsync(x => x.OrgId == org && x.PolicyCode == body.PolicyCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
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
            (db, org, body, excludeId) => db.Transporters.AnyAsync(x => x.OrgId == org && x.TransporterCode == body.TransporterCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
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
            (db, org, body, excludeId) => db.PdiTemplates.AnyAsync(x => x.OrgId == org && x.TemplateCode == body.TemplateCode && x.ItemCode == body.ItemCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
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

        MapMasterCrud<TransportRouteMaster>(
            app, "/api/v1/masters/routes", "Tuyến vận tải Xe lồng & Biểu cước",
            (q, kw) => q.Where(x => x.RouteCode.ToLower().Contains(kw) || x.RouteName.ToLower().Contains(kw) || x.FromStorageCode.ToLower().Contains(kw) || x.ToStorageCode.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.RouteCode),
            (db, org, body, excludeId) => db.TransportRoutes.AnyAsync(x => x.OrgId == org && x.RouteCode == body.RouteCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
            (existing, body) =>
            {
                existing.RouteCode = body.RouteCode; existing.RouteName = body.RouteName;
                existing.FromStorageCode = body.FromStorageCode; existing.ToStorageCode = body.ToStorageCode;
                existing.DistanceKm = body.DistanceKm; existing.StandardSlaHours = body.StandardSlaHours;
                existing.RatePerVehicleVnd = body.RatePerVehicleVnd; existing.FullTruckRateVnd = body.FullTruckRateVnd;
                existing.TollFeeVnd = body.TollFeeVnd; existing.Active = body.Active;
            },
            ["Mã tuyến", "Tên tuyến", "Từ kho", "Đến kho", "Km", "SLA (h)", "Cước/xe", "Cước nguyên xe", "Cầu đường", "Trạng thái"],
            x => [x.RouteCode, x.RouteName, x.FromStorageCode, x.ToStorageCode, x.DistanceKm.ToString(), x.StandardSlaHours.ToString(), $"{x.RatePerVehicleVnd:N0}", $"{x.FullTruckRateVnd:N0}", $"{x.TollFeeVnd:N0}", x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<FrtLaborRateMaster>(
            app, "/api/v1/masters/frt-rates", "Bảng Giờ công Chuẩn Bảo hành FRT",
            (q, kw) => q.Where(x => x.OpCode.ToLower().Contains(kw) || x.OpName.ToLower().Contains(kw) || x.ComponentGroup.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.OpCode),
            (db, org, body, excludeId) => db.FrtLaborRates.AnyAsync(x => x.OrgId == org && x.OpCode == body.OpCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
            (existing, body) =>
            {
                existing.OpCode = body.OpCode; existing.OpName = body.OpName;
                existing.ComponentGroup = body.ComponentGroup; existing.StandardHours = body.StandardHours;
                existing.HourlyRateTier1Vnd = body.HourlyRateTier1Vnd; existing.HourlyRateTier2Vnd = body.HourlyRateTier2Vnd;
                existing.Active = body.Active;
            },
            ["Mã OpCode", "Tên thao tác FRT", "Nhóm cụm", "Giờ chuẩn", "Đơn giá Tier 1", "Đơn giá Tier 2", "Trạng thái"],
            x => [x.OpCode, x.OpName, x.ComponentGroup, x.StandardHours.ToString("0.0"), $"{x.HourlyRateTier1Vnd:N0}", $"{x.HourlyRateTier2Vnd:N0}", x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<RegistrationCenterMaster>(
            app, "/api/v1/masters/reg-centers", "Cơ quan CSGT, Đăng kiểm & Chi cục Thuế",
            (q, kw) => q.Where(x => x.CenterCode.ToLower().Contains(kw) || x.CenterName.ToLower().Contains(kw) || x.ProvinceCode.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.CenterCode),
            (db, org, body, excludeId) => db.RegistrationCenters.AnyAsync(x => x.OrgId == org && x.CenterCode == body.CenterCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
            (existing, body) =>
            {
                existing.CenterCode = body.CenterCode; existing.CenterName = body.CenterName;
                existing.CenterType = body.CenterType; existing.ProvinceCode = body.ProvinceCode;
                existing.Address = body.Address; existing.Phone = body.Phone; existing.Active = body.Active;
            },
            ["Mã đơn vị", "Tên cơ quan / Trung tâm", "Loại", "Tỉnh/TP", "Địa chỉ", "Điện thoại", "Trạng thái"],
            x => [x.CenterCode, x.CenterName, x.CenterType, x.ProvinceCode, x.Address, x.Phone, x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<RegFeeSchedule>(
            app, "/api/v1/masters/fee-schedules", "Biểu Lệ phí Trước bạ, Biển số & Kiểm định",
            (q, kw) => q.Where(x => x.ScheduleCode.ToLower().Contains(kw) || x.ProvinceCode.ToLower().Contains(kw) || x.VehicleType.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.ScheduleCode),
            (db, org, body, excludeId) => db.RegFeeSchedules.AnyAsync(x => x.OrgId == org && x.ScheduleCode == body.ScheduleCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
            (existing, body) =>
            {
                existing.ScheduleCode = body.ScheduleCode; existing.ProvinceCode = body.ProvinceCode;
                existing.VehicleType = body.VehicleType; existing.FuelType = body.FuelType;
                existing.RegistrationTaxPct = body.RegistrationTaxPct; existing.PlateFeeVnd = body.PlateFeeVnd;
                existing.InspectionFeeVnd = body.InspectionFeeVnd; existing.RoadFeeMonthlyVnd = body.RoadFeeMonthlyVnd;
                existing.Active = body.Active;
            },
            ["Mã biểu", "Tỉnh", "Loại xe", "Nhiên liệu", "Trước bạ (%)", "Lệ phí biển số", "Phí ĐK", "Đường bộ/T", "Trạng thái"],
            x => [x.ScheduleCode, x.ProvinceCode, x.VehicleType, x.FuelType, $"{x.RegistrationTaxPct:0.##}%", $"{x.PlateFeeVnd:N0}", $"{x.InspectionFeeVnd:N0}", $"{x.RoadFeeMonthlyVnd:N0}", x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<VehicleOwnerMaster>(
            app, "/api/v1/masters/owners", "Danh mục Chủ xe & Biển số Định danh TT79",
            (q, kw) => q.Where(x => x.OwnerCode.ToLower().Contains(kw) || x.FullName.ToLower().Contains(kw) || x.IdentityOrTaxNo.ToLower().Contains(kw) || x.Phone.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.OwnerCode),
            (db, org, body, excludeId) => db.VehicleOwners.AnyAsync(x => x.OrgId == org && x.OwnerCode == body.OwnerCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
            (existing, body) =>
            {
                existing.OwnerCode = body.OwnerCode; existing.OwnerType = body.OwnerType;
                existing.FullName = body.FullName; existing.IdentityOrTaxNo = body.IdentityOrTaxNo;
                existing.Phone = body.Phone; existing.Email = body.Email;
                existing.ProvinceCode = body.ProvinceCode; existing.Address = body.Address;
                existing.PlateRetentionCount = body.PlateRetentionCount; existing.Active = body.Active;
            },
            ["Mã chủ xe", "Loại", "Họ tên / Pháp nhân", "CCCD / MST", "SĐT", "Tỉnh", "Biển lưu giữ", "Trạng thái"],
            x => [x.OwnerCode, x.OwnerType, x.FullName, x.IdentityOrTaxNo, x.Phone, x.ProvinceCode, x.PlateRetentionCount.ToString(), x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<FleetGroupMaster>(
            app, "/api/v1/masters/fleets", "Danh mục Nhóm Đội xe Doanh nghiệp",
            (q, kw) => q.Where(x => x.FleetCode.ToLower().Contains(kw) || x.FleetName.ToLower().Contains(kw) || x.TaxCode.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.FleetCode),
            (db, org, body, excludeId) => db.FleetGroups.AnyAsync(x => x.OrgId == org && x.FleetCode == body.FleetCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
            (existing, body) =>
            {
                existing.FleetCode = body.FleetCode; existing.FleetName = body.FleetName;
                existing.TaxCode = body.TaxCode; existing.ManagerName = body.ManagerName;
                existing.ManagerPhone = body.ManagerPhone; existing.Region = body.Region;
                existing.VehicleQuota = body.VehicleQuota; existing.Active = body.Active;
            },
            ["Mã đội xe", "Tên Đội xe", "MST", "Quản lý đội xe", "SĐT", "Khu vực", "Định biên xe", "Trạng thái"],
            x => [x.FleetCode, x.FleetName, x.TaxCode, x.ManagerName, x.ManagerPhone, x.Region, x.VehicleQuota.ToString(), x.Active ? "Hoạt động" : "Ngưng"]);

        MapMasterCrud<MaintenancePlanMaster>(
            app, "/api/v1/masters/maintenance-plans", "Định mức Bảo dưỡng Định kỳ (Maintenance Plans)",
            (q, kw) => q.Where(x => x.PlanCode.ToLower().Contains(kw) || x.ModelCode.ToLower().Contains(kw) || x.ServicePackageName.ToLower().Contains(kw)),
            q => q.OrderBy(x => x.IntervalKm).ThenBy(x => x.PlanCode),
            (db, org, body, excludeId) => db.MaintenancePlans.AnyAsync(x => x.OrgId == org && x.PlanCode == body.PlanCode && (!excludeId.HasValue || x.Id != excludeId.Value)),
            (existing, body) =>
            {
                existing.PlanCode = body.PlanCode; existing.ModelCode = body.ModelCode;
                existing.FuelType = body.FuelType; existing.IntervalKm = body.IntervalKm;
                existing.IntervalMonths = body.IntervalMonths; existing.ServicePackageName = body.ServicePackageName;
                existing.EstimatedLaborHours = body.EstimatedLaborHours; existing.EstimatedCostVnd = body.EstimatedCostVnd;
                existing.Active = body.Active;
            },
            ["Mã gói BD", "Dòng xe", "Nhiên liệu", "Mốc km", "Mốc tháng", "Tên gói bảo dưỡng", "Giờ công", "Dự toán (VND)", "Trạng thái"],
            x => [x.PlanCode, x.ModelCode, x.FuelType, $"{x.IntervalKm:N0}", $"{x.IntervalMonths}T", x.ServicePackageName, x.EstimatedLaborHours.ToString("0.0"), $"{x.EstimatedCostVnd:N0}", x.Active ? "Hoạt động" : "Ngưng"]);
    }

    private static void MapMasterCrud<T>(
        IEndpointRouteBuilder app,
        string baseRoute,
        string title,
        Func<IQueryable<T>, string, IQueryable<T>> searchFilter,
        Func<IQueryable<T>, IOrderedQueryable<T>> orderBy,
        Func<AppDbContext, Guid, T, long?, Task<bool>> duplicateCheck,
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
            if (await duplicateCheck(db, tenant.OrgId, body, null))
                return Results.Conflict(new { error = "Mã danh mục đã tồn tại." });
            db.Set<T>().Add(body);
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateException) { return Results.Conflict(new { error = "Mã danh mục đã tồn tại." }); }
            return Results.Ok(body);
        }).RequireAuthorization();

        app.MapPut($"{baseRoute}/{{id:long}}", async (long id, T body, AppDbContext db, ITenantContext tenant) =>
        {
            var existing = await db.Set<T>().FirstOrDefaultAsync(e => EF.Property<Guid>(e, "OrgId") == tenant.OrgId && EF.Property<long>(e, "Id") == id);
            if (existing is null) return Results.NotFound(new { error = "Không tìm thấy bản ghi." });
            if (await duplicateCheck(db, tenant.OrgId, body, id))
                return Results.Conflict(new { error = "Mã danh mục đã tồn tại." });
            applyUpdate(existing, body);
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateException) { return Results.Conflict(new { error = "Mã danh mục đã tồn tại." }); }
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
public record FreightSettleDto(string? RouteCode);
public record StopSaleLockDto(bool Lock, string? Reason = null);
