using System.Net;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Hosting;

/// <summary>
/// contracts/hosting.md section 5, FR-008 and Principle IV: every route that is
/// an application rather than a catalogue page says it is not to be indexed. Since
/// 2026-12-11 the catalogue says so as well, until the rights to its books are
/// settled; only the probe is unmarked.
/// </summary>
[Collection(SiteCollection.Name)]
public class IndexingTests(SiteFixture fixture)
{
    private async Task<HttpResponseMessage> GetAsync(string path)
    {
        using var client = fixture.CreateClientWithoutRedirects();

        return await client.GetAsync(path);
    }

    [Theory]
    [InlineData("/api/books?page=1", HttpStatusCode.OK)]
    [InlineData("/api/no-such-resource", HttpStatusCode.NotFound)]
    [InlineData("/api/books/no-such-book", HttpStatusCode.NotFound)]
    [InlineData("/api/books?page=abc", HttpStatusCode.BadRequest)]
    public async Task Everything_under_api_is_noindex_errors_included(
        string path,
        HttpStatusCode expected)
    {
        var response = await GetAsync(path);

        Assert.Equal(expected, response.StatusCode);
        Assert.Equal("noindex", response.Headers.GetValues("X-Robots-Tag").Single());
    }

    [Theory]
    [InlineData("/account")]
    [InlineData("/search")]
    [InlineData("/sign-in")]
    public async Task The_fallback_document_is_noindex(string path)
    {
        var response = await GetAsync(path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("noindex", response.Headers.GetValues("X-Robots-Tag").Single());
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/books")]
    [InlineData("/books/a-book")]
    [InlineData("/robots.txt")]
    [InlineData("/sitemap.xml")]
    [InlineData("/assets/app-abc123.js")]
    public async Task While_the_site_is_closed_the_catalogue_is_noindex_too(string path)
    {
        var response = await GetAsync(path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("noindex", response.Headers.GetValues("X-Robots-Tag").Single());
    }

    [Fact]
    public async Task The_probe_is_not_marked()
    {
        var response = await GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.False(response.Headers.Contains("X-Robots-Tag"));
    }
}
