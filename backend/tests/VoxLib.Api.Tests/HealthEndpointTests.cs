using System.Net;
using System.Net.Http.Json;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests;

[Collection(CatalogueCollection.Name)]
public class HealthEndpointTests(CatalogueApiFixture fixture)
{
    private readonly HttpClient _client = fixture.CreateClient();

    [Fact]
    public async Task Health_returns_ok()
    {
        var response = await _client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<HealthResponse>();
        Assert.NotNull(body);
        Assert.Equal("ok", body.Status);
    }

    [Fact]
    public async Task Health_names_the_revision_and_says_development_when_none_was_built_in()
    {
        var body = await _client.GetFromJsonAsync<HealthResponse>("/health");

        Assert.NotNull(body);
        Assert.Equal("development", body.Revision);
    }

    [Fact]
    public async Task Health_is_not_marked_noindex()
    {
        // The probe is not a page and not an API resource, and an indexing header
        // on it would be a rule with nothing to say (contracts/hosting.md section 5).
        var response = await _client.GetAsync("/health");

        Assert.False(response.Headers.Contains("X-Robots-Tag"));
    }

    private sealed record HealthResponse(string Status, DateTimeOffset Utc, string Revision);
}
