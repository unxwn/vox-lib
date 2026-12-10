using System.Net;
using System.Net.Http.Json;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Hosting;

/// <summary>
/// contracts/hosting.md section 6 and SC-010: which address the rate limiter
/// keys on, and which scheme the application believes it was reached over,
/// in each mode and against each header a caller could forge.
/// <para>
/// The limiter is observed, not the address: a client has a budget of
/// <see cref="SiteFixture.RequestsPerWindow"/> registrations, so two requests
/// share a budget exactly when the application sees one client address in them.
/// </para>
/// </summary>
public abstract class ClientAddressTestsBase(SiteFixture fixture)
{
    private static int _next;

    /// <summary>An address nothing else in the run has used, from the documentation ranges.</summary>
    protected static string Fresh() => $"203.0.113.{Interlocked.Increment(ref _next) % 250 + 1}";

    protected static string FreshV6() => $"2001:db8::{Interlocked.Increment(ref _next):x}";

    protected async Task<HttpStatusCode> RegisterAsync(params (string Name, string Value)[] headers)
    {
        using var client = fixture.CreateClientWithoutRedirects();
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/account/registrations")
        {
            Content = JsonContent.Create(new { }),
        };

        foreach (var (name, value) in headers)
        {
            request.Headers.Add(name, value);
        }

        return (await client.SendAsync(request)).StatusCode;
    }

    /// <summary>
    /// Spends one client's whole budget, one request per header set, and says
    /// whether the next request from the same header sets was refused.
    /// </summary>
    protected async Task<bool> BudgetIsSharedAsync(
        IReadOnlyList<(string Name, string Value)[]> requests)
    {
        Assert.Equal(SiteFixture.RequestsPerWindow + 1, requests.Count);

        for (var spent = 0; spent < SiteFixture.RequestsPerWindow; spent++)
        {
            Assert.NotEqual(HttpStatusCode.TooManyRequests, await RegisterAsync(requests[spent]));
        }

        return await RegisterAsync(requests[^1]) == HttpStatusCode.TooManyRequests;
    }

    protected static IReadOnlyList<(string Name, string Value)[]> Repeat(
        Func<int, (string Name, string Value)[]> headers) =>
        [.. Enumerable.Range(0, SiteFixture.RequestsPerWindow + 1).Select(headers)];
}

[Collection(SiteCollection.Name)]
public class FlyClientAddressTests(SiteFixture fixture) : ClientAddressTestsBase(fixture)
{
    private readonly SiteFixture _fixture = fixture;

    [Fact]
    public async Task Two_visitors_get_separate_budgets()
    {
        var first = Fresh();
        var second = FreshV6();

        Assert.True(await BudgetIsSharedAsync(Repeat(_ => [("Fly-Client-IP", first)])));

        Assert.NotEqual(HttpStatusCode.TooManyRequests, await RegisterAsync(("Fly-Client-IP", second)));
    }

    [Fact]
    public async Task X_forwarded_for_changes_nothing()
    {
        var client = Fresh();

        Assert.True(
            await BudgetIsSharedAsync(
                Repeat(i => [("Fly-Client-IP", client), ("X-Forwarded-For", $"198.51.100.{i}")])));
    }

    [Fact]
    public async Task Cloudflares_header_is_not_believed_without_cloudflare()
    {
        var client = Fresh();

        Assert.True(
            await BudgetIsSharedAsync(
                Repeat(i => [("Fly-Client-IP", client), ("CF-Connecting-IP", $"198.51.100.{i + 50}")])));
    }

    [Fact]
    public async Task What_names_no_visitor_leaves_the_connecting_address()
    {
        // An address that does not parse, and a list a caller can start
        // themselves, are not visitors: every one of these is the one
        // connecting address, which is the only one the application can vouch
        // for. They share a budget, so this is one test rather than two.
        Assert.True(
            await BudgetIsSharedAsync(
                Repeat(i => i % 2 == 0
                    ? [("Fly-Client-IP", $"not-an-address-{i}")]
                    : [("X-Forwarded-For", $"198.51.100.{i + 100}")])));
    }

