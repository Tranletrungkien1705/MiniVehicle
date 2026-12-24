using System.Collections.Concurrent;
using System.Data.Common;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.Data.Sqlite;
using MiniVehicle.Data;
using Npgsql;

namespace MiniVehicle.Endpoints;

public static class DigitalPdiEndpoints
{
    private static readonly ConcurrentDictionary<string, byte> InitializedConnections = new(StringComparer.OrdinalIgnoreCase);
    private static readonly SemaphoreSlim InitGate = new(1, 1);

    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = false
    };

    private sealed record ZoneDefinition(string Code, string Name, bool Mandatory);

    private static readonly ZoneDefinition[] StandardZones =
    [
        new("Z1_EXTERIOR", "Ngoại thất", true),
        new("Z2_INTERIOR", "Nội thất", true),
        new("Z3_ENGINE_BAY", "Khoang máy", true),
        new("Z4_ELECTRIC_ADAS", "Hệ thống điện/ADAS", true),
        new("Z5_TIRES_BRAKES", "Lốp/Phanh", true),
        new("Z6_VIN_ENGINE_MATCH", "Khớp số khung/số máy", true),
        new("Z7_PHOTO_360", "Ảnh chứng từ 360°", true),
        new("Z8_ROAD_TEST", "Test lái", true),
    ];

    public sealed record RecordCheckRequest(
        string ZoneCode,
        string Status,
        string? PhotoNote,
        string? DefectNote,
        string? CheckedBy);

    public sealed record ReleaseDeliveryRequest(
        string? ReleasedBy,
        string? HandoverNote);

    public sealed record BatchReleaseRequest(
        List<long> Ids,
        string? ReleasedBy,
        string? HandoverNote);

    private sealed class AuditDiffEntry
    {
        public string Id { get; set; } = Guid.NewGuid().ToString("N")[..10];
        public string ActionLabel { get; set; } = "Cập nhật PDI 360°";
        public string Actor { get; set; } = "KTV PDI";
        public string ActorRole { get; set; } = "KCS Xưởng PDI";
        public string Timestamp { get; set; } = DateTime.UtcNow.ToString("O");
        public string Note { get; set; } = "";
        public Dictionary<string, object?> Before { get; set; } = new();
        public Dictionary<string, object?> After { get; set; } = new();
    }

    private sealed class PdiZoneRow
    {
        public long Id { get; set; }
        public long InspectionId { get; set; }
        public string ZoneCode { get; set; } = "";
        public string ZoneName { get; set; } = "";
        public bool IsMandatory { get; set; } = true;
        public string Status { get; set; } = "Pending";
        public string PhotoNote { get; set; } = "";
        public string DefectNote { get; set; } = "";
        public string CheckedBy { get; set; } = "";
        public string CheckedAtUtc { get; set; } = "";
    }

    private sealed class PdiInspectionRow
    {
        public long Id { get; set; }
        public string InspectionCode { get; set; } = "";
        public string Vin { get; set; } = "";
        public string ModelName { get; set; } = "";
        public string ColorName { get; set; } = "";
        public string DealerCode { get; set; } = "";
        public string YardLocation { get; set; } = "";
        public string InspectorName { get; set; } = "";
        public int OdoKm { get; set; }
        public double BatterySohPct { get; set; }
        public string Status { get; set; } = "InProgress";
        public bool DeliveryLocked { get; set; } = true;
        public string LockReason { get; set; } = "";
        public int PassedCount { get; set; }
        public int FailedCount { get; set; }
        public int PendingCount { get; set; }
        public string ReleasedBy { get; set; } = "";
        public string ReleasedAtUtc { get; set; } = "";
        public string AuditJson { get; set; } = "[]";
        public string UpdatedAtUtc { get; set; } = "";
        public string CreatedAtUtc { get; set; } = "";
        public List<PdiZoneRow> Zones { get; set; } = [];
        public List<AuditDiffEntry> AuditEntries { get; set; } = [];
    }

    public static void MapDigitalPdiEndpoints(this IEndpointRouteBuilder app, string connectionString)
    {
        var group = app.MapGroup("/api/v1/pdi-360").RequireAuthorization().WithVehicleOrg();

        group.MapGet("/summary", async (CancellationToken ct) =>
        {
            await using var conn = await OpenAndEnsureAsync(connectionString, ct);
            var list = await LoadInspectionsAsync(conn, ct);
            var total = list.Count;
            var lockedCount = list.Count(x => x.DeliveryLocked);
            var blockedCount = list.Count(x => string.Equals(x.Status, "Blocked", StringComparison.OrdinalIgnoreCase));
            var inProgressCount = list.Count(x => string.Equals(x.Status, "InProgress", StringComparison.OrdinalIgnoreCase));
            var readyCount = list.Count(x => string.Equals(x.Status, "ReadyForRelease", StringComparison.OrdinalIgnoreCase));
            var releasedCount = list.Count(x => string.Equals(x.Status, "Released", StringComparison.OrdinalIgnoreCase));
            var unlockedCount = list.Count(x => !x.DeliveryLocked);
            var totalMandatoryDefects = list.Sum(x => x.Zones.Count(z => z.IsMandatory && string.Equals(z.Status, "Fail", StringComparison.OrdinalIgnoreCase)));
            var missingEvidenceCount = list.Sum(x => x.Zones.Count(z => z.IsMandatory && string.Equals(z.Status, "Pass", StringComparison.OrdinalIgnoreCase) && string.IsNullOrWhiteSpace(z.PhotoNote)));
            var passRatePct = total == 0 ? 0.0 : Math.Round(unlockedCount * 100.0 / total, 1);

            return Results.Ok(new
            {
                totalInspections = total,
                lockedCount,
                unlockedCount,
                blockedCount,
                inProgressCount,
                readyForReleaseCount = readyCount,
                releasedCount,
                totalMandatoryDefects,
                missingEvidenceCount,
                passRatePct,
                zoneCountPerVin = StandardZones.Length
            });
        });

        group.MapGet("/inspections", async (string? q, string? status, bool? lockedOnly, CancellationToken ct) =>
        {
            await using var conn = await OpenAndEnsureAsync(connectionString, ct);
            var list = await LoadInspectionsAsync(conn, ct);

            IEnumerable<PdiInspectionRow> filtered = list;
            if (!string.IsNullOrWhiteSpace(q))
            {
                var term = q.Trim();
                filtered = filtered.Where(x =>
                    x.Vin.Contains(term, StringComparison.OrdinalIgnoreCase)
                    || x.InspectionCode.Contains(term, StringComparison.OrdinalIgnoreCase)
                    || x.ModelName.Contains(term, StringComparison.OrdinalIgnoreCase)
                    || x.DealerCode.Contains(term, StringComparison.OrdinalIgnoreCase)
                    || x.InspectorName.Contains(term, StringComparison.OrdinalIgnoreCase)
                    || x.LockReason.Contains(term, StringComparison.OrdinalIgnoreCase));
            }
            if (!string.IsNullOrWhiteSpace(status) && !status.Equals("all", StringComparison.OrdinalIgnoreCase))
            {
                var st = status.Trim();
                filtered = filtered.Where(x => string.Equals(x.Status, st, StringComparison.OrdinalIgnoreCase));
            }
            if (lockedOnly == true)
            {
                filtered = filtered.Where(x => x.DeliveryLocked);
            }

            var items = filtered.Select(ToDto).ToList();
            return Results.Ok(new
            {
                total = items.Count,
                lockedCount = items.Count(x => x.deliveryLocked),
                items
            });
        });

        group.MapPost("/inspections/{id:long}/record-check", async (long id, RecordCheckRequest dto, ClaimsPrincipal user, CancellationToken ct) =>
        {
            if (string.IsNullOrWhiteSpace(dto.ZoneCode))
                return Results.BadRequest(new { error = "Cần mã vùng kiểm tra (ZoneCode)." });

            var normStatus = NormalizeZoneStatus(dto.Status);
            if (normStatus is null)
                return Results.BadRequest(new { error = "Trạng thái vùng phải là Pass, Fail hoặc Pending." });

            await using var conn = await OpenAndEnsureAsync(connectionString, ct);
            var insp = await LoadInspectionByIdAsync(conn, id, ct);
            if (insp is null)
                return Results.NotFound(new { id, error = "Không tìm thấy phiếu kiểm định PDI 360°." });

            var zone = insp.Zones.FirstOrDefault(z => string.Equals(z.ZoneCode, dto.ZoneCode.Trim(), StringComparison.OrdinalIgnoreCase));
            if (zone is null)
                return Results.BadRequest(new { error = $"Không tìm thấy vùng kiểm định '{dto.ZoneCode}'." });

            var actor = !string.IsNullOrWhiteSpace(dto.CheckedBy)
                ? dto.CheckedBy.Trim()
                : (user.Identity?.Name ?? user.FindFirst("name")?.Value ?? user.FindFirst("email")?.Value ?? "KTV PDI 360°");
            var nowIso = DateTime.UtcNow.ToString("O");

            var beforeSnap = new Dictionary<string, object?>
            {
                ["zone"] = $"{zone.ZoneCode} ({zone.ZoneName})",
                ["zoneStatus"] = zone.Status,
                ["photoNote"] = zone.PhotoNote,
                ["defectNote"] = zone.DefectNote,
                ["deliveryLocked"] = insp.DeliveryLocked,
                ["inspectionStatus"] = insp.Status,
                ["lockReason"] = insp.LockReason
            };

            zone.Status = normStatus;
            zone.PhotoNote = dto.PhotoNote?.Trim() ?? "";
            zone.DefectNote = normStatus == "Fail" ? (dto.DefectNote?.Trim() ?? "Phát hiện lỗi kiểm định 360°") : (dto.DefectNote?.Trim() ?? "");
            zone.CheckedBy = actor;
            zone.CheckedAtUtc = nowIso;

            RecomputeHardGate(insp, preserveReleasedIfStillUnlocked: true);
            insp.UpdatedAtUtc = nowIso;

            var afterSnap = new Dictionary<string, object?>
            {
                ["zone"] = $"{zone.ZoneCode} ({zone.ZoneName})",
                ["zoneStatus"] = zone.Status,
                ["photoNote"] = zone.PhotoNote,
                ["defectNote"] = zone.DefectNote,
                ["deliveryLocked"] = insp.DeliveryLocked,
                ["inspectionStatus"] = insp.Status,
                ["lockReason"] = insp.LockReason
            };

            var auditEntry = new AuditDiffEntry
            {
                ActionLabel = $"Ghi nhận vùng {zone.ZoneName} → {zone.Status}",
                Actor = actor,
                ActorRole = "KTV Kiểm định PDI 360°",
                Timestamp = nowIso,
                Note = string.IsNullOrWhiteSpace(zone.DefectNote) ? zone.PhotoNote : zone.DefectNote,
                Before = beforeSnap,
                After = afterSnap
            };
            insp.AuditEntries.Insert(0, auditEntry);
            if (insp.AuditEntries.Count > 40) insp.AuditEntries = insp.AuditEntries.Take(40).ToList();
            insp.AuditJson = JsonSerializer.Serialize(insp.AuditEntries, JsonOpts);

            await UpdateZoneAndInspectionAsync(conn, zone, insp, ct);

            return Results.Ok(new
            {
                inspection = ToDto(insp),
                auditEntry
            });
        });

        group.MapPost("/inspections/{id:long}/release-delivery", async (long id, ReleaseDeliveryRequest? dto, ClaimsPrincipal user, CancellationToken ct) =>
        {
            await using var conn = await OpenAndEnsureAsync(connectionString, ct);
            var insp = await LoadInspectionByIdAsync(conn, id, ct);
            if (insp is null)
                return Results.NotFound(new { id, error = "Không tìm thấy phiếu kiểm định PDI 360°." });

            var blockingZones = GetBlockingZones(insp);
            RecomputeHardGate(insp, preserveReleasedIfStillUnlocked: true);
            if (insp.DeliveryLocked || blockingZones.Count > 0)
            {
                return Results.BadRequest(new
                {
                    error = $"KHÓA CỨNG BÀN GIAO: Xe VIN {insp.Vin} chưa đạt đủ 100% hạng mục PDI 360° bắt buộc & ảnh chứng từ ({blockingZones.Count} vùng đang chặn).",
                    vin = insp.Vin,
                    deliveryLocked = true,
                    lockReason = insp.LockReason,
                    blockingZones
                });
            }

            var actor = !string.IsNullOrWhiteSpace(dto?.ReleasedBy)
                ? dto!.ReleasedBy!.Trim()
                : (user.Identity?.Name ?? user.FindFirst("name")?.Value ?? user.FindFirst("email")?.Value ?? "Trưởng KCS PDI");
            var nowIso = DateTime.UtcNow.ToString("O");

            var beforeSnap = new Dictionary<string, object?>
            {
                ["inspectionStatus"] = insp.Status,
                ["deliveryLocked"] = insp.DeliveryLocked,
                ["releasedBy"] = insp.ReleasedBy,
                ["releasedAtUtc"] = insp.ReleasedAtUtc
            };

            insp.DeliveryLocked = false;
            insp.Status = "Released";
            insp.LockReason = "Đạt 100% PDI 360° — Đã mở khóa xuất bàn giao";
            insp.ReleasedBy = actor;
            insp.ReleasedAtUtc = nowIso;
            insp.UpdatedAtUtc = nowIso;

            var afterSnap = new Dictionary<string, object?>
            {
                ["inspectionStatus"] = insp.Status,
                ["deliveryLocked"] = insp.DeliveryLocked,
                ["releasedBy"] = insp.ReleasedBy,
                ["releasedAtUtc"] = insp.ReleasedAtUtc
            };

            var auditEntry = new AuditDiffEntry
            {
                ActionLabel = "Mở khóa & Xuất bàn giao VIN",
                Actor = actor,
                ActorRole = "Trưởng KCS / Điều vận",
                Timestamp = nowIso,
                Note = string.IsNullOrWhiteSpace(dto?.HandoverNote) ? "Xác nhận đạt 8/8 vùng 360° + ảnh chứng từ đầy đủ." : dto!.HandoverNote!.Trim(),
                Before = beforeSnap,
                After = afterSnap
            };
            insp.AuditEntries.Insert(0, auditEntry);
            insp.AuditJson = JsonSerializer.Serialize(insp.AuditEntries, JsonOpts);

            await UpdateInspectionOnlyAsync(conn, insp, ct);

            return Results.Ok(new
            {
                released = true,
                inspection = ToDto(insp),
                auditEntry
            });
        });

        group.MapPost("/inspections/batch-release", async (BatchReleaseRequest dto, ClaimsPrincipal user, CancellationToken ct) =>
        {
            if (dto.Ids is null || dto.Ids.Count == 0)
                return Results.BadRequest(new { error = "Vui lòng chọn ít nhất 1 phiếu kiểm định VIN." });

            var actor = !string.IsNullOrWhiteSpace(dto.ReleasedBy)
                ? dto.ReleasedBy.Trim()
                : (user.Identity?.Name ?? user.FindFirst("name")?.Value ?? user.FindFirst("email")?.Value ?? "Trưởng KCS PDI");
            var nowIso = DateTime.UtcNow.ToString("O");

            await using var conn = await OpenAndEnsureAsync(connectionString, ct);
            var releasedIds = new List<long>();
            var blockedItems = new List<object>();
            var updatedItems = new List<object>();

            foreach (var id in dto.Ids.Distinct())
            {
                var insp = await LoadInspectionByIdAsync(conn, id, ct);
                if (insp is null)
                {
                    blockedItems.Add(new { id, vin = "", reason = "Không tìm thấy phiếu PDI." });
                    continue;
                }

                var blockingZones = GetBlockingZones(insp);
                RecomputeHardGate(insp, preserveReleasedIfStillUnlocked: true);
                if (insp.DeliveryLocked || blockingZones.Count > 0)
                {
                    blockedItems.Add(new { id = insp.Id, vin = insp.Vin, reason = insp.LockReason, blockingCount = blockingZones.Count });
                    continue;
                }

                var beforeSnap = new Dictionary<string, object?>
                {
                    ["inspectionStatus"] = insp.Status,
                    ["deliveryLocked"] = insp.DeliveryLocked,
                    ["releasedBy"] = insp.ReleasedBy
                };

                insp.DeliveryLocked = false;
                insp.Status = "Released";
                insp.LockReason = "Đạt 100% PDI 360° — Đã mở khóa xuất bàn giao";
                insp.ReleasedBy = actor;
                insp.ReleasedAtUtc = nowIso;
                insp.UpdatedAtUtc = nowIso;

                var afterSnap = new Dictionary<string, object?>
                {
                    ["inspectionStatus"] = insp.Status,
                    ["deliveryLocked"] = insp.DeliveryLocked,
                    ["releasedBy"] = insp.ReleasedBy
                };

                insp.AuditEntries.Insert(0, new AuditDiffEntry
                {
                    ActionLabel = "Mở khóa & Xuất bàn giao hàng loạt",
                    Actor = actor,
                    ActorRole = "Trưởng KCS / Điều vận",
                    Timestamp = nowIso,
                    Note = string.IsNullOrWhiteSpace(dto.HandoverNote) ? "Xuất bàn giao theo lô đạt chuẩn 8/8 vùng PDI 360°." : dto.HandoverNote.Trim(),
                    Before = beforeSnap,
                    After = afterSnap
                });
                insp.AuditJson = JsonSerializer.Serialize(insp.AuditEntries, JsonOpts);
                await UpdateInspectionOnlyAsync(conn, insp, ct);

                releasedIds.Add(insp.Id);
                updatedItems.Add(ToDto(insp));
            }

            return Results.Ok(new
            {
                requested = dto.Ids.Distinct().Count(),
                releasedCount = releasedIds.Count,
                blockedCount = blockedItems.Count,
                releasedIds,
                blockedItems,
                items = updatedItems
            });
        });
    }

    private static string? NormalizeZoneStatus(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        return raw.Trim().ToLowerInvariant() switch
        {
            "pass" or "passed" or "ok" => "Pass",
            "fail" or "failed" or "ng" => "Fail",
            "pending" or "open" => "Pending",
            _ => null
        };
    }

    private static List<object> GetBlockingZones(PdiInspectionRow insp)
    {
        var blocks = new List<object>();
        foreach (var z in insp.Zones)
        {
            if (!z.IsMandatory) continue;
            if (string.Equals(z.Status, "Fail", StringComparison.OrdinalIgnoreCase))
            {
                blocks.Add(new { z.ZoneCode, z.ZoneName, z.Status, reason = string.IsNullOrWhiteSpace(z.DefectNote) ? "Không đạt tiêu chuẩn" : z.DefectNote });
            }
            else if (!string.Equals(z.Status, "Pass", StringComparison.OrdinalIgnoreCase))
            {
                blocks.Add(new { z.ZoneCode, z.ZoneName, z.Status, reason = "Chưa hoàn tất kiểm tra bắt buộc" });
            }
            else if (string.IsNullOrWhiteSpace(z.PhotoNote))
            {
                blocks.Add(new { z.ZoneCode, z.ZoneName, z.Status, reason = "Thiếu ghi chú/ảnh chứng từ bắt buộc" });
            }
        }
        return blocks;
    }

    private static void RecomputeHardGate(PdiInspectionRow insp, bool preserveReleasedIfStillUnlocked)
    {
        insp.PassedCount = insp.Zones.Count(z => string.Equals(z.Status, "Pass", StringComparison.OrdinalIgnoreCase));
        insp.FailedCount = insp.Zones.Count(z => string.Equals(z.Status, "Fail", StringComparison.OrdinalIgnoreCase));
        insp.PendingCount = insp.Zones.Count(z => !string.Equals(z.Status, "Pass", StringComparison.OrdinalIgnoreCase) && !string.Equals(z.Status, "Fail", StringComparison.OrdinalIgnoreCase));

        var failedMandatory = insp.Zones.Where(z => z.IsMandatory && string.Equals(z.Status, "Fail", StringComparison.OrdinalIgnoreCase)).ToList();
        var pendingMandatory = insp.Zones.Where(z => z.IsMandatory && !string.Equals(z.Status, "Pass", StringComparison.OrdinalIgnoreCase) && !string.Equals(z.Status, "Fail", StringComparison.OrdinalIgnoreCase)).ToList();
        var missingEvidence = insp.Zones.Where(z => z.IsMandatory && string.Equals(z.Status, "Pass", StringComparison.OrdinalIgnoreCase) && string.IsNullOrWhiteSpace(z.PhotoNote)).ToList();

        if (failedMandatory.Count > 0)
        {
            insp.DeliveryLocked = true;
            insp.Status = "Blocked";
            insp.LockReason = $"Lỗi bắt buộc ({failedMandatory.Count}): " + string.Join(", ", failedMandatory.Select(z => z.ZoneName));
        }
        else if (pendingMandatory.Count > 0 || missingEvidence.Count > 0)
        {
            insp.DeliveryLocked = true;
            insp.Status = "InProgress";
            var reasons = new List<string>();
            if (pendingMandatory.Count > 0) reasons.Add($"Chưa kiểm ({pendingMandatory.Count}): {string.Join(", ", pendingMandatory.Select(z => z.ZoneName))}");
            if (missingEvidence.Count > 0) reasons.Add($"Thiếu ảnh chứng từ ({missingEvidence.Count}): {string.Join(", ", missingEvidence.Select(z => z.ZoneName))}");
            insp.LockReason = string.Join(" · ", reasons);
        }
        else
        {
            insp.DeliveryLocked = false;
            if (!preserveReleasedIfStillUnlocked || !string.Equals(insp.Status, "Released", StringComparison.OrdinalIgnoreCase))
            {
                insp.Status = "ReadyForRelease";
                insp.LockReason = "Đạt 8/8 vùng bắt buộc — Sẵn sàng mở khóa bàn giao";
            }
            else
            {
                insp.LockReason = "Đạt 100% PDI 360° — Đã mở khóa xuất bàn giao";
            }
        }
    }

    private static dynamic ToDto(PdiInspectionRow x) => new
    {
        id = x.Id,
        inspectionCode = x.InspectionCode,
        vin = x.Vin,
        modelName = x.ModelName,
        colorName = x.ColorName,
        dealerCode = x.DealerCode,
        yardLocation = x.YardLocation,
        inspectorName = x.InspectorName,
        odoKm = x.OdoKm,
        batterySohPct = x.BatterySohPct,
        status = x.Status,
        deliveryLocked = x.DeliveryLocked,
        lockReason = x.LockReason,
        passedCount = x.PassedCount,
        failedCount = x.FailedCount,
        pendingCount = x.PendingCount,
        totalZones = x.Zones.Count,
        evidencedCount = x.Zones.Count(z => !string.IsNullOrWhiteSpace(z.PhotoNote)),
        releasedBy = x.ReleasedBy,
        releasedAtUtc = x.ReleasedAtUtc,
        updatedAtUtc = x.UpdatedAtUtc,
        createdAtUtc = x.CreatedAtUtc,
        zones = x.Zones.Select(z => new
        {
            id = z.Id,
            inspectionId = z.InspectionId,
            zoneCode = z.ZoneCode,
            zoneName = z.ZoneName,
            isMandatory = z.IsMandatory,
            status = z.Status,
            photoNote = z.PhotoNote,
            defectNote = z.DefectNote,
            checkedBy = z.CheckedBy,
            checkedAtUtc = z.CheckedAtUtc
        }).ToList(),
        auditEntries = x.AuditEntries
    };

    private static async Task<DbConnection> OpenAndEnsureAsync(string connectionString, CancellationToken ct)
    {
        var isPg = DbUtil.IsPostgres(connectionString);
        DbConnection conn = isPg
            ? new NpgsqlConnection(DbUtil.ToNpgsql(connectionString))
            : new SqliteConnection(connectionString);
        await conn.OpenAsync(ct);

        if (!InitializedConnections.ContainsKey(connectionString))
        {
            await InitGate.WaitAsync(ct);
            try
            {
                if (!InitializedConnections.ContainsKey(connectionString))
                {
                    await EnsureSchemaAndSeedAsync(conn, isPg, ct);
                    InitializedConnections[connectionString] = 1;
                }
            }
            finally
            {
                InitGate.Release();
            }
        }
        return conn;
    }

    private static async Task EnsureSchemaAndSeedAsync(DbConnection conn, bool isPg, CancellationToken ct)
    {
        var idCol = isPg ? "BIGSERIAL PRIMARY KEY" : "INTEGER PRIMARY KEY AUTOINCREMENT";
        var ddl = $@"
CREATE TABLE IF NOT EXISTS VehPdiInspections (
    Id {idCol},
    InspectionCode TEXT NOT NULL UNIQUE,
    Vin TEXT NOT NULL,
    ModelName TEXT NOT NULL,
    ColorName TEXT NOT NULL,
    DealerCode TEXT NOT NULL,
    YardLocation TEXT NOT NULL,
    InspectorName TEXT NOT NULL,
    OdoKm INTEGER NOT NULL DEFAULT 0,
    BatterySohPct DOUBLE PRECISION NOT NULL DEFAULT 100,
    Status TEXT NOT NULL,
    DeliveryLocked INTEGER NOT NULL DEFAULT 1,
    LockReason TEXT NOT NULL DEFAULT '',
    PassedCount INTEGER NOT NULL DEFAULT 0,
    FailedCount INTEGER NOT NULL DEFAULT 0,
    PendingCount INTEGER NOT NULL DEFAULT 8,
    ReleasedBy TEXT NOT NULL DEFAULT '',
    ReleasedAtUtc TEXT NOT NULL DEFAULT '',
    AuditJson TEXT NOT NULL DEFAULT '[]',
    UpdatedAtUtc TEXT NOT NULL,
    CreatedAtUtc TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS VehPdiChecklistItems (
    Id {idCol},
    InspectionId BIGINT NOT NULL,
    ZoneCode TEXT NOT NULL,
    ZoneName TEXT NOT NULL,
    IsMandatory INTEGER NOT NULL DEFAULT 1,
    Status TEXT NOT NULL,
    PhotoNote TEXT NOT NULL DEFAULT '',
    DefectNote TEXT NOT NULL DEFAULT '',
    CheckedBy TEXT NOT NULL DEFAULT '',
    CheckedAtUtc TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS IX_VehPdiChecklistItems_InspectionId ON VehPdiChecklistItems (InspectionId);";

        await using (var cmd = conn.CreateCommand())
        {
            cmd.CommandText = ddl;
            await cmd.ExecuteNonQueryAsync(ct);
        }
        await VehicleOrgScope.EnsureColumnAsync(conn, isPg, "VehPdiInspections", ct);

        long existingCount;
        await using (var countCmd = conn.CreateCommand())
        {
            countCmd.CommandText = "SELECT COUNT(1) FROM VehPdiInspections;";
            existingCount = Convert.ToInt64(await countCmd.ExecuteScalarAsync(ct));
        }

        if (existingCount > 0) return;

        var now = DateTime.UtcNow;
        var seeds = new[]
        {
            (Code: "PDI360-2026-001", Vin: "KMHCT41DBRU000101", Model: "Santa Fe 2.5 Turbo Calligraphy", Color: "Trắng Ngọc Trai", Dealer: "VN001 - Hà Nội", Yard: "Bãi A1 · Ninh Bình", Inspector: "Nguyễn Văn Hùng", Odo: 6, Soh: 100.0, Scenario: "BlockedFailExterior"),
            (Code: "PDI360-2026-002", Vin: "KMHCT41DBRU000102", Model: "IONIQ 5 Prestige EV", Color: "Xám Titan", Dealer: "VN002 - TP.HCM", Yard: "Bãi EV2 · Long An", Inspector: "Trần Quốc Bảo", Odo: 4, Soh: 99.8, Scenario: "BlockedFailAdas"),
            (Code: "PDI360-2026-003", Vin: "KMHCT41DBRU000103", Model: "Tucson 1.6T-GDi N-Line", Color: "Đỏ Đô", Dealer: "VN003 - Đà Nẵng", Yard: "Bãi B3 · Đà Nẵng", Inspector: "Lê Minh Quân", Odo: 9, Soh: 100.0, Scenario: "BlockedMissingPhoto"),
            (Code: "PDI360-2026-004", Vin: "KMHCT41DBRU000104", Model: "Palisade Exclusive 7 chỗ", Color: "Đen Abyss", Dealer: "VN001 - Hà Nội", Yard: "Bãi A2 · Ninh Bình", Inspector: "Phạm Đức Anh", Odo: 5, Soh: 100.0, Scenario: "InProgressPending"),
            (Code: "PDI360-2026-005", Vin: "KMHCT41DBRU000105", Model: "Custin 2.0T Cao cấp", Color: "Bạc Ánh Kim", Dealer: "VN004 - Hải Phòng", Yard: "Bãi C1 · Hải Phòng", Inspector: "Nguyễn Văn Hùng", Odo: 7, Soh: 100.0, Scenario: "InProgressPending2"),
            (Code: "PDI360-2026-006", Vin: "KMHCT41DBRU000106", Model: "Accent 1.5 AT Đặc biệt", Color: "Trắng", Dealer: "VN002 - TP.HCM", Yard: "Bãi S1 · Bình Dương", Inspector: "Trần Quốc Bảo", Odo: 3, Soh: 100.0, Scenario: "Ready"),
            (Code: "PDI360-2026-007", Vin: "KMHCT41DBRU000107", Model: "Creta 1.5 Cao cấp", Color: "Xanh Đại Dương", Dealer: "VN005 - Cần Thơ", Yard: "Bãi M1 · Cần Thơ", Inspector: "Võ Thành Đạt", Odo: 8, Soh: 100.0, Scenario: "Ready"),
            (Code: "PDI360-2026-008", Vin: "KMHCT41DBRU000108", Model: "Stargazer X 7 chỗ", Color: "Xám Kim Loại", Dealer: "VN003 - Đà Nẵng", Yard: "Bãi B1 · Đà Nẵng", Inspector: "Lê Minh Quân", Odo: 5, Soh: 100.0, Scenario: "Ready"),
            (Code: "PDI360-2026-009", Vin: "KMHCT41DBRU000109", Model: "Santa Fe Hybrid 2026", Color: "Xanh Rêu", Dealer: "VN001 - Hà Nội", Yard: "Bãi A1 · Ninh Bình", Inspector: "Phạm Đức Anh", Odo: 6, Soh: 99.9, Scenario: "Released"),
            (Code: "PDI360-2026-010", Vin: "KMHCT41DBRU000110", Model: "Elantra N-Line 2026", Color: "Đỏ Thể Thao", Dealer: "VN002 - TP.HCM", Yard: "Bãi S2 · TP.HCM", Inspector: "Võ Thành Đạt", Odo: 4, Soh: 100.0, Scenario: "Released"),
        };

        for (var idx = 0; idx < seeds.Length; idx++)
        {
            var s = seeds[idx];
            var ts = now.AddHours(-(seeds.Length - idx) * 3).ToString("O");
            var insp = new PdiInspectionRow
            {
                InspectionCode = s.Code,
                Vin = s.Vin,
                ModelName = s.Model,
                ColorName = s.Color,
                DealerCode = s.Dealer,
                YardLocation = s.Yard,
                InspectorName = s.Inspector,
                OdoKm = s.Odo,
                BatterySohPct = s.Soh,
                CreatedAtUtc = ts,
                UpdatedAtUtc = ts,
                Zones = []
            };

            foreach (var z in StandardZones)
            {
                var status = "Pass";
                var photo = $"IMG360-{s.Vin[^4..]}-{z.Code} · Đạt chuẩn hãng";
                var defect = "";

                if (s.Scenario == "BlockedFailExterior" && z.Code == "Z1_EXTERIOR")
                {
                    status = "Fail";
                    defect = "Xước nhẹ 3cm ba-đờ-sốc sau bên phải — yêu cầu đánh bóng";
                    photo = $"IMG360-{s.Vin[^4..]}-DEFECT-EXT.jpg";
                }
                else if (s.Scenario == "BlockedFailAdas" && z.Code == "Z4_ELECTRIC_ADAS")
                {
                    status = "Fail";
                    defect = "Cảm biến radar cảnh báo điểm mù (BCA) cần hiệu chuẩn lại góc quét";
                    photo = $"IMG360-{s.Vin[^4..]}-DIAG-ADAS.jpg";
                }
                else if (s.Scenario == "BlockedMissingPhoto" && z.Code == "Z7_PHOTO_360")
                {
                    status = "Pass";
                    photo = ""; // Thiếu ảnh chứng từ 360° -> vẫn bị khóa cứng!
                }
                else if (s.Scenario == "InProgressPending" && (z.Code == "Z7_PHOTO_360" || z.Code == "Z8_ROAD_TEST"))
                {
                    status = "Pending";
                    photo = "";
                }
                else if (s.Scenario == "InProgressPending2" && z.Code == "Z8_ROAD_TEST")
                {
                    status = "Pending";
                    photo = "";
                }

                insp.Zones.Add(new PdiZoneRow
                {
                    ZoneCode = z.Code,
                    ZoneName = z.Name,
                    IsMandatory = z.Mandatory,
                    Status = status,
                    PhotoNote = photo,
                    DefectNote = defect,
                    CheckedBy = status == "Pending" ? "" : s.Inspector,
                    CheckedAtUtc = status == "Pending" ? "" : ts
                });
            }

            RecomputeHardGate(insp, preserveReleasedIfStillUnlocked: false);
            if (s.Scenario == "Released")
            {
                insp.Status = "Released";
                insp.DeliveryLocked = false;
                insp.LockReason = "Đạt 100% PDI 360° — Đã mở khóa xuất bàn giao";
                insp.ReleasedBy = "Nguyễn Thành Nam (Trưởng KCS)";
                insp.ReleasedAtUtc = now.AddHours(-1).ToString("O");
            }

            insp.AuditEntries =
            [
                new AuditDiffEntry
                {
                    ActionLabel = s.Scenario == "Released" ? "Mở khóa & Xuất bàn giao VIN" : "Khởi tạo phiếu PDI 360°",
                    Actor = s.Inspector,
                    ActorRole = "KTV Kiểm định PDI 360°",
                    Timestamp = ts,
                    Note = insp.LockReason,
                    Before = new Dictionary<string, object?> { ["inspectionStatus"] = "New", ["deliveryLocked"] = true },
                    After = new Dictionary<string, object?> { ["inspectionStatus"] = insp.Status, ["deliveryLocked"] = insp.DeliveryLocked, ["passedCount"] = insp.PassedCount, ["failedCount"] = insp.FailedCount }
                }
            ];
            insp.AuditJson = JsonSerializer.Serialize(insp.AuditEntries, JsonOpts);

            var insertInspSql = isPg
                ? @"INSERT INTO VehPdiInspections (InspectionCode, Vin, ModelName, ColorName, DealerCode, YardLocation, InspectorName, OdoKm, BatterySohPct, Status, DeliveryLocked, LockReason, PassedCount, FailedCount, PendingCount, ReleasedBy, ReleasedAtUtc, AuditJson, UpdatedAtUtc, CreatedAtUtc)
VALUES (@code, @vin, @model, @color, @dealer, @yard, @inspector, @odo, @soh, @status, @locked, @reason, @passed, @failed, @pending, @relBy, @relAt, @audit, @upd, @cre) RETURNING Id;"
                : @"INSERT INTO VehPdiInspections (InspectionCode, Vin, ModelName, ColorName, DealerCode, YardLocation, InspectorName, OdoKm, BatterySohPct, Status, DeliveryLocked, LockReason, PassedCount, FailedCount, PendingCount, ReleasedBy, ReleasedAtUtc, AuditJson, UpdatedAtUtc, CreatedAtUtc)
VALUES (@code, @vin, @model, @color, @dealer, @yard, @inspector, @odo, @soh, @status, @locked, @reason, @passed, @failed, @pending, @relBy, @relAt, @audit, @upd, @cre); SELECT last_insert_rowid();";

            long newId;
            await using (var cmd = conn.CreateCommand())
            {
                cmd.CommandText = insertInspSql;
                AddParam(cmd, "@code", insp.InspectionCode);
                AddParam(cmd, "@vin", insp.Vin);
                AddParam(cmd, "@model", insp.ModelName);
                AddParam(cmd, "@color", insp.ColorName);
                AddParam(cmd, "@dealer", insp.DealerCode);
                AddParam(cmd, "@yard", insp.YardLocation);
                AddParam(cmd, "@inspector", insp.InspectorName);
                AddParam(cmd, "@odo", insp.OdoKm);
                AddParam(cmd, "@soh", insp.BatterySohPct);
                AddParam(cmd, "@status", insp.Status);
                AddParam(cmd, "@locked", insp.DeliveryLocked ? 1 : 0);
                AddParam(cmd, "@reason", insp.LockReason);
                AddParam(cmd, "@passed", insp.PassedCount);
                AddParam(cmd, "@failed", insp.FailedCount);
                AddParam(cmd, "@pending", insp.PendingCount);
                AddParam(cmd, "@relBy", insp.ReleasedBy);
                AddParam(cmd, "@relAt", insp.ReleasedAtUtc);
                AddParam(cmd, "@audit", insp.AuditJson);
                AddParam(cmd, "@upd", insp.UpdatedAtUtc);
                AddParam(cmd, "@cre", insp.CreatedAtUtc);
                newId = Convert.ToInt64(await cmd.ExecuteScalarAsync(ct));
            }

            foreach (var z in insp.Zones)
            {
                await using var zCmd = conn.CreateCommand();
                zCmd.CommandText = @"INSERT INTO VehPdiChecklistItems (InspectionId, ZoneCode, ZoneName, IsMandatory, Status, PhotoNote, DefectNote, CheckedBy, CheckedAtUtc)
VALUES (@iid, @zcode, @zname, @mand, @st, @photo, @def, @by, @at);";
                AddParam(zCmd, "@iid", newId);
                AddParam(zCmd, "@zcode", z.ZoneCode);
                AddParam(zCmd, "@zname", z.ZoneName);
                AddParam(zCmd, "@mand", z.IsMandatory ? 1 : 0);
                AddParam(zCmd, "@st", z.Status);
                AddParam(zCmd, "@photo", z.PhotoNote);
                AddParam(zCmd, "@def", z.DefectNote);
                AddParam(zCmd, "@by", z.CheckedBy);
                AddParam(zCmd, "@at", z.CheckedAtUtc);
                await zCmd.ExecuteNonQueryAsync(ct);
            }
        }
    }

    private static async Task<List<PdiInspectionRow>> LoadInspectionsAsync(DbConnection conn, CancellationToken ct)
    {
        var list = new List<PdiInspectionRow>();
        await using (var cmd = conn.CreateCommand())
        {
            cmd.CommandText = @"SELECT Id, InspectionCode, Vin, ModelName, ColorName, DealerCode, YardLocation, InspectorName, OdoKm, BatterySohPct, Status, DeliveryLocked, LockReason, PassedCount, FailedCount, PendingCount, ReleasedBy, ReleasedAtUtc, AuditJson, UpdatedAtUtc, CreatedAtUtc
FROM VehPdiInspections WHERE OrgId = @org ORDER BY DeliveryLocked DESC, Id ASC;";
            VehicleOrgScope.Bind(cmd);
            await using var r = await cmd.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct))
            {
                list.Add(ReadInspection(r));
            }
        }

        if (list.Count == 0) return list;

        var byId = list.ToDictionary(x => x.Id);
        await using (var zCmd = conn.CreateCommand())
        {
            zCmd.CommandText = @"SELECT Id, InspectionId, ZoneCode, ZoneName, IsMandatory, Status, PhotoNote, DefectNote, CheckedBy, CheckedAtUtc
FROM VehPdiChecklistItems ORDER BY Id ASC;";
            await using var r = await zCmd.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct))
            {
                var z = ReadZone(r);
                if (byId.TryGetValue(z.InspectionId, out var parent))
                {
                    parent.Zones.Add(z);
                }
            }
        }

        return list;
    }

    private static async Task<PdiInspectionRow?> LoadInspectionByIdAsync(DbConnection conn, long id, CancellationToken ct)
    {
        PdiInspectionRow? insp = null;
        await using (var cmd = conn.CreateCommand())
        {
            cmd.CommandText = @"SELECT Id, InspectionCode, Vin, ModelName, ColorName, DealerCode, YardLocation, InspectorName, OdoKm, BatterySohPct, Status, DeliveryLocked, LockReason, PassedCount, FailedCount, PendingCount, ReleasedBy, ReleasedAtUtc, AuditJson, UpdatedAtUtc, CreatedAtUtc
FROM VehPdiInspections WHERE Id = @id AND OrgId = @org;";
            VehicleOrgScope.Bind(cmd);
            AddParam(cmd, "@id", id);
            await using var r = await cmd.ExecuteReaderAsync(ct);
            if (await r.ReadAsync(ct)) insp = ReadInspection(r);
        }

        if (insp is null) return null;

        await using (var zCmd = conn.CreateCommand())
        {
            zCmd.CommandText = @"SELECT Id, InspectionId, ZoneCode, ZoneName, IsMandatory, Status, PhotoNote, DefectNote, CheckedBy, CheckedAtUtc
FROM VehPdiChecklistItems WHERE InspectionId = @id ORDER BY Id ASC;";
            AddParam(zCmd, "@id", id);
            await using var r = await zCmd.ExecuteReaderAsync(ct);
            while (await r.ReadAsync(ct)) insp.Zones.Add(ReadZone(r));
        }

        return insp;
    }

    private static async Task UpdateZoneAndInspectionAsync(DbConnection conn, PdiZoneRow zone, PdiInspectionRow insp, CancellationToken ct)
    {
        await using (var zCmd = conn.CreateCommand())
        {
            zCmd.CommandText = @"UPDATE VehPdiChecklistItems
SET Status = @st, PhotoNote = @photo, DefectNote = @def, CheckedBy = @by, CheckedAtUtc = @at
WHERE Id = @id;";
            AddParam(zCmd, "@st", zone.Status);
            AddParam(zCmd, "@photo", zone.PhotoNote);
            AddParam(zCmd, "@def", zone.DefectNote);
            AddParam(zCmd, "@by", zone.CheckedBy);
            AddParam(zCmd, "@at", zone.CheckedAtUtc);
            AddParam(zCmd, "@id", zone.Id);
            await zCmd.ExecuteNonQueryAsync(ct);
        }

        await UpdateInspectionOnlyAsync(conn, insp, ct);
    }

    private static async Task UpdateInspectionOnlyAsync(DbConnection conn, PdiInspectionRow insp, CancellationToken ct)
    {
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = @"UPDATE VehPdiInspections
SET Status = @status, DeliveryLocked = @locked, LockReason = @reason,
    PassedCount = @passed, FailedCount = @failed, PendingCount = @pending,
    ReleasedBy = @relBy, ReleasedAtUtc = @relAt, AuditJson = @audit, UpdatedAtUtc = @upd
WHERE Id = @id;";
        AddParam(cmd, "@status", insp.Status);
        AddParam(cmd, "@locked", insp.DeliveryLocked ? 1 : 0);
        AddParam(cmd, "@reason", insp.LockReason);
        AddParam(cmd, "@passed", insp.PassedCount);
        AddParam(cmd, "@failed", insp.FailedCount);
        AddParam(cmd, "@pending", insp.PendingCount);
        AddParam(cmd, "@relBy", insp.ReleasedBy);
        AddParam(cmd, "@relAt", insp.ReleasedAtUtc);
        AddParam(cmd, "@audit", insp.AuditJson);
        AddParam(cmd, "@upd", insp.UpdatedAtUtc);
        AddParam(cmd, "@id", insp.Id);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private static PdiInspectionRow ReadInspection(DbDataReader r)
    {
        var auditJson = r.IsDBNull(18) ? "[]" : r.GetString(18);
        List<AuditDiffEntry> audits;
        try { audits = JsonSerializer.Deserialize<List<AuditDiffEntry>>(auditJson, JsonOpts) ?? []; }
        catch { audits = []; }

        return new PdiInspectionRow
        {
            Id = r.GetInt64(0),
            InspectionCode = r.GetString(1),
            Vin = r.GetString(2),
            ModelName = r.GetString(3),
            ColorName = r.GetString(4),
            DealerCode = r.GetString(5),
            YardLocation = r.GetString(6),
            InspectorName = r.GetString(7),
            OdoKm = r.GetInt32(8),
            BatterySohPct = r.GetDouble(9),
            Status = r.GetString(10),
            DeliveryLocked = r.GetInt32(11) != 0,
            LockReason = r.IsDBNull(12) ? "" : r.GetString(12),
            PassedCount = r.GetInt32(13),
            FailedCount = r.GetInt32(14),
            PendingCount = r.GetInt32(15),
            ReleasedBy = r.IsDBNull(16) ? "" : r.GetString(16),
            ReleasedAtUtc = r.IsDBNull(17) ? "" : r.GetString(17),
            AuditJson = auditJson,
            UpdatedAtUtc = r.GetString(19),
            CreatedAtUtc = r.GetString(20),
            AuditEntries = audits
        };
    }

    private static PdiZoneRow ReadZone(DbDataReader r) => new()
    {
        Id = r.GetInt64(0),
        InspectionId = r.GetInt64(1),
        ZoneCode = r.GetString(2),
        ZoneName = r.GetString(3),
        IsMandatory = r.GetInt32(4) != 0,
        Status = r.GetString(5),
        PhotoNote = r.IsDBNull(6) ? "" : r.GetString(6),
        DefectNote = r.IsDBNull(7) ? "" : r.GetString(7),
        CheckedBy = r.IsDBNull(8) ? "" : r.GetString(8),
        CheckedAtUtc = r.IsDBNull(9) ? "" : r.GetString(9)
    };

    private static void AddParam(DbCommand cmd, string name, object? value)
    {
        var p = cmd.CreateParameter();
        p.ParameterName = name;
        p.Value = value ?? DBNull.Value;
        cmd.Parameters.Add(p);
    }
}
