using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Listening;

/// <summary>
/// Taking a book off «Продовжити слухати» and putting it back (023 research R1, R2 and R4): a flag
/// on the position, cleared by any newer report, never touching the time of the listen, and held
/// to the same rules as the account's other writes.
/// </summary>
[Collection(AccountCollection.Name)]
public class HiddenPositionsTests(AccountApiFixture fixture)
{
    private const string CollectionPath = "/api/account/listening-positions";

    private const string Shown = "?finished=false&hidden=false";

    private static readonly DateTimeOffset Reached =
        new DateTimeOffset(2026, 12, 6, 10, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task A_hidden_book_leaves_the_shown_list_and_stays_in_the_unfiltered_one()
    {
        var (client, first, second) = await TwoBooksAsync();

        Assert.Equal(HttpStatusCode.NoContent, (await Positions.HideAsync(client, first.Slug)).StatusCode);

        Assert.Equal([second.Slug], Slugs(await ListAsync(client, Shown)));
        Assert.Equal([first.Slug], Slugs(await ListAsync(client, "?hidden=true")));

        var all = await ListAsync(client, string.Empty);

        Assert.Equal([second.Slug, first.Slug], Slugs(all));
        Assert.Equal(
            [false, true],
            all.Select(item => item.GetProperty("position").GetProperty("hidden").GetBoolean()));
    }

    [Fact]
    public async Task The_single_read_still_returns_a_hidden_position()
    {
        var (client, first, _) = await TwoBooksAsync();

        await Positions.HideAsync(client, first.Slug);

        var saved = await Positions.ReadAsync(client, first.Slug);

        Assert.NotNull(saved);
        Assert.True(saved.Hidden);
        Assert.Equal(1, saved.ChapterPosition);
    }

    [Fact]
    public async Task Hiding_and_showing_do_not_change_the_time_of_the_listen_or_the_order()
    {
        var (client, first, second) = await TwoBooksAsync();
        var before = await Positions.ReadAsync(client, first.Slug);

        await Positions.HideAsync(client, first.Slug);
        await Positions.ShowAsync(client, first.Slug);

        var after = await Positions.ReadAsync(client, first.Slug);

        Assert.NotNull(before);
        Assert.NotNull(after);
        Assert.Equal(before.UpdatedAt, after.UpdatedAt);
        Assert.False(after.Hidden);
        Assert.Equal([second.Slug, first.Slug], Slugs(await ListAsync(client, Shown)));
    }

    [Fact]
    public async Task A_newer_report_shows_the_book_again_and_an_older_one_does_not()
    {
        var (client, first, _) = await TwoBooksAsync();

        await Positions.HideAsync(client, first.Slug);

        // Reported before the stored one: replayed from an offline queue, not a new listen.
        await Report(client, first.Slug, Reached.AddMinutes(-5));

        Assert.True((await Positions.ReadAsync(client, first.Slug))!.Hidden);

        await Report(client, first.Slug, Reached.AddMinutes(10));

        Assert.False((await Positions.ReadAsync(client, first.Slug))!.Hidden);
        Assert.Contains(first.Slug, Slugs(await ListAsync(client, Shown)));
    }

    [Fact]
    public async Task Hiding_and_showing_are_idempotent()
    {
        var (client, first, _) = await TwoBooksAsync();

        Assert.Equal(HttpStatusCode.NoContent, (await Positions.ShowAsync(client, first.Slug)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Positions.HideAsync(client, first.Slug)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Positions.HideAsync(client, first.Slug)).StatusCode);
        Assert.True((await Positions.ReadAsync(client, first.Slug))!.Hidden);

        Assert.Equal(HttpStatusCode.NoContent, (await Positions.ShowAsync(client, first.Slug)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Positions.ShowAsync(client, first.Slug)).StatusCode);
        Assert.False((await Positions.ReadAsync(client, first.Slug))!.Hidden);
    }

    [Fact]
    public async Task A_book_never_listened_to_answers_no_position()
    {
        var never = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var hide = await Positions.HideAsync(client, never.Slug);
        var show = await Positions.ShowAsync(client, never.Slug);

        Assert.Equal(HttpStatusCode.NotFound, hide.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, show.StatusCode);
        Assert.Equal("no-position", await TitleAsync(hide));
        Assert.Equal("no-position", await TitleAsync(show));
    }

    [Fact]
    public async Task An_unknown_book_or_one_with_no_recording_answers_no_book()
    {
        var unrecorded = await Positions.CreateBookAsync(fixture, recorded: false);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var unknown = await Positions.HideAsync(client, "no-such-book-at-all");
        var silent = await Positions.ShowAsync(client, unrecorded.Slug);

        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        Assert.Equal("no-book", await TitleAsync(unknown));
        Assert.Equal(HttpStatusCode.NotFound, silent.StatusCode);
        Assert.Equal("no-book", await TitleAsync(silent));
    }

    [Fact]
    public async Task An_anonymous_caller_is_refused()
    {
        var client = fixture.CreateSeparateBrowser();

        Assert.Equal(HttpStatusCode.Unauthorized, (await Positions.HideAsync(client, SeededCatalogue.RecordedSlug)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Positions.ShowAsync(client, SeededCatalogue.RecordedSlug)).StatusCode);
    }

    [Fact]
    public async Task A_write_without_the_antiforgery_token_is_refused_and_changes_nothing()
    {
        var (client, first, _) = await TwoBooksAsync();

        var hide = await Positions.HideAsync(client, first.Slug, withToken: false);

        Assert.Equal(HttpStatusCode.BadRequest, hide.StatusCode);
        Assert.False((await Positions.ReadAsync(client, first.Slug))!.Hidden);

        await Positions.HideAsync(client, first.Slug);

        var show = await Positions.ShowAsync(client, first.Slug, withToken: false);

        Assert.Equal(HttpStatusCode.BadRequest, show.StatusCode);
        Assert.True((await Positions.ReadAsync(client, first.Slug))!.Hidden);
    }

    [Fact]
    public async Task Hiding_is_the_callers_own_and_leaves_another_accounts_list_alone()
    {
        var (mine, first, _) = await TwoBooksAsync();
        var (theirs, _) = await Accounts.SignedInAsync(fixture);

        await Report(theirs, first.Slug, Reached);
        await Positions.HideAsync(mine, first.Slug);

        Assert.Equal([first.Slug], Slugs(await ListAsync(theirs, Shown)));
        Assert.False((await Positions.ReadAsync(theirs, first.Slug))!.Hidden);
    }

    [Fact]
    public async Task Hiding_comes_before_the_limit()
    {
        var books = new List<Positions.OwnBook>();

        for (var i = 0; i < 5; i++)
        {
            books.Add(await Positions.CreateBookAsync(fixture));
        }

        var (client, _) = await Accounts.SignedInAsync(fixture);

        for (var i = 0; i < books.Count; i++)
        {
            await Report(client, books[i].Slug, Reached.AddMinutes(i));
        }

        // The newest is hidden, so under a limit of four it must not take a place.
        await Positions.HideAsync(client, books[4].Slug);

        var shown = Slugs(await ListAsync(client, Shown + "&limit=4"));

        Assert.Equal(4, shown.Length);
        Assert.DoesNotContain(books[4].Slug, shown);
        Assert.Equal([books[3].Slug, books[2].Slug, books[1].Slug, books[0].Slug], shown);
    }

    private async Task<(HttpClient Client, Positions.OwnBook First, Positions.OwnBook Second)> TwoBooksAsync()
    {
        var first = await Positions.CreateBookAsync(fixture);
        var second = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await Report(client, first.Slug, Reached);
        await Report(client, second.Slug, Reached.AddMinutes(1));

        return (client, first, second);
    }

    private static async Task Report(HttpClient client, string slug, DateTimeOffset updatedAt)
    {
        var response = await Positions.PutAsync(client, slug, 1, 30, finished: false, updatedAt);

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

    private static async Task<string?> TitleAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("title").GetString();
}