    [Fact]
    public async Task The_scheme_comes_from_x_forwarded_proto_and_so_hsts_is_written()
    {
        using var client = _fixture.CreateClientWithoutRedirects();

        var secure = new HttpRequestMessage(HttpMethod.Get, "/books");
        secure.Headers.Add("X-Forwarded-Proto", "https");
        var plain = new HttpRequestMessage(HttpMethod.Get, "/books");
        plain.Headers.Add("X-Forwarded-Proto", "http");

        var https = await client.SendAsync(secure);
        var http = await client.SendAsync(plain);

        // No redirect either way: the proxy already forces https, and the
        // application must not answer a request it was told is https with one.
        Assert.Equal(HttpStatusCode.OK, https.StatusCode);
        Assert.Equal(HttpStatusCode.OK, http.StatusCode);
        Assert.True(https.Headers.Contains("Strict-Transport-Security"));
        Assert.False(http.Headers.Contains("Strict-Transport-Security"));
    }

    [Fact]
    public async Task A_value_that_is_not_a_scheme_is_ignored()
    {
        using var client = _fixture.CreateClientWithoutRedirects();
        var request = new HttpRequestMessage(HttpMethod.Get, "/books");
        request.Headers.Add("X-Forwarded-Proto", "gopher");

        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.False(response.Headers.Contains("Strict-Transport-Security"));
    }

    [Fact]
    public async Task The_antiforgery_cookie_the_page_reads_is_secure_behind_the_proxy()
    {
        using var client = _fixture.CreateClientWithoutRedirects();
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/account/antiforgery-token");
        request.Headers.Add("X-Forwarded-Proto", "https");

        var response = await client.SendAsync(request);

        var cookie = response.Headers
            .GetValues("Set-Cookie")
            .Single(value => value.StartsWith("XSRF-TOKEN=", StringComparison.Ordinal));

        Assert.Contains("secure", cookie, StringComparison.OrdinalIgnoreCase);
    }
}

[Collection(NoProxySiteCollection.Name)]
public class NoProxyClientAddressTests(NoProxySiteFixture fixture) : ClientAddressTestsBase(fixture)
{
    [Fact]
    public async Task Without_a_proxy_no_forwarded_header_makes_a_visitor()
    {
        Assert.True(await BudgetIsSharedAsync(Repeat(i => [("Fly-Client-IP", $"198.51.100.{i + 1}")])));
    }

    [Fact]
    public async Task Without_a_proxy_the_scheme_is_the_one_connected_over()
    {
        using var client = fixture.CreateClientWithoutRedirects();
        var request = new HttpRequestMessage(HttpMethod.Get, "/books");
        request.Headers.Add("X-Forwarded-Proto", "https");

        var response = await client.SendAsync(request);

        Assert.False(response.Headers.Contains("Strict-Transport-Security"));
    }
}

[Collection(CloudflareSiteCollection.Name)]
public class CloudflareClientAddressTests(CloudflareSiteFixture fixture) : ClientAddressTestsBase(fixture)
{
    [Fact]
    public async Task From_cloudflare_the_visitor_is_the_address_cloudflare_names()
    {
        // The same edge address in front of every request: only the named
        // visitor tells them apart.
        var edge = "173.245.48.10";
        var visitor = Fresh();
        var other = FreshV6();

        Assert.True(
            await BudgetIsSharedAsync(
                Repeat(_ => [("Fly-Client-IP", edge), ("CF-Connecting-IP", visitor)])));

        Assert.NotEqual(
            HttpStatusCode.TooManyRequests,
            await RegisterAsync(("Fly-Client-IP", edge), ("CF-Connecting-IP", other)));
    }

    [Fact]
    public async Task A_visitor_who_bypasses_cloudflare_cannot_claim_another_address()
    {
        // 203.0.113.x is not Cloudflare's, so the header is a forgery and the
        // address the platform saw is the visitor.
        var visitor = Fresh();

        Assert.True(
            await BudgetIsSharedAsync(
                Repeat(i => [("Fly-Client-IP", visitor), ("CF-Connecting-IP", $"198.51.100.{i + 1}")])));
    }
}
