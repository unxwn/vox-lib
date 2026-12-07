using System.Net;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Hosting;

/// <summary>
/// The platform's health check does not send the public host name, and production
/// refuses every host but the configured ones, so the check would be answered 400
/// and no release would ever be called healthy. <c>/health</c> is answered whatever
/// the host; everything else is still refused.
/// </summary>
[Collection(SiteCollection.Name)]
public class HostFilteringTests(SiteFixture fixture)
{
    private async Task<HttpStatusCode> GetAsync(string path, string host)
    {
        using var client = fixture.CreateClientWithoutRedirects();
        var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Host = host;

        return (await client.SendAsync(request)).StatusCode;
    }

    [Fact]
    public async Task Health_answers_whatever_host_the_check_sends()
    {
        Assert.Equal(HttpStatusCode.OK, await GetAsync("/health", "172.19.2.10:8080"));
    }

    [Fact]
    public async Task Any_other_address_is_still_refused_for_an_unknown_host()
    {
        Assert.Equal(HttpStatusCode.BadRequest, await GetAsync("/books", "172.19.2.10:8080"));
        Assert.Equal(HttpStatusCode.BadRequest, await GetAsync("/api/books?page=1", "evil.example"));
    }

    [Fact]
    public async Task The_configured_host_is_served_as_before()
    {
        Assert.Equal(HttpStatusCode.OK, await GetAsync("/health", "localhost"));
        Assert.Equal(HttpStatusCode.OK, await GetAsync("/books", "localhost"));
    }
}
