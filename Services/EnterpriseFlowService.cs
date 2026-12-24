using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MiniVehicle.Data;
using MiniVehicle.Models;

namespace MiniVehicle.Services;

public record LifecycleTransitionDto(string TargetStage, string? DealerCode, string? StorageCode, string? CustomClearanceNo, string? CocNo, string? PlateNo, int? OdoKm, string? Note);
public record PdiCheckItemDto(string ItemCode, string ItemName, string Severity, string Result, string? Note);
public record PdiChecklistSubmitDto(string? TemplateCode, string InspectorName, int OdoKm, decimal? BatterySohPct, List<PdiCheckItemDto> Items, string? Note);
public record CompleteReworkDto(string? Note, string? InspectorName);
public record RecallNotifyDto(List<string>? Vins, string? DealerCode);
public record RecallDoneExtendedDto(string Vin, string? DoneBy, string? RepairOrderNo, int? OdoKm, string? TechnicianName, string? Note);
public record CreateExtendedClaimDto(string Vin, string DealerCode, string Issue, decimal PartsCost, decimal LaborCost, int OdoKm, string? OpCode, string? ComponentGroup, bool SaveAsDraft = false);
public record ClaimInspectDto(string InspectorName, string? Note, bool? RequireRma);
public record FleetTelemetryDto(string Vin, string? DriverName, string? RouteName, int OdoKm, decimal FuelOrKwh, decimal? BatterySohPct, decimal CostVnd, string LogType, int? ServiceDueKm, DateTime? NextInspectionDate, string? PlateNo, string? Note);
public record CreateReservationDto(string Vin, string DealerCode, string CustomerName, string? CustomerPhone, decimal DepositVnd, int HoldDays = 3, string? Note = null);
public record CreateDamageClaimDto(string DlvMnNo, string? TransportReqNo, string Vin, string DealerCode, string? TransporterCode, string DamageType, string Description, decimal RepairEstimateVnd, decimal CarrierLiabilityVnd, string? ResolvedBy = null);
public record CreateSettlementBatchDto(string DealerCode, string? PeriodMonth = null);
public record OwnershipTransferComplianceDto(string NewOwnerName, string? NewOwnerPhone, string? NewOwnerIdentityOrTaxNo, string OwnerType = "Personal", string? NewPlateNo = null, bool IsAuctionPlate = false, string? RegistrationTaxRef = null, DateTime? InspectionExpiry = null, DateTime? InsuranceExpiry = null, string? Note = null);
public record GenerateTt78InvoiceDto(string RefType, string RefNo);
public record CreateFleetAssignmentDto(string FleetCode, string Vin, string DriverName, string? DriverPhone, string? RouteName, int? StartOdoKm, string? Note = null);
public record CompleteFleetAssignmentDto(int CurrentOdoKm, string? Note = null);
public record CreateMaintenanceScheduleDto(string Vin, string PlanCode, int? TargetOdoKm, DateTime? TargetDate, string? Note = null);
public record CompleteMaintenanceScheduleDto(int ActualOdoKm, decimal? ActualCostVnd, string? Note = null);
public record RegInspectionDto(string? RegistrationTaxRef, string? PlateNo, DateTime? InspectionExpiry, DateTime? InsuranceExpiry, string? Note);

public sealed class EnterpriseFlowService(AppDbContext db, ITenantContext tenant)
{
    private static int _seq;
    private Guid Org => tenant.OrgId;

    private static string NextNo(string prefix)
    {
        var n = Interlocked.Increment(ref _seq) % 1000;
        return $"{prefix}{DateTime.Now:yyMMddHHmmss}{n:D3}";
    }

    public static readonly string[] LifecycleOrder =
    [
        "FactoryOrder", "InTransitPort", "CustomsCleared", "YardIn", "PDI_Check",
        "AllocatedToDealer", "OnDelivery", "Delivered", "Registered", "InService", "Recalled", "Closed"
    ];

    private async Task<bool> IsStopSaleAsync(string vin, string? stage) => stage == "StopSaleLocked"
        || await (from vr in db.VehicleRecalls.AsNoTracking()
                  join rc in db.Recalls.AsNoTracking() on vr.CampaignId equals rc.Id
                  where vr.OrgId == Org && vr.Vin == vin && vr.Status != "Done" && rc.Severity == "SafetyStopSale"
                  select vr.Id).AnyAsync();

    public async Task<object?> TransitionLifecycleAsync(string vin, LifecycleTransitionDto dto)
    {
        vin = vin.Trim().ToUpperInvariant();
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == vin);
        if (v is null) return null;

        var target = dto.TargetStage.Trim();
        if (!LifecycleOrder.Contains(target, StringComparer.OrdinalIgnoreCase))
            throw new InvalidOperationException($"Giai đoạn vòng đời không hợp lệ: {target}");

        var canonical = LifecycleOrder.First(s => string.Equals(s, target, StringComparison.OrdinalIgnoreCase));

        string[] afterSale = ["Delivered", "Registered", "InService", "Recalled", "Closed"];
        if (v.Status == VehicleStatus.Delivered && !afterSale.Contains(canonical))
            throw new InvalidOperationException($"Xe {vin} đã giao cho khách, không chuyển ngược về giai đoạn {canonical}.");
        if (v.Status == VehicleStatus.OnDelivery && canonical is not ("OnDelivery" or "Delivered" or "Registered" or "InService"))
        {
            var openDo = await (from l in db.DeliveryOrderLines.AsNoTracking()
                                join d in db.DeliveryOrders.AsNoTracking() on l.DeliveryOrderId equals d.Id
                                where l.OrgId == Org && l.Vin == vin && (d.Status == "Open" || d.Status == "Approved")
                                select d.DoNo).FirstOrDefaultAsync();
            if (openDo is not null) throw new InvalidOperationException($"Xe {vin} đang trên lệnh giao {openDo}. Hủy lệnh trước khi đưa xe về kho.");
        }
        if (v.Status != VehicleStatus.Delivered && canonical is "AllocatedToDealer" or "OnDelivery" or "Delivered" or "Registered" or "InService" && await IsStopSaleAsync(vin, v.LifecycleStage))
            throw new InvalidOperationException($"Xe {vin} đang bị khóa bán do triệu hồi an toàn, chưa xuất kho được.");

        if (dto.OdoKm.HasValue)
        {
            if (dto.OdoKm.Value < v.CurrentOdoKm)
                throw new InvalidOperationException($"ODO mới ({dto.OdoKm.Value:N0} km) không được nhỏ hơn ODO hiện tại ({v.CurrentOdoKm:N0} km).");
            v.CurrentOdoKm = dto.OdoKm.Value;
        }

        if (!string.IsNullOrWhiteSpace(dto.StorageCode)) v.StorageCode = dto.StorageCode.Trim();
        if (!string.IsNullOrWhiteSpace(dto.DealerCode)) v.DealerCode = dto.DealerCode.Trim();
        if (!string.IsNullOrWhiteSpace(dto.CustomClearanceNo)) v.CustomClearanceNo = dto.CustomClearanceNo.Trim();
        if (!string.IsNullOrWhiteSpace(dto.CocNo)) v.CocNo = dto.CocNo.Trim();
        if (!string.IsNullOrWhiteSpace(dto.PlateNo)) v.PlateNo = dto.PlateNo.Trim();

        switch (canonical)
        {
            case "FactoryOrder":
            case "InTransitPort":
            case "CustomsCleared":
            case "YardIn":
                v.Status = VehicleStatus.InStock;
                v.PortArrivalDate ??= DateTime.Now;
                break;
            case "PDI_Check":
                v.Status = VehicleStatus.InStock;
                break;
            case "AllocatedToDealer":
                if (string.Equals(v.PdiStatus, "Failed", StringComparison.OrdinalIgnoreCase))
                    throw new InvalidOperationException($"Xe {vin} đang lỗi PDI (Failed) — không thể phân bổ đại lý.");
                if (string.IsNullOrWhiteSpace(v.DealerCode))
                    throw new InvalidOperationException("Cần mã đại lý (DealerCode) khi phân bổ.");
                v.Status = VehicleStatus.Allocated;
                break;
            case "OnDelivery":
                v.Status = VehicleStatus.OnDelivery;
                break;
            case "Delivered":
            case "Registered":
            case "InService":
                v.Status = VehicleStatus.Delivered;
                v.DeliveredAt ??= DateTime.Now;
                v.WarrantyStart ??= DateTime.Now;
                v.WarrantyEnd ??= v.WarrantyStart.Value.AddMonths(v.WarrantyMonths);
                break;
            case "Recalled":
            case "Closed":
                break;
        }

        var prev = v.LifecycleStage;
        v.LifecycleStage = canonical;
        db.Events.Add(new VehicleEvent
        {
            OrgId = Org,
            Vin = vin,
            Kind = $"Stage:{canonical}",
            Note = $"{prev} -> {canonical}" + (string.IsNullOrWhiteSpace(dto.Note) ? "" : $" | {dto.Note.Trim()}"),
            OdoKm = v.CurrentOdoKm
        });

