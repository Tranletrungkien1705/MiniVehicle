using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace MiniVehicle.Tests;

public class AuthEndpointTests
{
    private static WebApplicationFactory<Program> CreateFactory(string dbName)
    {
        return new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.ConfigureAppConfiguration((_, cfg) =>
            {
                cfg.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:DefaultConnection"] = $"Data Source={dbName}"
                });
            });
        });
    }

    [Fact]
    public async Task Login_RejectsEmptyCredentials_With400()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"minivehicle_test_{Guid.NewGuid():N}.db");
        try
        {
            await using var factory = CreateFactory(dbFile);
            using var client = factory.CreateClient();

            var resp = await client.PostAsJsonAsync("/api/auth/login", new { email = "", password = "" });
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);

            var resp2 = await client.PostAsJsonAsync("/api/auth/login", new { email = "admin@minisso.dev", password = "" });
            Assert.Equal(HttpStatusCode.BadRequest, resp2.StatusCode);
        }
        finally
        {
            if (File.Exists(dbFile)) File.Delete(dbFile);
        }
    }

    [Fact]
    public async Task Session_And_Logout_Return200_WhenUnauthenticated()
    {
        var dbFile = Path.Combine(Path.GetTempPath(), $"minivehicle_test_{Guid.NewGuid():N}.db");
        try
        {
            await using var factory = CreateFactory(dbFile);
            using var client = factory.CreateClient();

            var sess = await client.GetAsync("/api/auth/session");
            Assert.Equal(HttpStatusCode.OK, sess.StatusCode);
            var json = await sess.Content.ReadFromJsonAsync<JsonElement>();
            Assert.False(json.GetProperty("authenticated").GetBoolean());

            var logout = await client.PostAsync("/api/auth/logout", null);
            Assert.Equal(HttpStatusCode.OK, logout.StatusCode);

            var home = await client.GetAsync("/");
            Assert.Equal(HttpStatusCode.OK, home.StatusCode);

            var lookup = await client.GetAsync("/api/lookup?vin=KMHCT41DBRU000005");
            Assert.Equal(HttpStatusCode.OK, lookup.StatusCode);

            var regOrg = await client.PostAsJsonAsync("/api/orgs/register", new { name = "Blocked" });
            Assert.Equal(HttpStatusCode.Unauthorized, regOrg.StatusCode);

            using var noRedir = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });
            var ssoLogin = await noRedir.GetAsync("/api/auth/sso/login?returnTo=/vehicles");
            Assert.Equal(HttpStatusCode.Redirect, ssoLogin.StatusCode);
            Assert.Contains("client_id=vinacore-fleet-sso", ssoLogin.Headers.Location?.ToString() ?? "");
            Assert.Equal("/api/auth/sso/login", json.GetProperty("ssoLoginUrl").GetString());
        }
        finally
        {
            if (File.Exists(dbFile)) File.Delete(dbFile);
        }
    }
}
