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

    public async Task<object?> TransitionLifecycleAsync(string vin, LifecycleTransitionDto dto)
    {
        vin = vin.Trim().ToUpperInvariant();
        var v = await db.Vehicles.FirstOrDefaultAsync(x => x.OrgId == Org && x.Vin == vin);
        if (v is null) return null;

        var target = dto.TargetStage.Trim();
        if (!LifecycleOrder.Contains(target, StringComparer.OrdinalIgnoreCase))
            throw new InvalidOperationException($"Giai đoạn vòng đời không hợp lệ: {target}");

        var canonical = LifecycleOrder.First(s => string.Equals(s, target, StringComparison.OrdinalIgnoreCase));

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
                fleetAlertsCount = telemetry.Count(t => t.AlertStatus is "DueSoon" or "Overdue")
            },
            agingByBucket,
            agingByYard,
            over60Vehicles,
            recallProgress,
            warrantyByModel,
            warrantyByFault
        };
    }
}
