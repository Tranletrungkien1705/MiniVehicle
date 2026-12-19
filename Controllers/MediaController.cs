using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MiniVehicle.Data;
using MiniVehicle.Models;

namespace MiniVehicle.Controllers;

public sealed record MediaUploadDto(string? OwnerType, string? OwnerId, string? FileName, string? DataUrl);

[ApiController]
[Route("api/v1/media")]
public sealed class MediaController(AppDbContext db, ITenantContext tenant) : ControllerBase
{
    static readonly string[] Allowed = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
    const int MaxBase64Chars = 7_000_000; // ~5MB nhị phân

    [HttpPost("upload"), Authorize]
    public async Task<IActionResult> Upload([FromBody] MediaUploadDto dto)
    {
        var du = dto.DataUrl ?? "";
        var comma = du.IndexOf(',');
        if (!du.StartsWith("data:") || comma < 0 || !du[..comma].EndsWith(";base64")) return BadRequest(new { error = "dataUrl không hợp lệ" });
        var ct = du[5..comma].Split(';')[0].ToLowerInvariant();
        if (!Allowed.Contains(ct)) return BadRequest(new { error = "Chỉ hỗ trợ PNG/JPEG/WebP/SVG" });
        var b64 = du[(comma + 1)..];
        if (b64.Length > MaxBase64Chars) return BadRequest(new { error = "Ảnh quá lớn (>5MB)" });
        try { _ = Convert.FromBase64String(b64); } catch (FormatException) { return BadRequest(new { error = "Base64 không hợp lệ" }); }

        var m = new MediaAsset { OrgId = tenant.OrgId, OwnerType = dto.OwnerType?.Trim() ?? "", OwnerId = dto.OwnerId?.Trim() ?? "", ContentType = ct, Base64Data = b64 };
        db.MediaAssets.Add(m);
        await db.SaveChangesAsync();
        return Ok(new { id = m.Id, url = "/api/v1/media/" + m.Id });
    }

    [HttpGet, Authorize]
    public async Task<IActionResult> List([FromQuery] string? ownerType, [FromQuery] string? ownerId)
    {
        var q = db.MediaAssets.AsNoTracking().Where(x => x.OrgId == tenant.OrgId);
        if (!string.IsNullOrWhiteSpace(ownerType))
            q = q.Where(x => x.OwnerType == ownerType.Trim());
        if (!string.IsNullOrWhiteSpace(ownerId))
            q = q.Where(x => x.OwnerId == ownerId.Trim());
        var items = await q.OrderByDescending(x => x.UpdatedAtUtc).Take(100)
            .Select(x => new
            {
                id = x.Id,
                url = "/api/v1/media/" + x.Id,
                ownerType = x.OwnerType,
                ownerId = x.OwnerId,
                contentType = x.ContentType,
                updatedAtUtc = x.UpdatedAtUtc
            })
            .ToListAsync();
        return Ok(new { count = items.Count, items });
    }

    // Công khai để <img src> không cần Authorization header; id là GUID khó đoán.
    [HttpGet("{id}"), AllowAnonymous]
    public async Task<IActionResult> Get(string id)
    {
        var m = await db.MediaAssets.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id);
        if (m is null) return NotFound();
        Response.Headers["Content-Security-Policy"] = "sandbox; default-src 'none'; style-src 'unsafe-inline'";
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        Response.Headers["Cache-Control"] = "public, max-age=3600";
        return File(Convert.FromBase64String(m.Base64Data), m.ContentType);
    }

    [HttpDelete("{id}"), Authorize]
    public async Task<IActionResult> Delete(string id, [FromQuery] string? ownerType, [FromQuery] string? ownerId)
    {
        if (string.IsNullOrWhiteSpace(ownerType) || string.IsNullOrWhiteSpace(ownerId))
            return BadRequest(new { error = "Cần cung cấp đầy đủ ownerType và ownerId để xác thực quyền xóa ảnh." });
        var m = await db.MediaAssets.FirstOrDefaultAsync(x => x.Id == id && x.OrgId == tenant.OrgId);
        if (m is null) return NotFound(new { error = "Không tìm thấy ảnh." });
        if (!string.Equals(m.OwnerType, ownerType.Trim(), StringComparison.OrdinalIgnoreCase)
            || !string.Equals(m.OwnerId, ownerId.Trim(), StringComparison.OrdinalIgnoreCase))
            return Forbid();
        db.MediaAssets.Remove(m);
        await db.SaveChangesAsync();
        return Ok(new { deleted = true, id });
    }
}
