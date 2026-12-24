using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MiniVehicle.Data;
using Xunit;

namespace MiniVehicle.Tests;

public class PlatformCopilotConsentTests
{
    private sealed class HeaderAuthHandler(
        IOptionsMonitor<AuthenticationSchemeOptions> options,
        ILoggerFactory logger,
        UrlEncoder encoder)
        : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            if (!Request.Headers.TryGetValue("X-Test-User", out var uid) || string.IsNullOrWhiteSpace(uid))
            {
                return Task.FromResult(AuthenticateResult.NoResult());
            }

            var rolesRaw = Request.Headers.TryGetValue("X-Test-Roles", out var r) ? r.ToString() : "User";
            var claims = new List<Claim>
            {
                new("sub", uid.ToString()),
                new("name", uid.ToString()),
                new("email", $"{uid}@vinacore.vn")
            };
            foreach (var role in rolesRaw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                claims.Add(new Claim("role", role));
            }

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
                }).AddScheme<AuthenticationSchemeOptions, HeaderAuthHandler>("TestScheme", _ => { });
            });
        });

    [Fact]
    public async Task ConsentEndpoints_EnforceTier1_And_PersistViaAdoNet()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"mv_consent_{Guid.NewGuid():N}.db");
        try
        {
            await using var factory = CreateFactory(dbFile);
            using var client = factory.CreateClient();
            client.DefaultRequestHeaders.Add("X-Test-User", "u-veh-1"); // đồng thuận chỉ chính chủ đọc được

            var policyResp = await client.GetAsync("/api/v1/consent/policy");
            Assert.Equal(HttpStatusCode.OK, policyResp.StatusCode);
            var policyJson = await policyResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("2026.1", policyJson.GetProperty("policyVersion").GetString());

            var rejectResp = await client.PostAsJsonAsync("/api/v1/consent/accept", new
            {
                userId = "u-veh-1",
                email = "u-veh-1@vinacore.vn",
                fullName = "Trần Điều Vận",
                consentProfileAndLogin = false,
                consentPreferencesAndAiHistory = true
            });
            Assert.Equal(HttpStatusCode.BadRequest, rejectResp.StatusCode);

            var acceptResp = await client.PostAsJsonAsync("/api/v1/consent/accept", new
            {
                userId = "u-veh-1",
                email = "u-veh-1@vinacore.vn",
                fullName = "Trần Điều Vận",
                role = "DieuVan",
                consentProfileAndLogin = true,
                consentPreferencesAndAiHistory = true
            });
            Assert.Equal(HttpStatusCode.OK, acceptResp.StatusCode);

            var statusResp = await client.GetFromJsonAsync<JsonElement>("/api/v1/consent/me?userId=u-veh-1");
            Assert.True(statusResp.GetProperty("hasAcceptedTier1").GetBoolean());
            Assert.True(statusResp.GetProperty("hasAcceptedTier2").GetBoolean());
        }
        finally
        {
            Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
            if (File.Exists(dbFile)) File.Delete(dbFile);
        }
    }

    [Fact]
    public async Task VinFleetCopilot_EnforcesRbac_ReadsRealDb_And_ConfirmsBeforeReservationWrite()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"mv_copilot_{Guid.NewGuid():N}.db");
        try
        {
            await using var factory = CreateFactory(dbFile);

            // Guest gets 200 OK with empty toolset (0 unauthenticated 401 spam)
            using var guestClient = factory.CreateClient();
            var guestMeta = await guestClient.GetAsync("/api/v1/copilot/meta");
            Assert.Equal(HttpStatusCode.OK, guestMeta.StatusCode);
            var guestMetaJson = await guestMeta.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Empty(guestMetaJson.GetProperty("allowedTools").EnumerateArray());

            // Sales client: allowed to lookup VIN, check recalls & stage reservation; blocked from aging capital list
            using var salesClient = factory.CreateClient();
            salesClient.DefaultRequestHeaders.Add("X-Test-User", "sales-mv");
            salesClient.DefaultRequestHeaders.Add("X-Test-Roles", "Sales");

            var salesMeta = await salesClient.GetFromJsonAsync<JsonElement>("/api/v1/copilot/meta");
            Assert.Equal("VinFleetCopilot", salesMeta.GetProperty("persona").GetProperty("botName").GetString());
            var salesTools = salesMeta.GetProperty("allowedTools").EnumerateArray().Select(x => x.GetProperty("name").GetString()).ToList();
            Assert.Contains("lookup_vin_lifecycle", salesTools);
            Assert.Contains("create_vehicle_reservation_draft", salesTools);
            Assert.DoesNotContain("list_aging_vehicles", salesTools);

            // RBAC block: Sales asking for >60d aging vehicles -> 403 BlockedByRbac
            var blockedAging = await salesClient.PostAsJsonAsync("/api/v1/copilot/chat", new
            {
                message = "Danh sách xe tồn kho quá 60 ngày"
            });
            Assert.Equal(HttpStatusCode.Forbidden, blockedAging.StatusCode);
            var blockedJson = await blockedAging.Content.ReadFromJsonAsync<JsonElement>();
            Assert.True(blockedJson.GetProperty("blockedByRbac").GetBoolean());

            // ReadOnly VIN lookup returns real seeded vehicle KMHCT41DBRU000005
            var lookupResp = await salesClient.PostAsJsonAsync("/api/v1/copilot/chat", new
            {
                message = "Tra cứu vòng đời VIN KMHCT41DBRU000005"
            });
            Assert.Equal(HttpStatusCode.OK, lookupResp.StatusCode);
            var lookupJson = await lookupResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("lookup_vin_lifecycle", lookupJson.GetProperty("toolExecuted").GetString());
            Assert.Equal("KMHCT41DBRU000005", lookupJson.GetProperty("entityCode").GetString());

            // Mutating: Create reservation stages PendingAction (does NOT write DB yet)
            var draftResp = await salesClient.PostAsJsonAsync("/api/v1/copilot/chat", new
            {
                message = "Giữ chỗ VIN KMHCT41DBRU000008 đại lý VN001 cho khách Nguyễn Văn An 0903123456"
            });
            Assert.Equal(HttpStatusCode.OK, draftResp.StatusCode);
            var draftJson = await draftResp.Content.ReadFromJsonAsync<JsonElement>();
            var actionId = draftJson.GetProperty("pendingAction").GetProperty("actionId").GetString()!;

            using (var scope = factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                Assert.False(await db.VehicleReservations.AnyAsync(r => r.Vin == "KMHCT41DBRU000008" && r.CustomerName == "Nguyễn Văn An"));
            }

            // Confirm writes real VehicleReservation to DB
            var confirmResp = await salesClient.PostAsync($"/api/v1/copilot/confirm/{actionId}", null);
            Assert.Equal(HttpStatusCode.OK, confirmResp.StatusCode);
            var confirmJson = await confirmResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("create_vehicle_reservation_draft", confirmJson.GetProperty("toolExecuted").GetString());
            var confirmReply = confirmJson.GetProperty("reply").GetString();
            var entityCode = confirmJson.GetProperty("entityCode").GetString();
            Assert.True(entityCode is not null && entityCode.StartsWith("RES", StringComparison.Ordinal),
                $"Expected RES* entityCode but got '{entityCode}'. Reply was: {confirmReply}. Raw: {confirmJson}");

            using (var scope = factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                Assert.True(await db.VehicleReservations.AnyAsync(r => r.Vin == "KMHCT41DBRU000008" && r.CustomerName == "Nguyễn Văn An"));
            }

            // Admin client can access all 4 tools including aging >60d and safety recalls
            using var adminClient = factory.CreateClient();
            adminClient.DefaultRequestHeaders.Add("X-Test-User", "admin-mv");
            adminClient.DefaultRequestHeaders.Add("X-Test-Roles", "Admin");

            var agingResp = await adminClient.PostAsJsonAsync("/api/v1/copilot/chat", new
            {
                message = "Danh sách xe tồn kho quá 60 ngày"
            });
            Assert.Equal(HttpStatusCode.OK, agingResp.StatusCode);
            var agingJson = await agingResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("list_aging_vehicles", agingJson.GetProperty("toolExecuted").GetString());
            Assert.True(agingJson.GetProperty("table").GetProperty("rows").GetArrayLength() >= 1);

            var recallResp = await adminClient.PostAsJsonAsync("/api/v1/copilot/chat", new
            {
                message = "Kiểm tra chiến dịch triệu hồi an toàn"
            });
            Assert.Equal(HttpStatusCode.OK, recallResp.StatusCode);
            var recallJson = await recallResp.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("check_safety_recalls", recallJson.GetProperty("toolExecuted").GetString());
        }
        finally
        {
            Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
            if (File.Exists(dbFile)) File.Delete(dbFile);
        }
    }

    [Fact]
    public async Task Copilot_KhachChuaDangNhap_KhongDocKhongGhiDuocGi()
    {
        await using var factory = CreateFactory(Path.Combine(Path.GetTempPath(), $"mv_guest_{Guid.NewGuid():N}.db"));
        using var guest = factory.CreateClient();
        using var staff = factory.CreateClient();
        staff.DefaultRequestHeaders.Add("X-Test-User", "sales");
        staff.DefaultRequestHeaders.Add("X-Test-Roles", "Sales");
        var meta = await guest.GetFromJsonAsync<JsonElement>("/api/v1/copilot/meta");
        Assert.False(meta.GetProperty("authenticated").GetBoolean());
        Assert.Empty(meta.GetProperty("allowedTools").EnumerateArray());
        foreach (var message in new[] { "Danh sách xe tồn kho quá 60 ngày", "Tra cứu vòng đời VIN KMHCT41DBRU000005", "Giữ chỗ VIN KMHCT41DBRU000008 đại lý VN001 cho khách Nguyễn Văn An 0903123456" })
        {
            var resp = await guest.PostAsJsonAsync("/api/v1/copilot/chat", new { message, role = "Admin" });
            Assert.Equal(HttpStatusCode.Unauthorized, resp.StatusCode);
            var body = await resp.Content.ReadFromJsonAsync<JsonElement>();
            foreach (var field in new[] { "toolExecuted", "table", "pendingAction", "entityCode" })
                Assert.True(!body.TryGetProperty(field, out var value) || value.ValueKind == JsonValueKind.Null, $"{message}: {field}");
        }
        foreach (var path in new[] { "apis", "history", "audit" })
            Assert.Equal(HttpStatusCode.Unauthorized, (await guest.GetAsync($"/api/v1/copilot/{path}")).StatusCode);

        // Khách không xác nhận hay hủy hộ được thẻ của người đúng vai; người đó vẫn dùng bình thường.
        var draft = await staff.PostAsJsonAsync("/api/v1/copilot/chat", new { message = "Giữ chỗ VIN KMHCT41DBRU000008 đại lý VN001 cho khách Nguyễn Văn An 0903123456" });
        Assert.Equal(HttpStatusCode.OK, draft.StatusCode);
        var id = (await draft.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("pendingAction").GetProperty("actionId").GetString();
        Assert.Equal(HttpStatusCode.Unauthorized, (await guest.PostAsync($"/api/v1/copilot/confirm/{id}", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await guest.PostAsync($"/api/v1/copilot/cancel/{id}", null)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await staff.PostAsync($"/api/v1/copilot/cancel/{id}", null)).StatusCode);
    }
}
