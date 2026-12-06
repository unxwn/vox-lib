using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Listening;

/// <summary>
/// SC-005 and FR-010, FR-014: an address for one chapter's recording goes only to
/// somebody signed in, names that chapter's object and no other, and lives for
/// fifteen minutes. Presigning touches no network, so all of this runs without
/// storage.
/// </summary>
[Collection(AccountCollection.Name)]
public class RecordingAccessTests(AccountApiFixture fixture)
{
    private const string Path = $"/api/books/{SeededCatalogue.RecordedSlug}/chapters/2/recording";

    [Fact]
    public async Task An_anonymous_caller_gets_no_address()
    {
        var response = await fixture.CreateSeparateBrowser().GetAsync(Path);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData("no-such-book", 1)]
    [InlineData(SeededCatalogue.RecordedSlug, SeededCatalogue.RecordedChapterCount + 1)]
    [InlineData(SeededCatalogue.CompiledSlug, 1)]
    public async Task There_is_one_not_found_for_a_missing_book_chapter_or_recording(
        string slug,
        int position)
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.GetAsync($"/api/books/{slug}/chapters/{position}/recording");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task A_signed_in_caller_gets_a_fifteen_minute_address_for_that_chapter_only()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.GetAsync(Path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var grant = await response.Content.ReadFromJsonAsync<Grant>(
            new JsonSerializerOptions(JsonSerializerDefaults.Web));

        Assert.NotNull(grant);
        Assert.Equal(900, grant.ExpiresInSeconds);

        var configuration = fixture.Services.GetRequiredService<IConfiguration>();
        var storage = new Uri(configuration["Audio:ServiceUrl"]!);
        var bucket = configuration["Audio:Bucket"]!;
        var keys = await RecordedKeysAsync();
        var url = new Uri(grant.Url);

        // The scheme is the one AWSSDK.S3 gets wrong by default (research R2).
        Assert.Equal(storage.Scheme, url.Scheme);
        Assert.Equal(storage.Authority, url.Authority);
        Assert.Equal($"/{bucket}/{keys[1]}", url.AbsolutePath);
        Assert.Contains("X-Amz-Expires=900", url.Query, StringComparison.Ordinal);

        foreach (var other in keys.Where((_, index) => index != 1))
        {
            Assert.DoesNotContain(other, grant.Url, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task The_address_is_neither_cached_nor_indexed()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.GetAsync(Path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore);
        Assert.Equal("noindex", Assert.Single(response.Headers.GetValues("X-Robots-Tag")));
    }

    /// <summary>The keys of the recorded book's chapters, in position order.</summary>
    private Task<List<string>> RecordedKeysAsync() =>
        fixture.ReadAsync(database => database.Chapters
            .Where(chapter => chapter.Book!.Slug == SeededCatalogue.RecordedSlug)
            .OrderBy(chapter => chapter.Position)
            .Select(chapter => chapter.RecordingKey!)
            .ToListAsync());

    private sealed record Grant(string Url, int ExpiresInSeconds);
}

/// <summary>
/// A server whose audio storage is not configured still serves the catalogue,
/// and says plainly that it cannot issue an address.
/// </summary>
public class RecordingAccessWithoutStorageTests(UnconfiguredAudioFixture fixture)
    : IClassFixture<UnconfiguredAudioFixture>
{
    [Fact]
    public async Task The_grant_is_unavailable_rather_than_an_error()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.GetAsync(
            $"/api/books/{SeededCatalogue.RecordedSlug}/chapters/1/recording");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
    }
}
