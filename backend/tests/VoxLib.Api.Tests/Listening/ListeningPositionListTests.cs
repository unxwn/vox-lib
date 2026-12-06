using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.Listening;

/// <summary>
/// The collection over the caller's listening positions (008 research R3):
/// only the positions 005 would offer, filtered by finished, newest first, cut
/// by limit after the hidden ones are gone, each carrying its whole book.
/// </summary>
[Collection(AccountCollection.Name)]
public class ListeningPositionListTests(AccountApiFixture fixture)
{
    private const string CollectionPath = "/api/account/listening-positions";

    private static readonly DateTimeOffset Reached =
        new DateTimeOffset(2026, 12, 6, 10, 0, 0, TimeSpan.Zero);

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task An_anonymous_caller_cannot_list_positions()
    {
        var client = fixture.CreateSeparateBrowser();

        var response = await client.GetAsync(CollectionPath);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Nothing_is_listed_before_anything_is_reported()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        Assert.Empty(await ListAsync(client, string.Empty));
    }

    [Fact]
    public async Task Finished_filters_and_the_order_is_newest_first()
    {
        var (client, oldest, middle, finished) = await ThreeBooksAsync();

        Assert.Equal(
            [middle, oldest],
            Slugs(await ListAsync(client, "?finished=false")));

        Assert.Equal(
            [finished],
            Slugs(await ListAsync(client, "?finished=true")));

        Assert.Equal(
            [finished, middle, oldest],
            Slugs(await ListAsync(client, string.Empty)));
    }

    [Fact]
    public async Task Limit_keeps_the_newest()
    {
        var (client, _, middle, finished) = await ThreeBooksAsync();

        Assert.Equal([finished], Slugs(await ListAsync(client, "?limit=1")));
        Assert.Equal([middle], Slugs(await ListAsync(client, "?finished=false&limit=1")));
    }

