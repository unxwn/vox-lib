using System.IO.Compression;
using System.Net;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Hosting;

/// <summary>
/// Every row of contracts/hosting.md sections 2 and 3: how the production host
/// resolves an address, and how it answers.
/// </summary>
[Collection(SiteCollection.Name)]
public class SiteHostingTests(SiteFixture fixture)
{
    private readonly HttpClient _client = fixture.CreateClient();

    private async Task<HttpResponseMessage> SendAsync(
        string path,
        HttpMethod? method = null,
        params (string Name, string Value)[] headers)
    {
        // The default client follows redirects, and the redirect is the answer.
        using var client = fixture.CreateClientWithoutRedirects();
        var request = new HttpRequestMessage(method ?? HttpMethod.Get, path);

        foreach (var (name, value) in headers)
        {
            request.Headers.TryAddWithoutValidation(name, value);
        }

        return await client.SendAsync(request);
    }

    [Fact]
    public async Task A_redirect_comes_first_and_carries_the_query_over()
    {
        var response = await SendAsync("/page/3?x=1");

        Assert.Equal(HttpStatusCode.MovedPermanently, response.StatusCode);
        Assert.Equal("/books/page/3?x=1", response.Headers.Location?.OriginalString);
    }

    [Theory]
    [InlineData("/", "<h1>Test site</h1>")]
    [InlineData("/books", "<h1>Books</h1>")]
    [InlineData("/books/", "<h1>Books</h1>")]
    [InlineData("/books/a-book", "<h1>A book</h1>")]
    [InlineData("/books/a-book/", "<h1>A book</h1>")]
    [InlineData("/index.html", "<h1>Test site</h1>")]
    public async Task A_generated_document_is_served_with_or_without_a_trailing_slash(
        string path,
        string expected)
    {
        var response = await SendAsync(path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html; charset=utf-8", response.Content.Headers.ContentType?.ToString());
        Assert.Contains(expected, await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task A_file_is_served_as_the_file()
    {
        var response = await SendAsync("/assets/app-abc123.js");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("a hashed build asset", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task A_missing_file_is_a_plain_404_and_not_the_page()
    {
        var response = await SendAsync("/covers/missing.svg");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("text/plain; charset=utf-8", response.Content.Headers.ContentType?.ToString());
        Assert.Equal("Not found", await response.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData("/account")]
    [InlineData("/search")]
    [InlineData("/books/no-such-book")]
    public async Task An_address_that_is_not_generated_gets_the_fallback_document(string path)
    {
        var response = await SendAsync(path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("fallback document", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Route_data_is_served_as_text_x_script()
    {
        var response = await SendAsync("/books.data");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/x-script", response.Content.Headers.ContentType?.MediaType);
    }

    [Theory]
    [InlineData("/assets/no-such-file")]
    [InlineData("/assets/")]
    [InlineData("/fonts/no-such-font")]
    public async Task The_fallback_document_is_never_given_a_files_policy_by_its_address(string path)
    {
        var response = await SendAsync(path);

        Assert.Equal("no-cache", response.Headers.CacheControl?.ToString());
    }

    [Fact]
    public async Task Hashed_build_output_may_be_kept_for_a_year()
    {
        var response = await SendAsync("/assets/app-abc123.js");

        Assert.Equal(
            "public, max-age=31536000, immutable",
            response.Headers.CacheControl?.ToString());
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/books")]
    [InlineData("/account")]
    [InlineData("/books.data")]
    [InlineData("/sitemap.xml")]
    [InlineData("/robots.txt")]
    [InlineData("/site-rules.json")]
    public async Task What_a_release_changes_is_revalidated_with_an_etag(string path)
    {
        var response = await SendAsync(path);

        Assert.Equal("no-cache", response.Headers.CacheControl?.ToString());
        Assert.NotNull(response.Headers.ETag);
    }

    [Theory]
    [InlineData("/fonts/x.woff2")]
    [InlineData("/favicon.svg")]
    public async Task Fonts_and_the_icon_are_kept_for_a_day(string path)
    {
        var response = await SendAsync(path);

        Assert.Equal("public, max-age=86400", response.Headers.CacheControl?.ToString());
    }

    [Fact]
    public async Task A_matching_etag_is_answered_with_304_and_no_body()
    {
        var first = await SendAsync("/books");
        var tag = first.Headers.ETag!.ToString();

        var second = await SendAsync("/books", headers: ("If-None-Match", tag));

        Assert.Equal(HttpStatusCode.NotModified, second.StatusCode);
        Assert.Empty(await second.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task A_document_is_compressed_with_brotli_when_the_client_accepts_it()
    {
        var response = await SendAsync("/books", headers: ("Accept-Encoding", "br, gzip"));

        Assert.Equal(["br"], response.Content.Headers.ContentEncoding);

        await using var body = await response.Content.ReadAsStreamAsync();
        await using var brotli = new BrotliStream(body, CompressionMode.Decompress);
        using var text = new StreamReader(brotli);

        Assert.Contains("<h1>Books</h1>", await text.ReadToEndAsync());
    }

    [Fact]
    public async Task Gzip_is_the_fallback_and_identity_is_the_default()
    {
        var gzip = await SendAsync("/books", headers: ("Accept-Encoding", "gzip"));
        var none = await SendAsync("/books");

        Assert.Equal(["gzip"], gzip.Content.Headers.ContentEncoding);
        Assert.Empty(none.Content.Headers.ContentEncoding);
    }

    [Fact]
    public async Task A_font_is_never_compressed()
    {
        var response = await SendAsync("/fonts/x.woff2", headers: ("Accept-Encoding", "br"));

        Assert.Empty(response.Content.Headers.ContentEncoding);
    }

    [Fact]
    public async Task The_api_is_never_compressed()
    {
        var response = await SendAsync("/api/books?page=1", headers: ("Accept-Encoding", "br, gzip"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Empty(response.Content.Headers.ContentEncoding);
    }

    [Fact]
    public async Task Any_other_method_is_refused_with_405()
    {
        var response = await SendAsync("/books", HttpMethod.Post);

        Assert.Equal(HttpStatusCode.MethodNotAllowed, response.StatusCode);
    }

    [Fact]
    public async Task A_head_request_gets_the_headers_and_no_body()
    {
        var response = await SendAsync("/books", HttpMethod.Head);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Empty(await response.Content.ReadAsByteArrayAsync());
    }

    [Theory]
    [InlineData("/..%2fappsettings.json")]
    [InlineData("/assets/..%5cappsettings.json")]
    [InlineData("/assets/%5capp-abc123.js")]
    public async Task An_address_that_could_leave_the_root_is_refused_with_400(string path)
    {
        var response = await SendAsync(path);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task The_api_and_the_probe_are_still_answered_by_their_endpoints()
    {
        var books = await SendAsync("/api/books?page=1");
        var health = await SendAsync("/health");
        var unknown = await SendAsync("/api/no-such-resource");

        Assert.Equal(HttpStatusCode.OK, books.StatusCode);
        Assert.Equal("application/json", books.Content.Headers.ContentType?.MediaType);
        Assert.Equal(HttpStatusCode.OK, health.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }
}
