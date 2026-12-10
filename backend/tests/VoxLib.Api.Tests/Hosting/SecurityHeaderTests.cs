using System.Net;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Hosting;

/// <summary>
/// contracts/hosting.md section 4: the headers every production response
/// carries, the content policy, and what development leaves out.
/// </summary>
[Collection(SiteCollection.Name)]
public class SecurityHeaderTests(SiteFixture fixture)
{
    private static readonly Dictionary<string, string> Always = new()
    {
        ["X-Content-Type-Options"] = "nosniff",
        ["Referrer-Policy"] = "strict-origin-when-cross-origin",
        ["X-Frame-Options"] = "DENY",
        ["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
        ["Cross-Origin-Opener-Policy"] = "same-origin",
    };

    public static TheoryData<string> Responses() =>
        new()
        {
            "/books",
            "/assets/app-abc123.js",
            "/api/books?page=1",
            "/api/no-such-resource",
            "/covers/missing.svg",
            "/health",
        };

    private async Task<HttpResponseMessage> GetWithProxyHeadersAsync(string path)
    {
        // As the proxy delivers it: HTTPS terminated in front of the application.
        using var client = fixture.CreateClientWithoutRedirects();
        var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Add("X-Forwarded-Proto", "https");

        return await client.SendAsync(request);
    }

    [Theory]
    [MemberData(nameof(Responses))]
    public async Task Every_production_response_carries_the_headers_and_the_policy(string path)
    {
        var response = await GetWithProxyHeadersAsync(path);

        foreach (var (name, value) in Always)
        {
            Assert.True(response.Headers.TryGetValues(name, out var actual), $"{name} on {path}");
            Assert.Equal(value, actual.Single());
        }

        Assert.True(response.Headers.Contains("Content-Security-Policy"), $"policy on {path}");
        Assert.Equal(
            "max-age=31536000",
            response.Headers.GetValues("Strict-Transport-Security").Single());
    }

    [Fact]
    public async Task The_policy_pins_every_origin_the_site_uses()
    {
        var response = await GetWithProxyHeadersAsync("/books");

        var policy = response.Headers.GetValues("Content-Security-Policy").Single();

        Assert.Contains("default-src 'self'", policy);
        Assert.Contains(
            $"img-src 'self' data: {SiteFixture.CoversOrigin};",
            policy);
        Assert.Contains($"media-src {SiteFixture.AudioMediaOrigin};", policy);
        Assert.Contains("frame-ancestors 'none'", policy);
        Assert.Contains("object-src 'none'", policy);
        Assert.DoesNotContain("media-src 'self'", policy);
    }

    [Fact]
    public async Task An_https_base_address_upgrades_insecure_requests()
    {
        var response = await GetWithProxyHeadersAsync("/books");

        Assert.EndsWith("upgrade-insecure-requests", response.Headers.GetValues("Content-Security-Policy").Single());
    }

    [Fact]
    public async Task Hsts_is_written_only_on_https_responses()
    {
        using var client = fixture.CreateClient();

        var plain = await client.GetAsync("/books");

        Assert.False(plain.Headers.Contains("Strict-Transport-Security"));
        Assert.Equal(HttpStatusCode.OK, plain.StatusCode);
    }
}

/// <summary>
/// The local production run and CI's smoke run: a site whose base address is
/// http, and whose storage is too. Upgrading every cover and recording request
/// to https there would send them to an address nothing answers (research R8).
/// </summary>
[Collection(NoProxySiteCollection.Name)]
public class SecurityHeaderOverHttpTests(NoProxySiteFixture fixture)
{
    [Fact]
    public async Task An_http_base_address_does_not_upgrade_insecure_requests()
    {
        var response = await fixture.CreateClient().GetAsync("/books");

        var policy = response.Headers.GetValues("Content-Security-Policy").Single();

        Assert.DoesNotContain("upgrade-insecure-requests", policy);
        Assert.Contains("frame-ancestors 'none'", policy);
    }
}

/// <summary>
/// Vite's client injects scripts and styles that a policy would fight, so
/// development sends none, and nothing there is served over https (which is
/// why the browser suite is also run against the production host, SC-009).
/// </summary>
[Collection(CatalogueCollection.Name)]
public class SecurityHeaderInDevelopmentTests(CatalogueApiFixture fixture)
{
    [Fact]
    public async Task Development_sends_no_content_policy_and_no_hsts()
    {
        var response = await fixture.CreateClient().GetAsync("/api/books?page=1");

        Assert.False(response.Headers.Contains("Content-Security-Policy"));
        Assert.False(response.Headers.Contains("Strict-Transport-Security"));
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
    }
}
