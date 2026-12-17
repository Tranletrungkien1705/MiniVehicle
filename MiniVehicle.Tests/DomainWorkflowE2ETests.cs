using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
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

public sealed class DomainWorkflowE2ETests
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
                return Task.FromResult(AuthenticateResult.NoResult());

            var rolesRaw = Request.Headers.TryGetValue("X-Test-Roles", out var r) ? r.ToString() : "Admin";
            var claims = new List<Claim>
            {
                new("sub", uid.ToString()),
                new("name", uid.ToString()),
                new("email", $"{uid}@vinacore.vn")
            };
            foreach (var role in rolesRaw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                claims.Add(new Claim("role", role));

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
    public async Task GuestEndpoints_Return401_WhilePublicVinLookupRemains200()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"mv_guest401_{Guid.NewGuid():N}.db");
        try
        {
            await using var factory = CreateFactory(dbFile);
            using var guestClient = factory.CreateClient();

            Assert.Equal(HttpStatusCode.Unauthorized, (await guestClient.GetAsync("/api/vehicles")).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await guestClient.PostAsJsonAsync("/api/vehicles", new { vin = "RLMGUEST000000001", model = "E2E" })).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await guestClient.PostAsJsonAsync("/api/claims", new { vin = "KMHCT41DBRU000005", dealerCode = "VN001", issue = "Test", partsCost = 0, laborCost = 0 })).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await guestClient.PostAsJsonAsync("/api/v1/fleet/assignments", new { fleetCode = "FLT-ANPHAT", vin = "KMHCT41DBRU000005", driverName = "Guest" })).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await guestClient.GetAsync("/api/v1/masters/models")).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await guestClient.GetAsync("/api/v1/media")).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await guestClient.GetAsync("/api/v1/export/vehicles.xlsx")).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, (await guestClient.GetAsync("/api/v1/export/vehicles.pdf")).StatusCode);

            var publicLookup = await guestClient.GetAsync("/api/lookup?vin=KMHCT41DBRU000005");
            Assert.Equal(HttpStatusCode.OK, publicLookup.StatusCode);
            var lookupJson = await publicLookup.Content.ReadFromJsonAsync<JsonElement>();
            Assert.True(lookupJson.GetProperty("found").GetBoolean());
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            if (File.Exists(dbFile)) File.Delete(dbFile);
        }
    }

    [Fact]
    public async Task DomainWorkflow_Catalog_VinRegistrationPdi_WarrantyFleetAssign_Media_And_Export()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"mv_domain_e2e_{Guid.NewGuid():N}.db");
        try
        {
            await using var factory = CreateFactory(dbFile);
            using var authClient = factory.CreateClient();
            authClient.DefaultRequestHeaders.Add("X-Test-User", "fleet-admin");
            authClient.DefaultRequestHeaders.Add("X-Test-Roles", "Admin");
            using var guestClient = factory.CreateClient();

            // 1. Vehicle Catalog: list & create new model spec
            var listModelsRes = await authClient.GetAsync("/api/v1/masters/models");
            Assert.Equal(HttpStatusCode.OK, listModelsRes.StatusCode);

            var createModelRes = await authClient.PostAsJsonAsync("/api/v1/masters/models", new
            {
                modelCode = "E2E-EV",
                modelName = "E2E Electric SUV",
                specCode = "E2E-EV-AWD",
                specName = "AWD Long Range",
                segment = "SUV-D",
                fuelType = "BEV",
                engineCc = 0,
                batteryKwh = 87.7m,
                warrantyMonths = 60,
                warrantyKm = 150000,
                evBatteryWarrantyMonths = 96,
                inspectionCycleMonths = 24,
                wholesalePrice = 1_150_000_000m,
                msrpPrice = 1_299_000_000m,
                active = true
            });
            Assert.True(createModelRes.StatusCode is HttpStatusCode.OK or HttpStatusCode.Created);

            var searchModelsJson = await authClient.GetFromJsonAsync<JsonElement>("/api/v1/masters/models?search=E2E-EV");
            Assert.True(searchModelsJson.GetProperty("total").GetInt32() >= 1);

            // 2. VIN Registration / PDI -> Delivery -> Plate Registration
            const string vin = "RLME2E00000000001";
            var regRes = await authClient.PostAsJsonAsync("/api/vehicles", new
            {
                vin,
                model = "E2E Electric SUV",
                engineNo = "EV-MOTOR-E2E01",
                color = "Xanh Lục Bảo",
                modelYear = 2026,
                warrantyMonths = 60,
                specCode = "E2E-EV-AWD",
                storageCode = "KHO-NB01"
            });
            Assert.Equal(HttpStatusCode.OK, regRes.StatusCode);

            var pdiRes = await authClient.PostAsJsonAsync($"/api/vehicles/{vin}/pdi", new
            {
                result = "Passed",
                note = "Đạt kiểm tra xuất xưởng E2E"
            });
            Assert.Equal(HttpStatusCode.OK, pdiRes.StatusCode);
            var pdiJson = await pdiRes.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("Passed", pdiJson.GetProperty("pdiStatus").GetString());

            var doRes = await authClient.PostAsJsonAsync("/api/delivery-orders", new
            {
                dealerCode = "VN001",
                vins = new[] { vin }
            });
            Assert.Equal(HttpStatusCode.OK, doRes.StatusCode);
            var doNo = (await doRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("doNo").GetString()!;

            var deliverRes = await authClient.PostAsJsonAsync($"/api/delivery-orders/{doNo}/deliver", new
            {
                ownerName = "Nguyễn Văn E2E",
                ownerPhone = "0909123456"
            });
            Assert.Equal(HttpStatusCode.OK, deliverRes.StatusCode);

            var plateRes = await authClient.PostAsJsonAsync($"/api/vehicles/{vin}/register-plate", new
            {
                plateNo = "30K-888.99"
            });
            Assert.Equal(HttpStatusCode.OK, plateRes.StatusCode);

            // 3. Warranty Claim (create -> approve -> settle) & Fleet Assignment
            var claimRes = await authClient.PostAsJsonAsync("/api/claims", new
            {
                vin,
                dealerCode = "VN001",
                issue = "Cảnh báo cảm biến áp suất lốp TPMS",
                partsCost = 1_200_000m,
                laborCost = 350_000m
            });
            Assert.Equal(HttpStatusCode.OK, claimRes.StatusCode);
            var claimNo = (await claimRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("claimNo").GetString()!;

            var approveClaimRes = await authClient.PostAsJsonAsync($"/api/claims/{claimNo}/approve", new { note = "Duyệt bảo hành E2E" });
            Assert.Equal(HttpStatusCode.OK, approveClaimRes.StatusCode);

            var settleClaimRes = await authClient.PostAsync($"/api/claims/{claimNo}/settle", null);
            Assert.Equal(HttpStatusCode.OK, settleClaimRes.StatusCode);
            Assert.Equal("Settled", (await settleClaimRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("status").GetString());

            var fleetRes = await authClient.PostAsJsonAsync("/api/v1/fleet/assignments", new
            {
                fleetCode = "FLT-ANPHAT",
                vin,
                driverName = "Tài xế E2E",
                driverPhone = "0912345678",
                routeName = "Hà Nội - Hải Phòng",
                startOdoKm = 120,
                note = "Phân công vận hành E2E"
            });
            Assert.Equal(HttpStatusCode.OK, fleetRes.StatusCode);

            // 4. Media Upload + Attach to Vehicle + Retrieve Public Image
            const string png1x1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
            var mediaUploadRes = await authClient.PostAsJsonAsync("/api/v1/media/upload", new
            {
                ownerType = "vin_vehicle",
                ownerId = vin,
                fileName = "e2e-handover.png",
                dataUrl = png1x1
            });
            Assert.Equal(HttpStatusCode.OK, mediaUploadRes.StatusCode);
            var mediaUrl = (await mediaUploadRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("url").GetString()!;

            var attachMediaRes = await authClient.PutAsJsonAsync($"/api/vehicles/{vin}/media", new
            {
                imageUrl = mediaUrl,
                videoUrl = (string?)null,
                pdfUrl = (string?)null
            });
            Assert.Equal(HttpStatusCode.OK, attachMediaRes.StatusCode);

            var listMediaJson = await authClient.GetFromJsonAsync<JsonElement>($"/api/v1/media?ownerId={vin}");
            Assert.True(listMediaJson.GetProperty("count").GetInt32() >= 1);

            var fetchMediaRes = await guestClient.GetAsync(mediaUrl);
            Assert.Equal(HttpStatusCode.OK, fetchMediaRes.StatusCode);
            Assert.Equal("image/png", fetchMediaRes.Content.Headers.ContentType?.MediaType);

            // 5. Export Excel & PDF (list + VIN dossier)
            var xlsxBytes = await (await authClient.GetAsync("/api/v1/export/vehicles.xlsx")).Content.ReadAsByteArrayAsync();
            Assert.True(xlsxBytes.Length > 100 && xlsxBytes[0] == (byte)'P' && xlsxBytes[1] == (byte)'K');

            var pdfBytes = await (await authClient.GetAsync("/api/v1/export/vehicles.pdf")).Content.ReadAsByteArrayAsync();
            Assert.True(pdfBytes.Length > 100 && pdfBytes[0] == (byte)'%' && pdfBytes[1] == (byte)'P' && pdfBytes[2] == (byte)'D' && pdfBytes[3] == (byte)'F');

            var dossierBytes = await (await authClient.GetAsync($"/api/v1/export/vehicles/{vin}/dossier.pdf")).Content.ReadAsByteArrayAsync();
            Assert.True(dossierBytes.Length > 100 && dossierBytes[0] == (byte)'%' && dossierBytes[1] == (byte)'P' && dossierBytes[2] == (byte)'D' && dossierBytes[3] == (byte)'F');
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            if (File.Exists(dbFile)) File.Delete(dbFile);
        }
    }
}