        await db.SaveChangesAsync();
        return new { v.Vin, previousStage = prev, lifecycleStage = v.LifecycleStage, status = v.Status.ToString(), v.DealerCode, v.StorageCode, v.CurrentOdoKm };
    }

    public async Task<object> ListPdiRecordsAsync(string? vin, string? result)
    {
        var q = db.PdiRecords.AsNoTracking().Where(p => p.OrgId == Org);
        if (!string.IsNullOrWhiteSpace(vin)) { var vv = vin.Trim().ToUpperInvariant(); q = q.Where(p => p.Vin == vv); }
        if (!string.IsNullOrWhiteSpace(result)) q = q.Where(p => p.OverallResult == result.Trim());
        var items = await q.OrderByDescending(p => p.InspectedAt).Take(300).ToListAsync();
        return new { count = items.Count, items };
    }

    public async Task<object?> SubmitPdiChecklistAsync(string vin, PdiChecklistSubmitDto dto)
    {
        vin = vin.Trim().ToUpperInvariant();
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == vin);
        if (v is null) return null;

        if (dto.OdoKm < v.CurrentOdoKm)
            throw new InvalidOperationException($"ODO PDI ({dto.OdoKm} km) không được nhỏ hơn ODO hiện tại ({v.CurrentOdoKm} km).");

        var items = dto.Items ?? [];
        var passed = items.Count(i => string.Equals(i.Result, "Pass", StringComparison.OrdinalIgnoreCase));
        var failed = items.Count(i => string.Equals(i.Result, "Fail", StringComparison.OrdinalIgnoreCase));
        var overall = failed > 0 ? "Failed" : "Passed";

        v.CurrentOdoKm = dto.OdoKm;
        if (dto.BatterySohPct.HasValue) v.BatterySohPct = dto.BatterySohPct.Value;
        v.PdiStatus = overall;
        v.PdiAt = DateTime.Now;
        v.PdiNote = dto.Note?.Trim() ?? (overall == "Passed" ? $"Đạt {passed}/{items.Count} hạng mục PDI" : $"Lỗi {failed} hạng mục PDI — cần khắc phục");
        if (v.Status == VehicleStatus.InStock)
            v.LifecycleStage = overall == "Passed" ? "YardIn" : "PDI_Check";

        var rec = new PdiInspectionRecord
        {
            OrgId = Org,
            RecordNo = NextNo("PDI"),
            Vin = vin,
            TemplateCode = string.IsNullOrWhiteSpace(dto.TemplateCode) ? "PDI-STD-2026" : dto.TemplateCode.Trim(),
            InspectorName = string.IsNullOrWhiteSpace(dto.InspectorName) ? "KTV PDI" : dto.InspectorName.Trim(),
            OdoKm = dto.OdoKm,
            BatterySohPct = dto.BatterySohPct,
            ItemsJson = JsonSerializer.Serialize(items),
            PassedCount = passed,
            FailedCount = failed,
            OverallResult = overall,
            ReworkRequired = failed > 0,
            ReworkStatus = failed > 0 ? "Open" : "None",
            ReworkNote = failed > 0 ? v.PdiNote : null,
            InspectedAt = DateTime.Now
        };
        db.PdiRecords.Add(rec);
        db.Events.Add(new VehicleEvent
        {
            OrgId = Org,
            Vin = vin,
            Kind = "PdiChecklist",
            Note = $"{rec.RecordNo}: {overall} (Pass={passed}, Fail={failed}) — KTV {rec.InspectorName}",
            OdoKm = dto.OdoKm,
            SourceDocNo = rec.RecordNo
        });

        await db.SaveChangesAsync();
        return rec;
    }

    public async Task<object?> CompletePdiReworkAsync(long recordId, CompleteReworkDto dto)
    {
        var rec = await db.PdiRecords.FirstOrDefaultAsync(x => x.OrgId == Org && x.Id == recordId);
        if (rec is null) return null;
        if (!rec.ReworkRequired || rec.ReworkStatus == "Completed") throw new InvalidOperationException($"Phiếu {rec.RecordNo} không có việc sửa đang mở.");

        rec.ReworkStatus = "Completed";
        rec.ReworkCompletedAt = DateTime.Now;
        rec.OverallResult = "Passed";
        if (!string.IsNullOrWhiteSpace(dto.Note))
            rec.ReworkNote = $"{rec.ReworkNote} | Khắc phục xong: {dto.Note.Trim()}";

        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == rec.Vin);
        if (v != null)
        {
            v.PdiStatus = "Passed";
            v.PdiAt = DateTime.Now;
            v.PdiNote = $"Đã khắc phục xong ({rec.RecordNo})";
            if (v.Status == VehicleStatus.InStock) v.LifecycleStage = "YardIn";
        }

        db.Events.Add(new VehicleEvent
        {
            OrgId = Org,
            Vin = rec.Vin,
            Kind = "PdiReworkCompleted",
            Note = $"{rec.RecordNo} hoàn tất sửa chữa PDI bởi {dto.InspectorName ?? rec.InspectorName}",
            SourceDocNo = rec.RecordNo
        });
        await db.SaveChangesAsync();
        return rec;
    }

    public async Task<object?> NotifyRecallVinsAsync(string code, RecallNotifyDto? dto)
    {
        code = code.Trim().ToUpperInvariant();
        var camp = await db.Recalls.FirstOrDefaultAsync(r => r.OrgId == Org && r.Code == code);
        if (camp is null) return null;

        var q = db.VehicleRecalls.Where(x => x.OrgId == Org && x.CampaignId == camp.Id && x.Status == "Open");
        if (dto?.Vins is { Count: > 0 })
        {
            var set = dto.Vins.Select(s => s.Trim().ToUpperInvariant()).ToList();
            q = q.Where(x => set.Contains(x.Vin));
        }

        var list = await q.ToListAsync();
        var now = DateTime.Now;
        foreach (var vr in list)
        {
            vr.Status = "Notified";
            vr.NotifiedAt = now;
            if (!string.IsNullOrWhiteSpace(dto?.DealerCode)) vr.AssignedDealerCode = dto.DealerCode.Trim();
            db.Events.Add(new VehicleEvent
            {
                OrgId = Org,
                Vin = vr.Vin,
                Kind = "RecallNotified",
                Note = $"Đã thông báo triệu hồi {code} (ĐL: {vr.AssignedDealerCode ?? "OEM"})",
                SourceDocNo = code
            });
        }

        await db.SaveChangesAsync();
        return new { code, notified = list.Count };
    }

    public async Task<object?> MarkRecallDoneExtendedAsync(string code, RecallDoneExtendedDto dto)
    {
        code = code.Trim().ToUpperInvariant();
        var vin = dto.Vin.Trim().ToUpperInvariant();
        var camp = await db.Recalls.FirstOrDefaultAsync(r => r.OrgId == Org && r.Code == code);
        if (camp is null) return null;

        var vr = await db.VehicleRecalls.FirstOrDefaultAsync(x => x.OrgId == Org && x.CampaignId == camp.Id && x.Vin == vin);
        if (vr is null) return null;

        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == vin);
        if (dto.OdoKm.HasValue && v != null && dto.OdoKm.Value > v.CurrentOdoKm)
            v.CurrentOdoKm = dto.OdoKm.Value;

        if (vr.Status != "Done")
        {
            vr.Status = "Done";
            vr.DoneAt = DateTime.Now;
            vr.DoneBy = string.IsNullOrWhiteSpace(dto.DoneBy) ? (v?.DealerCode ?? "OEM-SVC") : dto.DoneBy.Trim();
            vr.RepairOrderNo = dto.RepairOrderNo?.Trim();
            vr.OdoKm = dto.OdoKm ?? v?.CurrentOdoKm;
            vr.TechnicianName = dto.TechnicianName?.Trim();
            vr.Note = dto.Note?.Trim();

            db.Events.Add(new VehicleEvent
            {
                OrgId = Org,
                Vin = vin,
                Kind = "RecallDone",
                Note = $"Chiến dịch {code} hoàn tất tại {vr.DoneBy} (RO: {vr.RepairOrderNo ?? "N/A"})",
                OdoKm = vr.OdoKm,
                SourceDocNo = code
            });
            await db.SaveChangesAsync();

            var remaining = await db.VehicleRecalls.CountAsync(x => x.OrgId == Org && x.CampaignId == camp.Id && x.Status != "Done");
            if (remaining == 0 && camp.Status != "Closed")
            {
                camp.Status = "Closed";
                await db.SaveChangesAsync();
            }
        }
        return new { code, vin, status = vr.Status, campaignStatus = camp.Status, vr.DoneBy, vr.RepairOrderNo };
    }

    public async Task<object> CreateExtendedClaimAsync(CreateExtendedClaimDto dto)
    {
        var vin = dto.Vin.Trim().ToUpperInvariant();
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == vin)
            ?? throw new InvalidOperationException($"Không thấy xe {vin}.");
        if (v.Status != VehicleStatus.Delivered)
            throw new InvalidOperationException("Xe chưa bàn giao — không thể tạo hồ sơ bảo hành.");
        if (!(v.WarrantyEnd.HasValue && v.WarrantyEnd.Value.Date >= DateTime.Now.Date))
            throw new InvalidOperationException("Xe đã hết hạn bảo hành.");
        if (dto.OdoKm < v.CurrentOdoKm)
            throw new InvalidOperationException($"ODO khi sửa chữa ({dto.OdoKm:N0} km) nhỏ hơn ODO đã ghi nhận ({v.CurrentOdoKm:N0} km).");

        v.CurrentOdoKm = dto.OdoKm;
        if (dto.PartsCost < 0 || dto.LaborCost < 0) throw new InvalidOperationException("Chi phí bảo hành không được âm.");
        var claimNo = NextNo("WC");
        var total = dto.PartsCost + dto.LaborCost;
        var c = new WarrantyClaim
        {
            OrgId = Org,
            ClaimNo = claimNo,
            Vin = vin,
            DealerCode = dto.DealerCode.Trim(),
            Issue = dto.Issue.Trim(),
            OdoKm = dto.OdoKm,
            OpCode = dto.OpCode?.Trim(),
            ComponentGroup = string.IsNullOrWhiteSpace(dto.ComponentGroup) ? "Basic" : dto.ComponentGroup.Trim(),
            PartsCost = dto.PartsCost,
            LaborCost = dto.LaborCost,
            ApprovalTier = total > 30_000_000m ? 2 : 1,
            RequiresRma = total > 15_000_000m,
            RmaStatus = total > 15_000_000m ? "PendingReturn" : "None",
            Status = dto.SaveAsDraft ? "Draft" : "Submitted"
        };
        db.Claims.Add(c);
        db.Events.Add(new VehicleEvent
        {
            OrgId = Org,
            Vin = vin,
            Kind = dto.SaveAsDraft ? "WarrantyClaimDraft" : "WarrantyClaim",
            Note = $"{claimNo} ({c.Status}) — {c.Issue}",
            OdoKm = dto.OdoKm,
            SourceDocNo = claimNo
        });
        await db.SaveChangesAsync();
        return c;
    }

    public async Task<object?> SubmitDraftClaimAsync(string claimNo)
    {
        claimNo = claimNo.Trim().ToUpperInvariant();
        var c = await db.Claims.FirstOrDefaultAsync(x => x.OrgId == Org && x.ClaimNo == claimNo);
        if (c is null || c.Status != "Draft") return null;
        c.Status = "Submitted";
        db.Events.Add(new VehicleEvent { OrgId = Org, Vin = c.Vin, Kind = "WarrantyClaimSubmitted", Note = $"{claimNo} gửi hãng thẩm định", SourceDocNo = claimNo });
        await db.SaveChangesAsync();
        return c;
    }

    public async Task<object?> InspectClaimAsync(string claimNo, ClaimInspectDto dto)
    {
        claimNo = claimNo.Trim().ToUpperInvariant();
        var c = await db.Claims.FirstOrDefaultAsync(x => x.OrgId == Org && x.ClaimNo == claimNo);
        if (c is null || c.Status != "Submitted") return null;
        c.Status = "Inspected";
        c.InspectorName = string.IsNullOrWhiteSpace(dto.InspectorName) ? "Giám định viên OEM" : dto.InspectorName.Trim();
        c.InspectedAt = DateTime.Now;
        c.InspectionNote = dto.Note?.Trim();
        if (dto.RequireRma.HasValue)
        {
            c.RequiresRma = dto.RequireRma.Value;
            c.RmaStatus = dto.RequireRma.Value ? "PendingReturn" : "None";
        }
        db.Events.Add(new VehicleEvent { OrgId = Org, Vin = c.Vin, Kind = "WarrantyClaimInspected", Note = $"{claimNo} giám định bởi {c.InspectorName}", SourceDocNo = claimNo });
        await db.SaveChangesAsync();
        return c;
    }

    public async Task<object?> ReceiveClaimRmaAsync(string claimNo, string? note)
    {
        claimNo = claimNo.Trim().ToUpperInvariant();
        var c = await db.Claims.FirstOrDefaultAsync(x => x.OrgId == Org && x.ClaimNo == claimNo);
        if (c is null || !c.RequiresRma) return null;
        c.RmaStatus = "ReceivedAtOem";
        db.Events.Add(new VehicleEvent { OrgId = Org, Vin = c.Vin, Kind = "WarrantyRmaReceived", Note = $"{claimNo} đã nhận phụ tùng lỗi RMA {note ?? ""}".Trim(), SourceDocNo = claimNo });
        await db.SaveChangesAsync();
        return c;
    }

    public async Task<object> ListFleetTelemetryAsync(string? vin, string? logType, string? alertStatus)
    {
        var q = db.FleetTelemetryLogs.AsNoTracking().Where(x => x.OrgId == Org);
        if (!string.IsNullOrWhiteSpace(vin)) { var vv = vin.Trim().ToUpperInvariant(); q = q.Where(x => x.Vin == vv); }
        if (!string.IsNullOrWhiteSpace(logType)) q = q.Where(x => x.LogType == logType.Trim());
        if (!string.IsNullOrWhiteSpace(alertStatus)) q = q.Where(x => x.AlertStatus == alertStatus.Trim());
        var items = await q.OrderByDescending(x => x.LoggedAt).Take(300).ToListAsync();
        return new { count = items.Count, items };
    }

    public async Task<object> LogFleetTelemetryAsync(FleetTelemetryDto dto)
    {
        var vin = dto.Vin.Trim().ToUpperInvariant();
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == vin)
            ?? throw new InvalidOperationException($"Không thấy xe {vin}.");
        if (dto.OdoKm < v.CurrentOdoKm)
            throw new InvalidOperationException($"ODO mới ({dto.OdoKm:N0} km) không được nhỏ hơn ODO hiện tại ({v.CurrentOdoKm:N0} km) — chặn tua công-tơ-mét.");

        v.CurrentOdoKm = dto.OdoKm;
        if (dto.BatterySohPct.HasValue) v.BatterySohPct = dto.BatterySohPct.Value;
        if (dto.NextInspectionDate.HasValue) v.InspectionExpiry = dto.NextInspectionDate.Value;
        if (!string.IsNullOrWhiteSpace(dto.PlateNo)) v.PlateNo = dto.PlateNo.Trim();

        var dueKm = dto.ServiceDueKm ?? ((dto.OdoKm / 5000 + 1) * 5000);
        var alert = "Normal";
        if (dto.NextInspectionDate.HasValue && dto.NextInspectionDate.Value.Date < DateTime.Today) alert = "Overdue";
        else if (dto.OdoKm >= dueKm - 500 || (dto.NextInspectionDate.HasValue && dto.NextInspectionDate.Value.Date <= DateTime.Today.AddDays(30))) alert = "DueSoon";

        var log = new FleetTelemetryLog
        {
            OrgId = Org,
            Vin = vin,
            DriverName = dto.DriverName?.Trim(),
            RouteName = dto.RouteName?.Trim(),
            OdoKm = dto.OdoKm,
            FuelOrKwh = dto.FuelOrKwh,
            BatterySohPct = dto.BatterySohPct,
            CostVnd = dto.CostVnd,
            LogType = string.IsNullOrWhiteSpace(dto.LogType) ? "OdoFuel" : dto.LogType.Trim(),
            ServiceDueKm = dueKm,
            NextInspectionDate = dto.NextInspectionDate ?? v.InspectionExpiry,
            PlateNo = dto.PlateNo?.Trim() ?? v.PlateNo,
            AlertStatus = alert,
            Note = dto.Note?.Trim(),
            LoggedAt = DateTime.Now
        };
        db.FleetTelemetryLogs.Add(log);
        db.Events.Add(new VehicleEvent
        {
            OrgId = Org,
            Vin = vin,
            Kind = $"Telemetry:{log.LogType}",
            Note = $"ODO {dto.OdoKm:N0} km · Chi phí {dto.CostVnd:N0} đ · {log.AlertStatus}",
            OdoKm = dto.OdoKm
        });
        await db.SaveChangesAsync();
        return log;
    }

    public async Task<object?> UpdateRegistrationInspectionAsync(string vin, RegInspectionDto dto)
    {
        vin = vin.Trim().ToUpperInvariant();
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == vin);
        if (v is null) return null;

        if (!string.IsNullOrWhiteSpace(dto.RegistrationTaxRef)) v.RegistrationTaxRef = dto.RegistrationTaxRef.Trim();
        if (!string.IsNullOrWhiteSpace(dto.PlateNo)) v.PlateNo = dto.PlateNo.Trim();
        if (dto.InspectionExpiry.HasValue) v.InspectionExpiry = dto.InspectionExpiry.Value;
        if (dto.InsuranceExpiry.HasValue) v.InsuranceExpiry = dto.InsuranceExpiry.Value;
        if (v.Status == VehicleStatus.Delivered && !string.IsNullOrWhiteSpace(v.PlateNo))
            v.LifecycleStage = "Registered";

        db.Events.Add(new VehicleEvent
        {
            OrgId = Org,
            Vin = vin,
            Kind = "ComplianceUpdated",
            Note = $"Biển số={v.PlateNo ?? "—"} · eTax={v.RegistrationTaxRef ?? "—"} · Hạn ĐK={v.InspectionExpiry?.ToString("dd/MM/yyyy") ?? "—"}",
            OdoKm = v.CurrentOdoKm
        });
        await db.SaveChangesAsync();
        return new { v.Vin, v.PlateNo, v.RegistrationTaxRef, v.InspectionExpiry, v.InsuranceExpiry, v.LifecycleStage };
    }

    public async Task<object> GetBiReportsOverviewAsync()
    {
        var now = DateTime.Now;
        var vehicles = await db.Vehicles.AsNoTracking().Where(v => v.OrgId == Org).ToListAsync();
        var claims = await db.Claims.AsNoTracking().Where(c => c.OrgId == Org).ToListAsync();
        var recalls = await db.Recalls.AsNoTracking().Where(r => r.OrgId == Org).ToListAsync();
        var vRecalls = await db.VehicleRecalls.AsNoTracking().Where(vr => vr.OrgId == Org).ToListAsync();
        var pdiRecords = await db.PdiRecords.AsNoTracking().Where(p => p.OrgId == Org).ToListAsync();
        var telemetry = await db.FleetTelemetryLogs.AsNoTracking().Where(t => t.OrgId == Org).ToListAsync();

        var unsold = vehicles.Where(v => v.Status != VehicleStatus.Delivered).Select(v =>
        {
            var days = Math.Max(0, (int)(now - (v.PortArrivalDate ?? v.CreatedAt)).TotalDays);
            var bucket = days <= 15 ? "0-15d" : days <= 30 ? "16-30d" : days <= 60 ? "31-60d" : ">60d";
            return new { v.Vin, v.Model, v.StorageCode, v.DealerCode, status = v.Status.ToString(), days, bucket, v.WholesalePrice };
        }).ToList();

        var agingByBucket = new[] { "0-15d", "16-30d", "31-60d", ">60d" }.Select(b => new
        {
            bucket = b,
            count = unsold.Count(x => x.bucket == b),
            capitalVnd = unsold.Where(x => x.bucket == b).Sum(x => x.WholesalePrice)
        }).ToList();

        var agingByYard = unsold.GroupBy(x => string.IsNullOrWhiteSpace(x.StorageCode) ? "Chưa gán kho" : x.StorageCode!)
            .Select(g => new
            {
                storageCode = g.Key,
                total = g.Count(),
                over60 = g.Count(x => x.days > 60),
                avgDays = Math.Round(g.Average(x => x.days), 1),
                capitalVnd = g.Sum(x => x.WholesalePrice)
            }).OrderByDescending(x => x.total).ToList();

        var over60Vehicles = unsold.Where(x => x.days > 60).OrderByDescending(x => x.days).ToList();

        var dealers = await db.Dealers.AsNoTracking().Where(d => d.OrgId == Org).ToListAsync();
        var orders = await db.DeliveryOrders.AsNoTracking().Where(o => o.OrgId == Org).ToListAsync();
        var transports = await db.TransportRequests.AsNoTracking().Where(t => t.OrgId == Org).ToListAsync();
        var dmgClaims = await db.TransitDamageClaims.AsNoTracking().Where(c => c.OrgId == Org).ToListAsync();
        var docReqs = await db.DocRequests.AsNoTracking().Where(d => d.OrgId == Org).ToListAsync();
        var reservations = await db.VehicleReservations.AsNoTracking().Where(r => r.OrgId == Org).ToListAsync();
        var maintSchedules = await db.MaintenanceSchedules.AsNoTracking().Where(m => m.OrgId == Org).ToListAsync();
        var batches = await db.WarrantySettlementBatches.AsNoTracking().Where(b => b.OrgId == Org).ToListAsync();

        // 1. Aging 5-bucket + Estimated depreciation & floorplan holding cost (~0.8%/month after 30 days)
        var agingDepreciation = new[] { "0-15d", "16-30d", "31-60d", "61-90d", ">90d" }.Select(b =>
        {
            var matches = unsold.Where(x =>
                b == "0-15d" ? x.days <= 15 :
                b == "16-30d" ? x.days is > 15 and <= 30 :
                b == "31-60d" ? x.days is > 30 and <= 60 :
                b == "61-90d" ? x.days is > 60 and <= 90 : x.days > 90).ToList();
            var cap = matches.Sum(x => x.WholesalePrice);
            var holdingCost = Math.Round(matches.Sum(x => x.WholesalePrice * 0.008m * Math.Max(0, x.days - 30) / 30m), 0);
            return new { bucket = b, count = matches.Count, capitalVnd = cap, holdingCostVnd = holdingCost };
        }).ToList();

        // 2. PDI Defect Pareto by severity & rework
        var pdiDefectPareto = pdiRecords
            .Where(p => p.FailedCount > 0)
            .GroupBy(p => string.IsNullOrWhiteSpace(p.ReworkStatus) ? "Open" : p.ReworkStatus)
            .Select(g => new { reworkStatus = g.Key, records = g.Count(), failedItems = g.Sum(x => x.FailedCount) })
            .ToList();

        // 3. Wholesale/Retail Revenue & Dealer AR Risk
        var deliveredVehicles = vehicles.Where(v => v.Status == VehicleStatus.Delivered).ToList();
        var dealerArRisk = dealers.Select(d =>
        {
            var utilPct = d.CreditLimitVnd > 0 ? Math.Round((double)(d.CurrentArVnd * 100m / d.CreditLimitVnd), 1) : 0;
            var risk = d.IsDeliveryBlocked ? "Blocked" : utilPct >= 90 ? "HighRisk" : utilPct >= 75 ? "Warning" : "Safe";
            return new
            {
                d.DealerCode,
                d.DealerName,
                d.DealerTier,
                d.CreditLimitVnd,
                d.CurrentArVnd,
                utilizationPct = utilPct,
                d.IsDeliveryBlocked,
                riskLevel = risk,
                deliveredCount = deliveredVehicles.Count(v => v.DealerCode == d.DealerCode)
            };
        }).OrderByDescending(x => x.utilizationPct).ToList();

        // 4. Logistics OTD & Damage Claims
        var completedTransports = transports.Where(t => t.Status == "Completed").ToList();
        var onTimeTransports = completedTransports.Count(t => !t.EstimatedArrival.HasValue || (t.CompletedAt ?? t.CreatedAt) <= t.EstimatedArrival.Value);
        var otdPct = completedTransports.Count > 0 ? Math.Round(onTimeTransports * 100.0 / completedTransports.Count, 1) : 100.0;
        var logisticsBi = transports.GroupBy(t => t.TransporterCode ?? "N/A").Select(g => new
        {
            transporterCode = g.Key,
            totalTrips = g.Count(),
            completed = g.Count(x => x.Status == "Completed"),
            inTransit = g.Count(x => x.Status == "InTransit"),
            settledFreightVnd = g.Where(x => x.FreightSettlementStatus == "Settled").Sum(x => x.FreightFeeVnd + x.TollFeeVnd),
            damageClaimsCount = dmgClaims.Count(dc => dc.TransporterCode == g.Key),
            carrierLiabilityVnd = dmgClaims.Where(dc => dc.TransporterCode == g.Key).Sum(dc => dc.CarrierLiabilityVnd)
        }).ToList();

        // 5. VN 2026 Compliance Radar (Registration & Inspection TT47/TT79)
        var complianceRadar = deliveredVehicles.Select(v =>
        {
            var daysToInsp = v.InspectionExpiry.HasValue ? (int)(v.InspectionExpiry.Value.Date - now.Date).TotalDays : 999;
            var daysToIns = v.InsuranceExpiry.HasValue ? (int)(v.InsuranceExpiry.Value.Date - now.Date).TotalDays : 999;
            var minDays = Math.Min(daysToInsp, daysToIns);
            var status = string.IsNullOrWhiteSpace(v.PlateNo) ? "NoPlate"
                : minDays < 0 ? "Overdue"
                : minDays <= 30 ? "Due30d"
                : minDays <= 60 ? "Due60d"
                : minDays <= 90 ? "Due90d" : "Compliant";
            return new { v.Vin, v.Model, v.PlateNo, v.OwnerName, v.InspectionExpiry, v.InsuranceExpiry, minDaysLeft = minDays, complianceStatus = status };
        }).Where(x => x.complianceStatus != "Compliant").OrderBy(x => x.minDaysLeft).ToList();

        // 6. Fleet TCO & EV Battery SOH%
        var fleetTco = vehicles.Where(v => v.Status == VehicleStatus.Delivered || v.FuelType == "BEV").Select(v =>
        {
            var logs = telemetry.Where(t => t.Vin == v.Vin).ToList();
            var totalCost = logs.Sum(t => t.CostVnd) + maintSchedules.Where(m => m.Vin == v.Vin && m.Status == "Completed").Sum(m => m.ActualCostVnd ?? 0m);
            var costPerKm = v.CurrentOdoKm > 0 ? Math.Round((double)(totalCost / v.CurrentOdoKm), 0) : 0;
            return new { v.Vin, v.Model, v.FuelType, v.PlateNo, v.CurrentOdoKm, v.BatterySohPct, totalOpCostVnd = totalCost, costPerKmVnd = costPerKm, logsCount = logs.Count };
        }).OrderByDescending(x => x.totalOpCostVnd).ToList();

        // 7. Warranty CPU & Dealer Anomaly
        var warrantyByDealer = claims.GroupBy(c => c.DealerCode).Select(g =>
        {
            var delivCount = Math.Max(1, deliveredVehicles.Count(v => v.DealerCode == g.Key));
            var approvedVnd = g.Where(c => c.Status is "Approved" or "Settled").Sum(c => c.PartsCost + c.LaborCost);
            return new
            {
                dealerCode = g.Key,
                claimsCount = g.Count(),
                approvedCount = g.Count(x => x.Status is "Approved" or "Settled"),
                rejectedCount = g.Count(x => x.Status == "Rejected"),
                pendingRma = g.Count(x => x.RequiresRma && x.RmaStatus != "ReceivedAtOem"),
                approvedVnd,
                cpuVnd = Math.Round((double)(approvedVnd / delivCount), 0)
            };
        }).OrderByDescending(x => x.approvedVnd).ToList();

        // 8. DocRequest SLA (>48h unshipped/unreceived)
        var docRequestSla = docReqs.Select(d =>
        {
            var hours = Math.Round((now - d.CreatedAt).TotalHours, 1);
            var breached = d.Status is "Requested" or "Approved" && hours > 48;
            return new { d.Code, d.Vin, d.DealerCode, d.DocType, d.Status, hoursElapsed = hours, slaBreached = breached };
        }).OrderByDescending(x => x.hoursElapsed).ToList();

        var reservationSummary = new
        {
            active = reservations.Count(r => r.Status == "Active"),
            converted = reservations.Count(r => r.Status == "Converted"),
            releasedOrExpired = reservations.Count(r => r.Status is "Released" or "Expired"),
            totalDepositActiveVnd = reservations.Where(r => r.Status == "Active").Sum(r => r.DepositVnd)
        };

        var pdiChecked = vehicles.Count(v => v.PdiStatus is "Passed" or "Failed");
        var pdiPassed = vehicles.Count(v => v.PdiStatus == "Passed");
        var pdiFailed = vehicles.Count(v => v.PdiStatus == "Failed");
        var pdiPending = vehicles.Count(v => v.PdiStatus == "Pending");
        var pdiRate = pdiChecked > 0 ? Math.Round(pdiPassed * 100.0 / pdiChecked, 1) : 100.0;

        var recallProgress = recalls.Select(r =>
        {
            var aff = vRecalls.Count(x => x.CampaignId == r.Id);
            var noti = vRecalls.Count(x => x.CampaignId == r.Id && x.NotifiedAt != null);
            var done = vRecalls.Count(x => x.CampaignId == r.Id && x.Status == "Done");
            return new
            {
                r.Code,
                r.Title,
                r.Severity,
                r.Status,
                affected = aff,
                notified = noti,
                completed = done,
                completionPct = aff > 0 ? Math.Round(done * 100.0 / aff, 1) : 100.0
            };
        }).ToList();

        var vinModelMap = vehicles.ToDictionary(v => v.Vin, v => v.Model);
        var warrantyByModel = claims.GroupBy(c => vinModelMap.TryGetValue(c.Vin, out var m) ? m : "Khác")
            .Select(g => new
            {
                model = g.Key,
                claimsCount = g.Count(),
                approvedCount = g.Count(x => x.Status is "Approved" or "Settled"),
                rejectedCount = g.Count(x => x.Status == "Rejected"),
                partsCost = g.Where(x => x.Status is "Approved" or "Settled").Sum(x => x.PartsCost),
                laborCost = g.Where(x => x.Status is "Approved" or "Settled").Sum(x => x.LaborCost),
                totalApprovedVnd = g.Where(x => x.Status is "Approved" or "Settled").Sum(x => x.PartsCost + x.LaborCost)
            }).OrderByDescending(x => x.totalApprovedVnd).ToList();

        var warrantyByFault = claims.GroupBy(c => string.IsNullOrWhiteSpace(c.ComponentGroup) ? "Basic" : c.ComponentGroup!)
            .Select(g => new
            {
                faultGroup = g.Key,
                count = g.Count(),
                totalCostVnd = g.Sum(x => x.PartsCost + x.LaborCost)
            }).OrderByDescending(x => x.totalCostVnd).ToList();

        return new
        {
            kpis = new
            {
                totalVehicles = vehicles.Count,
                unsoldVehicles = unsold.Count,
                over60DaysCount = over60Vehicles.Count,
                capitalLockedVnd = unsold.Sum(x => x.WholesalePrice),
                pdiPassRatePct = pdiRate,
                pdiPassed,
                pdiFailed,
                pdiPending,
                pdiRecordsCount = pdiRecords.Count,
                recallAffectedTotal = vRecalls.Count,
                recallCompletedTotal = vRecalls.Count(x => x.Status == "Done"),
                recallCompletionPct = vRecalls.Count > 0 ? Math.Round(vRecalls.Count(x => x.Status == "Done") * 100.0 / vRecalls.Count, 1) : 100.0,
                warrantyTotalClaims = claims.Count,
                warrantyApprovedVnd = claims.Where(c => c.Status is "Approved" or "Settled").Sum(c => c.PartsCost + c.LaborCost),
                fleetTelemetryCount = telemetry.Count,
                fleetAlertsCount = telemetry.Count(t => t.AlertStatus is "DueSoon" or "Overdue"),
                wholesaleRevenueVnd = orders.Where(o => o.Status != "Cancelled").Sum(o => o.TotalValueVnd),
                complianceAlertsCount = complianceRadar.Count,
                logisticsOtdPct = otdPct,
                damageClaimsOpenCount = dmgClaims.Count(c => c.Status is "Pending" or "Approved"),
                docSlaBreachedCount = docRequestSla.Count(d => d.slaBreached),
                activeReservationsCount = reservationSummary.active,
                settlementBatchesCount = batches.Count
            },
            agingByBucket,
            agingDepreciation,
            agingByYard,
            over60Vehicles,
            recallProgress,
            warrantyByModel,
            warrantyByFault,
            warrantyByDealer,
            pdiDefectPareto,
            dealerArRisk,
            logisticsBi,
            complianceRadar,
            fleetTco,
            docRequestSla,
            reservationSummary
        };
    }

    // ===== WAVE 2-3: RESERVATIONS, DAMAGE CLAIMS, SETTLEMENT BATCHES, COMPLIANCE TT79/TT47, TT78 XML, FLEET =====

    public async Task<string> NextAtomicNoAsync(string prefix)
    {
        var ym = int.Parse(DateTime.Now.ToString("yyMM"));
        var seq = await db.DocumentSequences.FirstOrDefaultAsync(x => x.OrgId == Org && x.DocPrefix == prefix && x.YearMonth == ym);
        if (seq is null)
        {
            seq = new DocumentSequence { OrgId = Org, DocPrefix = prefix, YearMonth = ym, LastNumber = 0 };
            db.DocumentSequences.Add(seq);
        }
        seq.LastNumber++;
        await db.SaveChangesAsync();
        return $"{prefix}{ym}{seq.LastNumber:D4}";
    }

    public async Task<object> ListReservationsAsync(string? status, string? dealer)
    {
        var q = db.VehicleReservations.AsNoTracking().Where(r => r.OrgId == Org);
        if (!string.IsNullOrWhiteSpace(status)) q = q.Where(r => r.Status == status.Trim());
        if (!string.IsNullOrWhiteSpace(dealer)) q = q.Where(r => r.DealerCode == dealer.Trim());
        var items = await q.OrderByDescending(r => r.ReservedAt).Take(300).ToListAsync();
        return new { count = items.Count, items };
    }

    public async Task<object> CreateReservationAsync(CreateReservationDto dto)
    {
        var vin = dto.Vin.Trim().ToUpperInvariant();
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == vin)
            ?? throw new InvalidOperationException($"Không tìm thấy xe {vin}.");
        if (v.Status != VehicleStatus.InStock)
            throw new InvalidOperationException($"Xe {vin} đang ở trạng thái {v.Status}, chỉ được giữ chỗ xe đang InStock.");
        if (await db.VehicleReservations.AnyAsync(r => r.OrgId == Org && r.Vin == vin && r.Status == "Active" && r.ExpiresAt > DateTime.Now))
            throw new InvalidOperationException($"Xe {vin} đang có phiếu giữ chỗ Active khác.");

        if (dto.DepositVnd < 0) throw new InvalidOperationException("Tiền cọc không được âm.");
        var res = new VehicleReservation
        {
            OrgId = Org,
            ReservationNo = await NextAtomicNoAsync("RES"),
            Vin = vin,
            DealerCode = dto.DealerCode.Trim(),
            CustomerName = dto.CustomerName.Trim(),
            CustomerPhone = dto.CustomerPhone?.Trim(),
            DepositVnd = dto.DepositVnd,
            ReservedAt = DateTime.Now,
            ExpiresAt = DateTime.Now.AddDays(Math.Clamp(dto.HoldDays, 1, 30)),
            Status = "Active",
            Note = dto.Note?.Trim()
        };
        db.VehicleReservations.Add(res);
        db.Events.Add(new VehicleEvent { OrgId = Org, Vin = vin, Kind = "Reserved", Note = $"{res.ReservationNo}: ĐL {res.DealerCode} · KH {res.CustomerName} · Cọc {res.DepositVnd:N0} đ", SourceDocNo = res.ReservationNo });
        await db.SaveChangesAsync();
        return res;
    }

    public async Task<object?> ReleaseReservationAsync(string resNo, string action = "release")
    {
        var no = resNo.Trim().ToUpperInvariant();
        var res = await db.VehicleReservations.FirstOrDefaultAsync(r => r.OrgId == Org && r.ReservationNo == no);
        if (res is null || res.Status != "Active") return null;
        res.Status = string.Equals(action, "expire", StringComparison.OrdinalIgnoreCase) ? "Expired" : "Released";
        db.Events.Add(new VehicleEvent { OrgId = Org, Vin = res.Vin, Kind = "ReservationReleased", Note = $"{no} -> {res.Status}", SourceDocNo = no });
        await db.SaveChangesAsync();
        return res;
    }

    public async Task<object> ListDamageClaimsAsync(string? status)
    {
        var q = db.TransitDamageClaims.AsNoTracking().Where(x => x.OrgId == Org);
        if (!string.IsNullOrWhiteSpace(status)) q = q.Where(x => x.Status == status.Trim());
        var items = await q.OrderByDescending(x => x.CreatedAt).Take(300).ToListAsync();
        return new { count = items.Count, items };
    }

    public async Task<object> CreateDamageClaimAsync(CreateDamageClaimDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Vin)
            || string.IsNullOrWhiteSpace(dto.DlvMnNo)
            || string.IsNullOrWhiteSpace(dto.DealerCode)
            || string.IsNullOrWhiteSpace(dto.Description))
            throw new InvalidOperationException("Cần nhập đầy đủ Vin, DlvMnNo, DealerCode và Description.");
        var vin = dto.Vin.Trim().ToUpperInvariant();
        if (!await db.Vehicles.AnyAsync(v => v.OrgId == Org && v.Vin == vin))
            throw new InvalidOperationException($"Không tìm thấy VIN {vin}.");
        var claim = new TransitDamageClaim
        {
            OrgId = Org,
            ClaimNo = await NextAtomicNoAsync("DMG"),
            DlvMnNo = dto.DlvMnNo.Trim(),
            TransportReqNo = dto.TransportReqNo?.Trim(),
            Vin = vin,
            DealerCode = dto.DealerCode.Trim(),
            TransporterCode = dto.TransporterCode?.Trim(),
            DamageType = string.IsNullOrWhiteSpace(dto.DamageType) ? "MinorScratch" : dto.DamageType.Trim(),
            Description = dto.Description.Trim(),
            RepairEstimateVnd = dto.RepairEstimateVnd,
            CarrierLiabilityVnd = dto.CarrierLiabilityVnd,
            Status = "Pending",
            ResolvedBy = dto.ResolvedBy?.Trim() ?? "Giám định Giao nhận"
        };
        db.TransitDamageClaims.Add(claim);
        db.Events.Add(new VehicleEvent { OrgId = Org, Vin = vin, Kind = "TransitDamage", Note = $"{claim.ClaimNo}: {claim.DamageType} — Bồi thường {claim.CarrierLiabilityVnd:N0} đ", SourceDocNo = claim.ClaimNo });
        await db.SaveChangesAsync();
        return claim;
    }

    public async Task<object?> TransitionDamageClaimAsync(string claimNo, string action, string? resolvedBy)
    {
        var no = claimNo.Trim().ToUpperInvariant();
        var claim = await db.TransitDamageClaims.FirstOrDefaultAsync(x => x.OrgId == Org && x.ClaimNo == no);
        if (claim is null) return null;

        switch (action.ToLowerInvariant())
        {
            case "approve" when claim.Status == "Pending":
                claim.Status = "Approved";
                if (!string.IsNullOrWhiteSpace(resolvedBy)) claim.ResolvedBy = resolvedBy.Trim();
                break;
            case "settle" when claim.Status is "Pending" or "Approved":
                claim.Status = "Settled";
                claim.SettledAt = DateTime.Now;
                if (!string.IsNullOrWhiteSpace(resolvedBy)) claim.ResolvedBy = resolvedBy.Trim();
                break;
            case "reject" when claim.Status == "Pending":
                claim.Status = "Rejected";
                break;
            default:
                return null;
        }
        db.Events.Add(new VehicleEvent { OrgId = Org, Vin = claim.Vin, Kind = $"TransitDamage:{claim.Status}", Note = $"{no} -> {claim.Status}", SourceDocNo = no });
        await db.SaveChangesAsync();
        return claim;
    }

    public async Task<object> ListSettlementBatchesAsync(string? dealer)
    {
        var q = db.WarrantySettlementBatches.AsNoTracking().Where(b => b.OrgId == Org);
        if (!string.IsNullOrWhiteSpace(dealer)) q = q.Where(b => b.DealerCode == dealer.Trim());
        var items = await q.OrderByDescending(b => b.CreatedAt).Take(200).ToListAsync();
        return new { count = items.Count, items };
    }

    public async Task<object> CreateSettlementBatchAsync(CreateSettlementBatchDto dto)
    {
        var dc = dto.DealerCode.Trim();
        var readyClaims = await db.Claims.Where(c => c.OrgId == Org && c.DealerCode == dc && c.Status == "Approved" && (!c.RequiresRma || c.RmaStatus == "ReceivedAtOem") && string.IsNullOrEmpty(c.SettlementBatchNo)).ToListAsync();
        if (readyClaims.Count == 0)
            throw new InvalidOperationException($"Đại lý {dc} không có Claim bảo hành Approved & đủ RMA nào chưa quyết toán.");

        var batchNo = await NextAtomicNoAsync("WSB");
        var batch = new WarrantySettlementBatch
        {
            OrgId = Org,
            BatchNo = batchNo,
            DealerCode = dc,
            PeriodMonth = string.IsNullOrWhiteSpace(dto.PeriodMonth) ? DateTime.Now.ToString("yyyy-MM") : dto.PeriodMonth.Trim(),
            ClaimCount = readyClaims.Count,
            TotalPartsVnd = readyClaims.Sum(c => c.PartsCost),
            TotalLaborVnd = readyClaims.Sum(c => c.LaborCost),
            TotalApprovedVnd = readyClaims.Sum(c => c.PartsCost + c.LaborCost),
            CreditMemoNo = $"CM-{batchNo}",
            Status = "Open"
        };
        db.WarrantySettlementBatches.Add(batch);
        foreach (var c in readyClaims) c.SettlementBatchNo = batchNo;
        await db.SaveChangesAsync();
        return batch;
    }

    public async Task<object?> SettleBatchAsync(string batchNo)
    {
        var no = batchNo.Trim().ToUpperInvariant();
        var batch = await db.WarrantySettlementBatches.FirstOrDefaultAsync(b => b.OrgId == Org && b.BatchNo == no);
        if (batch is null || batch.Status == "Settled") return null;

        var claims = await db.Claims.Where(c => c.OrgId == Org && c.SettlementBatchNo == no).ToListAsync();
        var now = DateTime.Now;
        foreach (var c in claims)
        {
            c.Status = "Settled";
            c.SettledAt = now;
            db.Events.Add(new VehicleEvent { OrgId = Org, Vin = c.Vin, Kind = "WarrantySettled", Note = $"Quyết toán theo bảng kê {no} ({c.ClaimNo})", SourceDocNo = no });
        }
        batch.Status = "Settled";
        batch.SettledAt = now;
        await db.SaveChangesAsync();
        return batch;
    }

    public async Task<object> ListComplianceDossiersAsync(string? vin)
    {
        var q = db.VehicleOwnerHistories.AsNoTracking().Where(x => x.OrgId == Org);
        if (!string.IsNullOrWhiteSpace(vin)) { var vv = vin.Trim().ToUpperInvariant(); q = q.Where(x => x.Vin == vv); }
        var histories = await q.OrderByDescending(x => x.AcquiredAt).Take(300).ToListAsync();
        var vehicles = await db.Vehicles.AsNoTracking().Where(v => v.OrgId == Org).OrderByDescending(v => v.Id).Take(300)
            .Select(v => new { v.Vin, v.Model, v.PlateNo, v.OwnerName, v.OwnerPhone, v.RegistrationTaxRef, v.InspectionExpiry, v.InsuranceExpiry, v.WarrantyEnd, status = v.Status.ToString(), v.LifecycleStage })
            .ToListAsync();
        return new { histories, vehicles };
    }

    public async Task<object?> TransferOwnershipComplianceAsync(string vin, OwnershipTransferComplianceDto dto)
    {
        vin = vin.Trim().ToUpperInvariant();
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == vin);
        if (v is null || v.Status != VehicleStatus.Delivered) return null;

        var now = DateTime.Now;
        // Close existing active owner history (TT79/2024: non-auction plates are revoked & held 5 years for old owner)
        var oldPlate = v.PlateNo;
        if (!string.IsNullOrWhiteSpace(v.OwnerName))
        {
            var prevActive = await db.VehicleOwnerHistories.FirstOrDefaultAsync(h => h.OrgId == Org && h.Vin == vin && h.TransferredAt == null);
            if (prevActive != null)
            {
                prevActive.TransferredAt = now;
                prevActive.PlateStatus = dto.IsAuctionPlate ? "AuctionTransferred" : "RevokedHeld5Years";
                prevActive.IsAuctionPlate = dto.IsAuctionPlate;
            }
            else
            {
                db.VehicleOwnerHistories.Add(new VehicleOwnerHistory
                {
                    OrgId = Org,
                    Vin = vin,
                    OwnerName = v.OwnerName,
                    OwnerPhone = v.OwnerPhone,
                    OwnerType = "Personal",
                    PlateNo = oldPlate,
                    PlateStatus = dto.IsAuctionPlate ? "AuctionTransferred" : "RevokedHeld5Years",
                    IsAuctionPlate = dto.IsAuctionPlate,
                    AcquiredAt = v.DeliveredAt ?? v.CreatedAt,
                    TransferredAt = now,
                    Note = dto.IsAuctionPlate ? "Biển đấu giá đi kèm xe" : "Thu hồi biển định danh giữ 5 năm cho chủ cũ theo TT79/2024"
                });
            }
        }

        var nextPlate = !string.IsNullOrWhiteSpace(dto.NewPlateNo) ? dto.NewPlateNo.Trim().ToUpperInvariant() : (dto.IsAuctionPlate ? oldPlate : null);
        db.VehicleOwnerHistories.Add(new VehicleOwnerHistory
        {
            OrgId = Org,
            Vin = vin,
            OwnerName = dto.NewOwnerName.Trim(),
            OwnerPhone = dto.NewOwnerPhone?.Trim(),
            IdentityOrTaxNo = dto.NewOwnerIdentityOrTaxNo?.Trim(),
            OwnerType = dto.OwnerType,
            PlateNo = nextPlate,
            PlateStatus = string.IsNullOrWhiteSpace(nextPlate) ? "Pending" : "Active",
            IsAuctionPlate = dto.IsAuctionPlate,
            AcquiredAt = now,
            Note = dto.Note?.Trim() ?? "Sang tên tuân thủ TT79/2024 (giữ nguyên bảo hành)"
        });

        var oldOwner = v.OwnerName;
        v.OwnerName = dto.NewOwnerName.Trim();
        v.OwnerPhone = dto.NewOwnerPhone?.Trim() ?? v.OwnerPhone;
        v.PlateNo = nextPlate;
        if (!string.IsNullOrWhiteSpace(dto.RegistrationTaxRef)) v.RegistrationTaxRef = dto.RegistrationTaxRef.Trim();
        if (dto.InspectionExpiry.HasValue) v.InspectionExpiry = dto.InspectionExpiry.Value;
        if (dto.InsuranceExpiry.HasValue) v.InsuranceExpiry = dto.InsuranceExpiry.Value;
        v.LifecycleStage = "Registered";

        db.Events.Add(new VehicleEvent
        {
            OrgId = Org,
            Vin = vin,
            Kind = "OwnershipTransferTT79",
            Note = $"Sang tên {oldOwner ?? "Chủ cũ"} -> {v.OwnerName} · Biển mới: {v.PlateNo ?? "Chờ cấp"} · Biển cũ {(dto.IsAuctionPlate ? "giữ theo xe (đấu giá)" : "thu hồi 5 năm")}",
            OdoKm = v.CurrentOdoKm
        });
        await db.SaveChangesAsync();
        return new { v.Vin, previousOwner = oldOwner, newOwner = v.OwnerName, previousPlate = oldPlate, newPlate = v.PlateNo, v.WarrantyEnd, platePolicy = dto.IsAuctionPlate ? "AuctionTransferred" : "RevokedHeld5Years" };
    }

    public async Task<object> ListTaxInvoicesAsync()
    {
        var items = await db.TaxInvoiceIntents.AsNoTracking().Where(x => x.OrgId == Org).OrderByDescending(x => x.CreatedAt).Take(200).ToListAsync();
        return new { count = items.Count, items };
    }

    public async Task<object> GenerateTt78XmlAsync(GenerateTt78InvoiceDto dto)
    {
        var refType = string.IsNullOrWhiteSpace(dto.RefType) ? "DeliveryOrder" : dto.RefType.Trim();
        var refNo = dto.RefNo.Trim();
        var existing = await db.TaxInvoiceIntents.FirstOrDefaultAsync(x => x.OrgId == Org && x.RefType == refType && x.RefNo == refNo);
        if (existing != null) return existing;

        string dealerCode = "VN001";
        decimal net = 0m;
        if (refType == "WarrantySettlement")
        {
            var batch = await db.WarrantySettlementBatches.FirstOrDefaultAsync(b => b.OrgId == Org && b.BatchNo == refNo)
                ?? throw new InvalidOperationException($"Không tìm thấy bảng kê quyết toán {refNo}.");
            dealerCode = batch.DealerCode;
            net = batch.TotalApprovedVnd;
        }
        else
        {
            var ord = await db.DeliveryOrders.FirstOrDefaultAsync(o => o.OrgId == Org && o.DoNo == refNo)
                ?? throw new InvalidOperationException($"Không tìm thấy lệnh giao xe {refNo}.");
            dealerCode = ord.DealerCode;
            if (ord.TotalValueVnd > 0) net = ord.TotalValueVnd;
            else
            {
                var vins = await db.DeliveryOrderLines.Where(l => l.OrgId == Org && l.DeliveryOrderId == ord.Id).Select(l => l.Vin).ToListAsync();
                net = await db.Vehicles.Where(v => v.OrgId == Org && vins.Contains(v.Vin)).SumAsync(v => v.WholesalePrice > 0 ? v.WholesalePrice : 500_000_000m);
            }
        }

        var dealer = await db.Dealers.AsNoTracking().FirstOrDefaultAsync(d => d.OrgId == Org && d.DealerCode == dealerCode);
        var buyerName = dealer?.DealerName ?? $"Đại lý {dealerCode}";
        var buyerTax = string.IsNullOrWhiteSpace(dealer?.TaxCode) ? "0100000001" : dealer.TaxCode;
        var buyerAddr = string.IsNullOrWhiteSpace(dealer?.Address) ? "Việt Nam" : dealer.Address;
        var vatRate = 10;
        var vat = Math.Round(net * vatRate / 100m, 0);
        var total = net + vat;
        var words = AmountToWordsVi((long)Math.Round(total, 0));
        var invNo = await NextAtomicNoAsync("HD");
        var xml = $"""
<?xml version="1.0" encoding="utf-8"?>
<HDon>
  <DLHDon>
    <TTChung>
      <PBan>2.1.0</PBan>
      <THDon>Hóa đơn giá trị gia tăng</THDon>
      <KHMSHDon>1</KHMSHDon>
      <KHHDon>C26TMV</KHHDon>
      <SHDon>{invNo}</SHDon>
      <NLap>{DateTime.Now:yyyy-MM-dd}</NLap>
      <DVTTe>VND</DVTTe>
      <TGia>1</TGia>
    </TTChung>
    <NDHDon>
      <NBan><Ten>Trung tâm Phân phối Xe MiniVehicle</Ten><MST>0109998888</MST><DChi>Ninh Bình &amp; Hà Nội</DChi></NBan>
      <NMua><Ten>{System.Security.SecurityElement.Escape(buyerName)}</Ten><MST>{buyerTax}</MST><DChi>{System.Security.SecurityElement.Escape(buyerAddr)}</DChi></NMua>
      <DSHHDVu><HHDVu><STT>1</STT><THHDVu>{System.Security.SecurityElement.Escape($"{refType} {refNo}")}</THHDVu><DVTinh>Lô/Xe</DVTinh><SLuong>1</SLuong><DGia>{net:0}</DGia><TSuat>10%</TSuat><ThTien>{net:0}</ThTien></HHDVu></DSHHDVu>
      <TToan><TgTCThue>{net:0}</TgTCThue><TgTThue>{vat:0}</TgTThue><TgTTTBSo>{total:0}</TgTTTBSo><TgTTTBChu>{words}</TgTTTBChu></TToan>
    </NDHDon>
  </DLHDon>
</HDon>
""";
        var intent = new TaxInvoiceIntent
        {
            OrgId = Org,
            InvoiceNo = invNo,
            RefType = refType,
            RefNo = refNo,
            DealerCode = dealerCode,
            BuyerName = buyerName,
            BuyerTaxCode = buyerTax,
            BuyerAddress = buyerAddr,
            NetAmountVnd = net,
            VatRatePct = vatRate,
            VatAmountVnd = vat,
            TotalAmountVnd = total,
            AmountInWordsVi = words,
            XmlPayload = xml,
            HiloStatus = "Draft"
        };
        db.TaxInvoiceIntents.Add(intent);
        if (refType == "WarrantySettlement")
        {
            var batch = await db.WarrantySettlementBatches.FirstOrDefaultAsync(b => b.OrgId == Org && b.BatchNo == refNo);
            if (batch != null) batch.TaxInvoiceNo = invNo;
        }
        await db.SaveChangesAsync();
        return intent;
    }

    public async Task<object?> SubmitHiloInvoiceAsync(string invoiceNo)
    {
        var no = invoiceNo.Trim().ToUpperInvariant();
        var inv = await db.TaxInvoiceIntents.FirstOrDefaultAsync(x => x.OrgId == Org && x.InvoiceNo == no);
        if (inv is null) return null;
        // shortcut: app chưa có cổng TVAN, không tự sinh mã cơ quan thuế; khi nối cổng thật thì ghi mã cổng trả về.
        throw new InvalidOperationException($"Chưa nối cổng hóa đơn điện tử nên hóa đơn {inv.InvoiceNo} chưa được ký số và chưa gửi cơ quan thuế. Tải file XML và phát hành trên phần mềm hóa đơn của bạn.");
    }

    public async Task<object> ListFleetAssignmentsAsync(string? fleetCode, string? status)
    {
        var q = db.FleetAssignments.AsNoTracking().Where(x => x.OrgId == Org);
        if (!string.IsNullOrWhiteSpace(fleetCode)) q = q.Where(x => x.FleetCode == fleetCode.Trim());
        if (!string.IsNullOrWhiteSpace(status)) q = q.Where(x => x.Status == status.Trim());
        var items = await q.OrderByDescending(x => x.AssignedAt).Take(200).ToListAsync();
        return new { count = items.Count, items };
    }

    public async Task<object> CreateFleetAssignmentAsync(CreateFleetAssignmentDto dto)
    {
        var vin = dto.Vin.Trim().ToUpperInvariant();
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == vin)
            ?? throw new InvalidOperationException($"Không tìm thấy xe {vin}.");
        var assign = new FleetAssignment
        {
            OrgId = Org,
            AssignmentNo = await NextAtomicNoAsync("FA"),
            FleetCode = dto.FleetCode.Trim(),
            Vin = vin,
            DriverName = dto.DriverName.Trim(),
            DriverPhone = dto.DriverPhone?.Trim(),
            RouteName = dto.RouteName?.Trim(),
            StartOdoKm = dto.StartOdoKm ?? v.CurrentOdoKm,
            CurrentOdoKm = dto.StartOdoKm ?? v.CurrentOdoKm,
            Status = "Active",
            Note = dto.Note?.Trim()
        };
        db.FleetAssignments.Add(assign);
        db.Events.Add(new VehicleEvent { OrgId = Org, Vin = vin, Kind = "FleetAssigned", Note = $"{assign.AssignmentNo}: Đội {assign.FleetCode} · Tài xế {assign.DriverName}", SourceDocNo = assign.AssignmentNo });
        await db.SaveChangesAsync();
        return assign;
    }

    public async Task<object?> CompleteFleetAssignmentAsync(string assignmentNo, CompleteFleetAssignmentDto dto)
    {
        var no = assignmentNo.Trim().ToUpperInvariant();
        var assign = await db.FleetAssignments.FirstOrDefaultAsync(x => x.OrgId == Org && x.AssignmentNo == no);
        if (assign is null || assign.Status != "Active") return null;
        if (dto.CurrentOdoKm < assign.StartOdoKm)
            throw new InvalidOperationException("ODO trả xe không được nhỏ hơn ODO giao xe.");
        assign.CurrentOdoKm = dto.CurrentOdoKm;
        assign.ReturnedAt = DateTime.Now;
        assign.Status = "Completed";
        if (!string.IsNullOrWhiteSpace(dto.Note)) assign.Note = dto.Note.Trim();
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == assign.Vin);
        if (v != null && dto.CurrentOdoKm > v.CurrentOdoKm) v.CurrentOdoKm = dto.CurrentOdoKm;
        await db.SaveChangesAsync();
        return assign;
    }

    public async Task<object> ListMaintenanceSchedulesAsync(string? vin, string? status)
    {
        var q = db.MaintenanceSchedules.AsNoTracking().Where(x => x.OrgId == Org);
        if (!string.IsNullOrWhiteSpace(vin)) { var vv = vin.Trim().ToUpperInvariant(); q = q.Where(x => x.Vin == vv); }
        if (!string.IsNullOrWhiteSpace(status)) q = q.Where(x => x.Status == status.Trim());
        var items = await q.OrderBy(x => x.TargetDate).Take(200).ToListAsync();
        return new { count = items.Count, items };
    }

    public async Task<object> CreateMaintenanceScheduleAsync(CreateMaintenanceScheduleDto dto)
    {
        var vin = dto.Vin.Trim().ToUpperInvariant();
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == vin)
            ?? throw new InvalidOperationException($"Không tìm thấy xe {vin}.");
        var plan = await db.MaintenancePlans.AsNoTracking().FirstOrDefaultAsync(p => p.OrgId == Org && p.PlanCode == dto.PlanCode.Trim());
        var targetOdo = dto.TargetOdoKm ?? (v.CurrentOdoKm + (plan?.IntervalKm ?? 5000));
        var targetDate = dto.TargetDate ?? DateTime.Today.AddMonths(plan?.IntervalMonths ?? 6);
        var status = targetDate.Date < DateTime.Today || v.CurrentOdoKm > targetOdo ? "Overdue"
            : (targetDate.Date <= DateTime.Today.AddDays(30) || targetOdo - v.CurrentOdoKm <= 500 ? "DueSoon" : "Scheduled");

        var sched = new MaintenanceSchedule
        {
            OrgId = Org,
            ScheduleNo = await NextAtomicNoAsync("MS"),
            Vin = vin,
            PlanCode = dto.PlanCode.Trim(),
            ServicePackageName = plan?.ServicePackageName ?? $"Bảo dưỡng định kỳ {dto.PlanCode}",
            TargetOdoKm = targetOdo,
            TargetDate = targetDate,
            EstimatedCostVnd = plan?.EstimatedCostVnd ?? 1_800_000m,
            Status = status,
            Note = dto.Note?.Trim()
        };
        db.MaintenanceSchedules.Add(sched);
        await db.SaveChangesAsync();
        return sched;
    }

    public async Task<object?> CompleteMaintenanceScheduleAsync(string scheduleNo, CompleteMaintenanceScheduleDto dto)
    {
        var no = scheduleNo.Trim().ToUpperInvariant();
        var sched = await db.MaintenanceSchedules.FirstOrDefaultAsync(x => x.OrgId == Org && x.ScheduleNo == no);
        if (sched is null || sched.Status == "Completed") return null;
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == sched.Vin);
        if (v != null && dto.ActualOdoKm < v.CurrentOdoKm)
            throw new InvalidOperationException("ODO bảo dưỡng không được nhỏ hơn ODO hiện tại của xe.");

        sched.ActualOdoKm = dto.ActualOdoKm;
        sched.ActualCostVnd = dto.ActualCostVnd ?? sched.EstimatedCostVnd;
        sched.CompletedAt = DateTime.Now;
        sched.Status = "Completed";
        if (!string.IsNullOrWhiteSpace(dto.Note)) sched.Note = dto.Note.Trim();
        if (v != null)
        {
            v.CurrentOdoKm = dto.ActualOdoKm;
            if (v.Status == VehicleStatus.Delivered) v.LifecycleStage = "InService";
        }
        db.Events.Add(new VehicleEvent { OrgId = Org, Vin = sched.Vin, Kind = "MaintenanceCompleted", Note = $"{no}: {sched.ServicePackageName} (ODO {dto.ActualOdoKm:N0} km)", OdoKm = dto.ActualOdoKm, SourceDocNo = no });
        await db.SaveChangesAsync();
        return sched;
    }

    public static string AmountToWordsVi(long amount)
    {
        if (amount <= 0) return "Không đồng.";
        string[] digits = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
        string[] units = ["", " nghìn", " triệu", " tỷ", " nghìn tỷ"];
        var groups = new List<int>();
        var n = amount;
        while (n > 0) { groups.Add((int)(n % 1000)); n /= 1000; }

        static string ReadThree(int num, bool showZeroHundred, string[] d)
        {
            int h = num / 100, t = (num % 100) / 10, u = num % 10;
            var parts = new List<string>();
            if (h > 0 || showZeroHundred) parts.Add($"{d[h]} trăm");
            if (t > 1) parts.Add($"{d[t]} mươi");
            else if (t == 1) parts.Add("mười");
            else if (u > 0 && (h > 0 || showZeroHundred)) parts.Add("linh");
            if (u == 1 && t > 1) parts.Add("mốt");
            else if (u == 5 && t >= 1) parts.Add("lăm");
            else if (u == 4 && t > 1) parts.Add("tư");
            else if (u > 0) parts.Add(d[u]);
            return string.Join(" ", parts);
        }

        var sb = new List<string>();
        for (var i = groups.Count - 1; i >= 0; i--)
        {
            if (groups[i] == 0) continue;
            var str = ReadThree(groups[i], i < groups.Count - 1, digits);
            sb.Add($"{str}{units[i]}");
        }
        var res = string.Join(" ", sb).Trim();
        return char.ToUpper(res[0]) + res[1..] + " đồng chẵn.";
    }
}
