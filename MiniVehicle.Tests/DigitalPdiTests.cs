using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Xunit;

namespace MiniVehicle.Tests;

public class DigitalPdiTests
{
    private sealed class TestHeaderAuthHandler(
        IOptionsMonitor<AuthenticationSchemeOptions> options,
        ILoggerFactory logger,
        UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            if (!Request.Headers.TryGetValue("X-Test-User", out var uid) || string.IsNullOrWhiteSpace(uid))
                return Task.FromResult(AuthenticateResult.NoResult());

            var claims = new List<Claim>
            {
                new("sub", uid.ToString()),
                new("name", uid.ToString()),
                new("email", $"{uid}@vinacore.vn"),
                new("role", "Admin"),
                new("role", "KCS")
            };
            var identity = new ClaimsIdentity(claims, "TestScheme", "name", "role");
            return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), "TestScheme")));
        }
    }

    private static WebApplicationFactory<Program> CreateFactory(string dbFile) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("ConnectionStrings:DefaultConnection", $"Data Source={dbFile}");
            builder.ConfigureAppConfiguration((_, cfg) =>
            {
                cfg.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:DefaultConnection"] = $"Data Source={dbFile}"
                });
            });
            builder.ConfigureServices(services =>
            {
                services.AddAuthentication(opts =>
                {
                    opts.DefaultAuthenticateScheme = "TestScheme";
                    opts.DefaultChallengeScheme = "TestScheme";
                }).AddScheme<AuthenticationSchemeOptions, TestHeaderAuthHandler>("TestScheme", _ => { });
            });
        });

    private static void TryDeleteDb(string dbFile)
    {
        SqliteConnection.ClearAllPools();
        try { if (File.Exists(dbFile)) File.Delete(dbFile); } catch { }
        try { if (File.Exists(dbFile + "-wal")) File.Delete(dbFile + "-wal"); } catch { }
        try { if (File.Exists(dbFile + "-shm")) File.Delete(dbFile + "-shm"); } catch { }
    }

    [Fact]
    public async Task Summary_And_List_SeedAtLeast8Vins_With8ZonesEach_AndFiltersWork()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"mv_pdi360_seed_{Guid.NewGuid():N}.db");
        try
        {
            await using var factory = CreateFactory(dbFile);
            using var client = factory.CreateClient();
            client.DefaultRequestHeaders.Add("X-Test-User", "ktv.pdi");

            var sumResp = await client.GetAsync("/api/v1/pdi-360/summary");
            Assert.Equal(HttpStatusCode.OK, sumResp.StatusCode);
            var sum = await sumResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.True(sum.GetProperty("totalInspections").GetInt32() >= 8);
            Assert.True(sum.GetProperty("lockedCount").GetInt32() >= 3);
            Assert.Equal(8, sum.GetProperty("zoneCountPerVin").GetInt32());

            var listResp = await client.GetAsync("/api/v1/pdi-360/inspections");
            Assert.Equal(HttpStatusCode.OK, listResp.StatusCode);
            var list = await listResp.Content.ReadFromJsonAsync<JsonElement>();
            var items = list.GetProperty("items");
            Assert.True(items.GetArrayLength() >= 8);
            foreach (var item in items.EnumerateArray())
            {
                Assert.Equal(8, item.GetProperty("zones").GetArrayLength());
            }

            var lockedResp = await client.GetAsync("/api/v1/pdi-360/inspections?lockedOnly=true");
            Assert.Equal(HttpStatusCode.OK, lockedResp.StatusCode);
            var lockedJson = await lockedResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.True(lockedJson.GetProperty("total").GetInt32() >= 3);
            foreach (var item in lockedJson.GetProperty("items").EnumerateArray())
            {
                Assert.True(item.GetProperty("deliveryLocked").GetBoolean());
            }

            var searchResp = await client.GetAsync("/api/v1/pdi-360/inspections?q=KMHCT41DBRU000101");
            Assert.Equal(HttpStatusCode.OK, searchResp.StatusCode);
            var searchJson = await searchResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal(1, searchJson.GetProperty("total").GetInt32());
        }
        finally
        {
            TryDeleteDb(dbFile);
        }
    }

    [Fact]
    public async Task HardGate_ReleaseDelivery_Returns400_WhenFailedOrMissingEvidence_ThenUnlocksWhenFixed()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"mv_pdi360_gate_{Guid.NewGuid():N}.db");
        try
        {
            await using var factory = CreateFactory(dbFile);
            using var client = factory.CreateClient();
            client.DefaultRequestHeaders.Add("X-Test-User", "truong.kcs");

            // 1. Find VIN with failed exterior zone (KMHCT41DBRU000101)
            var listJson = await client.GetFromJsonAsync<JsonElement>("/api/v1/pdi-360/inspections?q=KMHCT41DBRU000101");
            var failedVin = listJson.GetProperty("items")[0];
            var failedId = failedVin.GetProperty("id").GetInt64();
            Assert.True(failedVin.GetProperty("deliveryLocked").GetBoolean());

            // 2. Hard-gate MUST reject release with 400 BadRequest
            var blockedResp = await client.PostAsJsonAsync($"/api/v1/pdi-360/inspections/{failedId}/release-delivery", new
            {
                releasedBy = "Trưởng KCS",
                handoverNote = "Thử mở khóa khi đang lỗi"
            });
            Assert.Equal(HttpStatusCode.BadRequest, blockedResp.StatusCode);
            var blockedErr = await blockedResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.True(blockedErr.GetProperty("deliveryLocked").GetBoolean());
            Assert.True(blockedErr.GetProperty("blockingZones").GetArrayLength() >= 1);

            // 3. Also verify VIN with missing 360° photo evidence (KMHCT41DBRU000103) is strictly blocked (400)
            var noPhotoJson = await client.GetFromJsonAsync<JsonElement>("/api/v1/pdi-360/inspections?q=KMHCT41DBRU000103");
            var noPhotoId = noPhotoJson.GetProperty("items")[0].GetProperty("id").GetInt64();
            var noPhotoBlock = await client.PostAsJsonAsync($"/api/v1/pdi-360/inspections/{noPhotoId}/release-delivery", new { });
            Assert.Equal(HttpStatusCode.BadRequest, noPhotoBlock.StatusCode);

            // 4. Record zone check fixing Z1_EXTERIOR with Pass + photo evidence -> recomputes DeliveryLocked = false + audit diff
            var fixResp = await client.PostAsJsonAsync($"/api/v1/pdi-360/inspections/{failedId}/record-check", new
            {
                zoneCode = "Z1_EXTERIOR",
                status = "Pass",
                photoNote = "IMG360-0101-FIXED.jpg · Đã đánh bóng đạt chuẩn",
                defectNote = "",
                checkedBy = "KTV Nguyễn Hùng"
            });
            Assert.Equal(HttpStatusCode.OK, fixResp.StatusCode);
            var fixJson = await fixResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.False(fixJson.GetProperty("inspection").GetProperty("deliveryLocked").GetBoolean());
            Assert.Equal("ReadyForRelease", fixJson.GetProperty("inspection").GetProperty("status").GetString());
            Assert.Equal("Fail", fixJson.GetProperty("auditEntry").GetProperty("before").GetProperty("zoneStatus").GetString());
            Assert.Equal("Pass", fixJson.GetProperty("auditEntry").GetProperty("after").GetProperty("zoneStatus").GetString());

            // 5. Release delivery now succeeds (200 OK)
            var releaseResp = await client.PostAsJsonAsync($"/api/v1/pdi-360/inspections/{failedId}/release-delivery", new
            {
                releasedBy = "Trưởng KCS Nam",
                handoverNote = "Đạt 100% 8/8 vùng PDI 360°"
            });
            Assert.Equal(HttpStatusCode.OK, releaseResp.StatusCode);
            var relJson = await releaseResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.True(relJson.GetProperty("released").GetBoolean());
            Assert.Equal("Released", relJson.GetProperty("inspection").GetProperty("status").GetString());
            Assert.False(relJson.GetProperty("inspection").GetProperty("deliveryLocked").GetBoolean());
        }
        finally
        {
            TryDeleteDb(dbFile);
        }
    }

    [Fact]
    public async Task BatchRelease_ReleasesEligibleVins_AndStrictlyBlocksLockedVins()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"mv_pdi360_batch_{Guid.NewGuid():N}.db");
        try
        {
            await using var factory = CreateFactory(dbFile);
            using var client = factory.CreateClient();
            client.DefaultRequestHeaders.Add("X-Test-User", "truong.kcs");

            var readyJson = await client.GetFromJsonAsync<JsonElement>("/api/v1/pdi-360/inspections?status=ReadyForRelease");
            var readyId = readyJson.GetProperty("items")[0].GetProperty("id").GetInt64();

            var blockedJson = await client.GetFromJsonAsync<JsonElement>("/api/v1/pdi-360/inspections?status=Blocked");
            var blockedId = blockedJson.GetProperty("items")[0].GetProperty("id").GetInt64();

            var batchResp = await client.PostAsJsonAsync("/api/v1/pdi-360/inspections/batch-release", new
            {
                ids = new[] { readyId, blockedId },
                releasedBy = "Trưởng KCS Lô"
            });
            Assert.Equal(HttpStatusCode.OK, batchResp.StatusCode);
            var res = await batchResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal(2, res.GetProperty("requested").GetInt32());
            Assert.Equal(1, res.GetProperty("releasedCount").GetInt32());
            Assert.Equal(1, res.GetProperty("blockedCount").GetInt32());
        }
        finally
        {
            TryDeleteDb(dbFile);
        }
    }

    [Fact]
    public void PureReactSpa_DigitalPdi360Page_HasZeroIframeAndZeroLegacyBrand()
    {
        var root = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", ".."));
        var pagePath = Path.Combine(root, "clientapp", "src", "pages", "DigitalPdi360Page.jsx");
        Assert.True(File.Exists(pagePath), "DigitalPdi360Page.jsx must exist.");
        var text = File.ReadAllText(pagePath, Encoding.UTF8);
        Assert.DoesNotContain("<iframe", text, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("idocNet", text, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("eCore", text, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("VinaKpiStrip", text);
        Assert.Contains("VinaListToolbar", text);
        Assert.Contains("VinaSavedViewsBar", text);
        Assert.Contains("VinaFloatingBulkBar", text);
        Assert.Contains("VinaAuditDiffDrawer", text);
    }
}
