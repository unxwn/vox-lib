using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Api.Tests.Listening;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.History;

/// <summary>
/// The listening history across books (021 contracts/api.md): one list, newest
/// first, paged by a cursor, of the caller's own events on published books.
/// </summary>
[Collection(AccountCollection.Name)]
public class ListeningHistoryAcrossBooksTests(AccountApiFixture fixture)
{
    private const string Path = "/api/account/listening-history";

    [Fact]
    public async Task Events_on_two_books_are_one_list_newest_first_with_each_book_once()
    {
        var first = await Positions.CreateBookAsync(fixture);
        var second = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await History.AccountIdAsync(fixture, email);
        var now = History.Ago(TimeSpan.FromMinutes(5));

        await Insert(accountId, first.Id, now.AddMinutes(-3));
        await Insert(accountId, second.Id, now.AddMinutes(-2));
        await Insert(accountId, first.Id, now.AddMinutes(-1));

        var page = await ReadAsync(client, string.Empty);

        Assert.Equal([first.Slug, second.Slug, first.Slug], page.Items.Select(item => item.BookSlug));
        Assert.Equal(
            [now.AddMinutes(-1), now.AddMinutes(-2), now.AddMinutes(-3)],
            page.Items.Select(item => item.Event.EndedAt));
        Assert.Equal([first.Slug, second.Slug], page.Books.Select(book => book.Slug));
        Assert.Null(page.Next);
        Assert.NotEmpty(page.Books[0].Chapters);
    }

    [Fact]
    public async Task A_hundred_and_twenty_events_come_in_pages_of_fifty_fifty_and_twenty_with_none_twice_or_missed()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await History.AccountIdAsync(fixture, email);
        var newest = History.Ago(TimeSpan.FromMinutes(5));

        // Every third event shares its end with the one before, so the cursor
        // has to break ties by id as the list does.
        var inserted = await fixture.ReadAsync(async database =>
        {
            database.ListeningEvents.AddRange(
                Enumerable.Range(0, 120).Select(index => History.Row(accountId, book.Id, newest.AddMinutes(-(index / 3)))));

            await database.SaveChangesAsync();

            return await database.ListeningEvents
                .Where(row => row.AccountId == accountId)
                .OrderByDescending(row => row.EndedAt)
                .ThenByDescending(row => row.Id)
                .Select(row => row.Id)
                .ToListAsync();
        });

        var sizes = new List<int>();
        var seen = new List<Guid>();
        string? cursor = null;

        do
        {
            var page = await ReadAsync(client, cursor is null ? string.Empty : $"?cursor={cursor}");

            sizes.Add(page.Items.Length);
            seen.AddRange(page.Items.Select(item => item.Event.Id));
            cursor = page.Next;
        }
        while (cursor is not null);

        Assert.Equal([50, 50, 20], sizes);
        Assert.Equal(inserted, seen);
    }

    [Fact]
    public async Task An_event_older_than_ninety_days_is_not_listed()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await History.AccountIdAsync(fixture, email);

        await Insert(accountId, book.Id, History.Ago(TimeSpan.FromDays(91)));
        await Insert(accountId, book.Id, History.Ago(TimeSpan.FromDays(89)));

        var page = await ReadAsync(client, string.Empty);

        Assert.Single(page.Items);
    }

    [Fact]
    public async Task Another_accounts_events_are_never_listed()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var (_, otherEmail) = await Accounts.SignedInAsync(fixture);
        var other = await History.AccountIdAsync(fixture, otherEmail);

        await Insert(other, book.Id, History.Ago(TimeSpan.FromMinutes(5)));

        var page = await ReadAsync(client, string.Empty);

        Assert.Empty(page.Items);
        Assert.Empty(page.Books);
        Assert.Null(page.Next);
    }

    [Fact]
    public async Task A_withdrawn_books_events_are_not_listed_and_come_back_with_the_book()
    {
        var shown = await Positions.CreateBookAsync(fixture);
        var withdrawn = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await History.AccountIdAsync(fixture, email);

        await Insert(accountId, shown.Id, History.Ago(TimeSpan.FromMinutes(5)));
        await Insert(accountId, withdrawn.Id, History.Ago(TimeSpan.FromMinutes(4)));
        await SetStateAsync(withdrawn.Id, PublicationState.Draft);

        var page = await ReadAsync(client, string.Empty);

        Assert.Equal([shown.Slug], page.Items.Select(item => item.BookSlug));
        Assert.Equal([shown.Slug], page.Books.Select(book => book.Slug));

        await SetStateAsync(withdrawn.Id, PublicationState.Published);

        Assert.Equal(2, (await ReadAsync(client, string.Empty)).Items.Length);
    }

    [Fact]
    public async Task Without_a_session_it_is_unauthorised_and_a_malformed_cursor_is_a_bad_request()
    {
        var anonymous = fixture.CreateSeparateBrowser();
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var refused = await anonymous.GetAsync(Path);

        Assert.Equal(HttpStatusCode.Unauthorized, refused.StatusCode);
        Assert.True(refused.Headers.CacheControl?.NoStore);

        foreach (var bad in new[] { "not-a-cursor", "MTox", "bm9wZQ" })
        {
            var response = await client.GetAsync($"{Path}?cursor={bad}");

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            Assert.True(response.Headers.CacheControl?.NoStore);
        }
    }

    [Fact]
    public async Task Every_answer_carries_no_store()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.GetAsync(Path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore);
    }

    private Task Insert(Guid accountId, Guid bookId, DateTimeOffset endedAt) =>
        fixture.ReadAsync(async database =>
        {
            database.ListeningEvents.Add(History.Row(accountId, bookId, endedAt));

            return await database.SaveChangesAsync();
        });

    private Task SetStateAsync(Guid bookId, PublicationState state) =>
        fixture.ReadAsync(database => database.Books
            .Where(book => book.Id == bookId)
            .ExecuteUpdateAsync(set => set.SetProperty(book => book.PublicationState, state)));

    private static async Task<AcrossBooks> ReadAsync(HttpClient client, string query)
    {
        var response = await client.GetAsync($"{Path}{query}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        return await response.Content.ReadFromJsonAsync<AcrossBooks>(new JsonSerializerOptions(JsonSerializerDefaults.Web))
            ?? throw new InvalidOperationException("The history had no body.");
    }

    private sealed record AcrossBooks(Entry[] Items, BookItem[] Books, string? Next);

    private sealed record Entry(string BookSlug, History.Item Event);

    private sealed record BookItem(string Slug, ChapterItem[] Chapters);

    private sealed record ChapterItem(int Position, string Title);
}
