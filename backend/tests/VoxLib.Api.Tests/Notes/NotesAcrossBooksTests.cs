using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Api.Tests.Listening;
using VoxLib.Dal.Notes;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.Notes;

/// <summary>
/// The notes across books (021 contracts/api.md): the caller's notes grouped by
/// book, the book changed last first, a page of books at a time.
/// </summary>
[Collection(AccountCollection.Name)]
public class NotesAcrossBooksTests(AccountApiFixture fixture)
{
    private const string Path = "/api/account/notes";

    [Fact]
    public async Task Groups_are_ordered_by_the_newest_change_and_editing_an_old_note_moves_its_book_first()
    {
        var oldest = await Positions.CreateBookAsync(fixture);
        var middle = await Positions.CreateBookAsync(fixture);
        var newest = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await Notes.AccountIdAsync(fixture, email);
        var now = DateTimeOffset.UtcNow;

        var old = await InsertAsync(accountId, oldest, 1, 5, now.AddHours(-3));
        await InsertAsync(accountId, middle, 1, 5, now.AddHours(-2));
        await InsertAsync(accountId, newest, 1, 5, now.AddHours(-1));

        Assert.Equal(
            [newest.Slug, middle.Slug, oldest.Slug],
            (await ReadAsync(client, string.Empty)).Items.Select(group => group.Book.Slug));

        var changed = await Notes.PutAsync(
            client,
            oldest.Slug,
            old,
            new { chapterPosition = 1, offsetSeconds = 6, text = "змінена" });

        Assert.Equal(HttpStatusCode.OK, changed.StatusCode);
        Assert.Equal(
            [oldest.Slug, newest.Slug, middle.Slug],
            (await ReadAsync(client, string.Empty)).Items.Select(group => group.Book.Slug));
    }

    [Fact]
    public async Task Notes_within_a_group_are_in_book_order_and_the_count_is_their_number()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await Notes.CreateAsync(client, book.Slug, 2, 10, "третя");
        await Notes.CreateAsync(client, book.Slug, 1, 50, "друга");
        await Notes.CreateAsync(client, book.Slug, 1, 5, "перша");

        var group = Assert.Single((await ReadAsync(client, string.Empty)).Items);

        Assert.Equal(3, group.Count);
        Assert.Equal(["перша", "друга", "третя"], group.Notes.Select(note => note.Text));
        Assert.Equal([1, 1, 2], group.Notes.Select(note => note.ChapterPosition));
    }

    [Fact]
    public async Task Twenty_five_books_are_a_page_of_twenty_and_a_page_of_five()
    {
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await Notes.AccountIdAsync(fixture, email);
        var now = DateTimeOffset.UtcNow;
        var slugs = new List<string>();

        for (var index = 0; index < 25; index++)
        {
            var book = await Positions.CreateBookAsync(fixture);

            await InsertAsync(accountId, book, 1, 5, now.AddMinutes(-index));
            slugs.Add(book.Slug);
        }

        var first = await ReadAsync(client, string.Empty);
        var second = await ReadAsync(client, "?page=2");
        var third = await ReadAsync(client, "?page=3");

        Assert.Equal(20, first.Items.Length);
        Assert.True(first.HasMore);
        Assert.Equal(5, second.Items.Length);
        Assert.False(second.HasMore);
        Assert.Equal(slugs, first.Items.Concat(second.Items).Select(group => group.Book.Slug));
        Assert.Empty(third.Items);
        Assert.False(third.HasMore);
    }

    [Fact]
    public async Task Another_accounts_notes_and_a_withdrawn_books_group_are_not_listed()
    {
        var shown = await Positions.CreateBookAsync(fixture);
        var withdrawn = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var (_, otherEmail) = await Accounts.SignedInAsync(fixture);
        var accountId = await Notes.AccountIdAsync(fixture, email);
        var other = await Notes.AccountIdAsync(fixture, otherEmail);
        var now = DateTimeOffset.UtcNow;

        await InsertAsync(accountId, shown, 1, 5, now);
        await InsertAsync(accountId, withdrawn, 1, 5, now);
        await InsertAsync(other, shown, 1, 9, now);

        await fixture.ReadAsync(database => database.Books
            .Where(book => book.Id == withdrawn.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(book => book.PublicationState, PublicationState.Draft)));

        var group = Assert.Single((await ReadAsync(client, string.Empty)).Items);

        Assert.Equal(shown.Slug, group.Book.Slug);
        Assert.Equal(1, group.Count);
    }

    [Fact]
    public async Task Without_a_session_it_is_unauthorised_and_page_zero_is_a_bad_request()
    {
        var anonymous = fixture.CreateSeparateBrowser();
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var refused = await anonymous.GetAsync(Path);
        var zero = await client.GetAsync($"{Path}?page=0");

        Assert.Equal(HttpStatusCode.Unauthorized, refused.StatusCode);
        Assert.True(refused.Headers.CacheControl?.NoStore);
        Assert.Equal(HttpStatusCode.BadRequest, zero.StatusCode);
        Assert.True(zero.Headers.CacheControl?.NoStore);
    }

    [Fact]
    public async Task A_page_number_too_large_to_skip_to_is_past_the_end_and_not_a_server_error()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var past = await ReadAsync(client, $"?page={int.MaxValue}");

        Assert.Empty(past.Items);
        Assert.False(past.HasMore);
    }

    private Task<Guid> InsertAsync(
        Guid accountId,
        Positions.OwnBook book,
        int chapterPosition,
        int offset,
        DateTimeOffset changed) =>
        fixture.ReadAsync(async database =>
        {
            var note = new BookNoteDao
            {
                Id = Guid.NewGuid(),
                AccountId = accountId,
                BookId = book.Id,
                ChapterId = book.ChapterIds[chapterPosition - 1],
                OffsetSeconds = offset,
                Text = "нотатка",
                CreatedAt = changed,
                UpdatedAt = changed,
            };

            database.BookNotes.Add(note);
            await database.SaveChangesAsync();

            return note.Id;
        });

    private static async Task<Across> ReadAsync(HttpClient client, string query)
    {
        var response = await client.GetAsync($"{Path}{query}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        return await response.Content.ReadFromJsonAsync<Across>(new JsonSerializerOptions(JsonSerializerDefaults.Web))
            ?? throw new InvalidOperationException("The notes had no body.");
    }

    private sealed record Across(Group[] Items, bool HasMore);

    private sealed record Group(BookItem Book, DateTimeOffset LatestChange, int Count, Notes.Note[] Notes);

    private sealed record BookItem(string Slug);
}