    [Theory]
    [InlineData("?limit=0")]
    [InlineData("?limit=101")]
    [InlineData("?limit=-1")]
    [InlineData("?limit=abc")]
    [InlineData("?finished=maybe")]
    public async Task A_limit_outside_one_to_a_hundred_or_a_parameter_that_does_not_parse_is_refused(
        string query)
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.GetAsync(CollectionPath + query);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(100)]
    public async Task A_limit_of_one_to_a_hundred_is_accepted(int limit)
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.GetAsync($"{CollectionPath}?limit={limit}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task A_limit_out_of_range_names_the_field()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.GetAsync($"{CollectionPath}?limit=0");
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();

        Assert.True(problem.GetProperty("errors").TryGetProperty("limit", out _));
    }

    /// <summary>
    /// 005's three rules, applied before the limit: a draft book, a book that
    /// has lost its recording and a chapter that no longer exists each hide
    /// their position, and none takes a place under the limit.
    /// </summary>
    [Fact]
    public async Task Hidden_positions_are_left_out_and_take_no_place_under_the_limit()
    {
        var visible = await Positions.CreateBookAsync(fixture);
        var draft = await Positions.CreateBookAsync(fixture);
        var unrecorded = await Positions.CreateBookAsync(fixture);
        var chapterless = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        // The visible one is the oldest, so every hidden one would come first.
        await Report(client, visible.Slug, 1, Reached);
        await Report(client, draft.Slug, 1, Reached.AddMinutes(1));
        await Report(client, unrecorded.Slug, 1, Reached.AddMinutes(2));
        await Report(client, chapterless.Slug, 2, Reached.AddMinutes(3));

        await fixture.ReadAsync(database => database.Books
            .Where(book => book.Id == draft.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(
                book => book.PublicationState,
                PublicationState.Draft)));

        await fixture.ReadAsync(database => database.Chapters
            .Where(chapter => chapter.Id == unrecorded.ChapterIds[0])
            .ExecuteUpdateAsync(set => set.SetProperty(
                chapter => chapter.RecordingKey,
                (string?)null)));

        await fixture.ReadAsync(database => database.Chapters
            .Where(chapter => chapter.Id == chapterless.ChapterIds[1])
            .ExecuteDeleteAsync());

        Assert.Equal([visible.Slug], Slugs(await ListAsync(client, string.Empty)));
        Assert.Equal([visible.Slug], Slugs(await ListAsync(client, "?finished=false&limit=1")));

        // Hidden, not deleted: publishing again brings the position back.
        await fixture.ReadAsync(database => database.Books
            .Where(book => book.Id == draft.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(
                book => book.PublicationState,
                PublicationState.Published)));

        Assert.Equal([draft.Slug, visible.Slug], Slugs(await ListAsync(client, string.Empty)));
    }

    /// <summary>FR-022 and SC-007.</summary>
    [Fact]
    public async Task One_account_never_sees_another_accounts_positions()
    {
        var (mine, _, _, _) = await ThreeBooksAsync();
        var (theirs, _) = await Accounts.SignedInAsync(fixture);

        Assert.NotEmpty(await ListAsync(mine, string.Empty));
        Assert.Empty(await ListAsync(theirs, string.Empty));
    }

    /// <summary>
    /// Research R3: the item carries the whole book, so a card can resume it
    /// without a second request, and the position is exactly what the per-book
    /// read returns, so the two cannot disagree.
    /// </summary>
    [Fact]
    public async Task Each_item_carries_its_book_and_the_same_position_as_the_per_book_read()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);
        const string Slug = SeededCatalogue.RecordedSlug;

        await Report(client, Slug, 3, Reached, offsetSeconds: 750);

        var item = Assert.Single(await ListAsync(client, string.Empty));
        var book = item.GetProperty("book");
        var chapters = book.GetProperty("chapters").EnumerateArray().ToList();

        Assert.Equal(Slug, book.GetProperty("slug").GetString());
        Assert.True(book.GetProperty("hasRecording").GetBoolean());
        Assert.Equal(SeededCatalogue.RecordedChapterCount, chapters.Count);
        Assert.Equal(
            Enumerable.Range(1, SeededCatalogue.RecordedChapterCount),
            chapters.Select(chapter => chapter.GetProperty("position").GetInt32()));
        Assert.All(chapters, chapter =>
        {
            Assert.False(string.IsNullOrEmpty(chapter.GetProperty("title").GetString()));
            Assert.True(chapter.GetProperty("runningTimeSeconds").GetInt32() > 0);
        });

        Assert.Equal(
            await Positions.ReadAsync(client, Slug),
            item.GetProperty("position").Deserialize<Positions.Saved>(Json));
    }

    [Fact]
    public async Task Positions_are_neither_cached_nor_indexed()
    {
        var anonymous = fixture.CreateSeparateBrowser();
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var responses = new[]
        {
            await anonymous.GetAsync(CollectionPath),
            await client.GetAsync(CollectionPath),
            await client.GetAsync($"{CollectionPath}?limit=0"),
        };

        foreach (var response in responses)
        {
            Assert.True(response.Headers.CacheControl?.NoStore, $"{response.StatusCode}");
            Assert.Equal("noindex", Assert.Single(response.Headers.GetValues("X-Robots-Tag")));
        }
    }

    /// <summary>
    /// One account with positions in three books of its own: the oldest and a
    /// newer one in progress, and the newest finished.
    /// </summary>
    private async Task<(HttpClient Client, string Oldest, string Middle, string Finished)> ThreeBooksAsync()
    {
        var oldest = await Positions.CreateBookAsync(fixture);
        var middle = await Positions.CreateBookAsync(fixture);
        var finished = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        // Reported out of order, so the order read back is the server's.
        await Report(client, middle.Slug, 2, Reached.AddMinutes(1));
        await Report(client, finished.Slug, 2, Reached.AddMinutes(2), finished: true);
        await Report(client, oldest.Slug, 1, Reached);

        return (client, oldest.Slug, middle.Slug, finished.Slug);
    }

    private static async Task Report(
        HttpClient client,
        string slug,
        int chapterPosition,
        DateTimeOffset updatedAt,
        int offsetSeconds = 30,
        bool finished = false)
    {
        var response = await Positions.PutAsync(
            client,
            slug,
            chapterPosition,
            offsetSeconds,
            finished,
            updatedAt);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    private static async Task<JsonElement[]> ListAsync(HttpClient client, string query)
    {
        var response = await client.GetAsync(CollectionPath + query);

        response.EnsureSuccessStatusCode();

        var body = await response.Content.ReadFromJsonAsync<JsonElement>();

        return [.. body.GetProperty("items").EnumerateArray()];
    }

    private static string[] Slugs(IEnumerable<JsonElement> items) =>
        [.. items.Select(item => item.GetProperty("book").GetProperty("slug").GetString()!)];
}
