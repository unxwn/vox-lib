using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Notes;

namespace VoxLib.Api.Tests.Notes;

/// <summary>
/// Writing, reading, changing and removing book notes as a browser does, and the
/// few reads and writes that go to the database itself.
/// </summary>
internal static class Notes
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static string CollectionFor(string slug) => $"/api/account/notes/{slug}";

    public static string PathFor(string slug, Guid id) => $"{CollectionFor(slug)}/{id}";

    public static Task<HttpResponseMessage> PostAsync(
        HttpClient client,
        string slug,
        int chapterPosition,
        int offsetSeconds,
        string text) =>
        AccountApiFixture.PostAsync(
            client,
            CollectionFor(slug),
            new { chapterPosition, offsetSeconds, text });

    /// <summary>A create carrying exactly this body, for the cases about validation.</summary>
    public static Task<HttpResponseMessage> PostRawAsync(HttpClient client, string slug, object body) =>
        AccountApiFixture.PostAsync(client, CollectionFor(slug), body);

    public static Task<HttpResponseMessage> PutAsync(HttpClient client, string slug, Guid id, object body) =>
        AccountApiFixture.PutAsync(client, PathFor(slug, id), body);

    public static Task<HttpResponseMessage> DeleteAsync(HttpClient client, string slug, Guid id) =>
        AccountApiFixture.DeleteAsync(client, PathFor(slug, id));

    /// <summary>A note that is expected to have been created.</summary>
    public static async Task<Note> CreateAsync(
        HttpClient client,
        string slug,
        int chapterPosition,
        int offsetSeconds,
        string text)
    {
        var response = await PostAsync(client, slug, chapterPosition, offsetSeconds, text);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        return await ReadNoteAsync(response);
    }

    public static async Task<Note> ReadNoteAsync(HttpResponseMessage response) =>
        await response.Content.ReadFromJsonAsync<Note>(Json)
            ?? throw new InvalidOperationException("The response had no note.");

    public static async Task<Note[]> ListAsync(HttpClient client, string slug)
    {
        var response = await client.GetAsync(CollectionFor(slug));

        response.EnsureSuccessStatusCode();

        var body = await response.Content.ReadFromJsonAsync<Collection>(Json);

        return body?.Items ?? throw new InvalidOperationException("The collection had no body.");
    }

    /// <summary>The field names a validation problem blames.</summary>
    public static async Task<string[]> ErrorFieldsAsync(HttpResponseMessage response)
    {
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();

        return [.. problem.GetProperty("errors").EnumerateObject().Select(error => error.Name)];
    }

    /// <summary>How many notes an account holds, read from the table itself.</summary>
    public static Task<int> StoredForAccountAsync(AccountApiFixture fixture, Guid accountId) =>
        fixture.ReadAsync(database => database.BookNotes
            .CountAsync(note => note.AccountId == accountId));

    /// <summary>
    /// Fills a book with notes through the store's table rather than the API,
    /// because five hundred requests would prove nothing the first one does not.
    /// </summary>
    public static Task<int> InsertAsync(
        AccountApiFixture fixture,
        Guid accountId,
        Guid bookId,
        Guid chapterId,
        int count) =>
        fixture.ReadAsync(async database =>
        {
            var now = DateTimeOffset.UtcNow;

            database.BookNotes.AddRange(
                Enumerable.Range(0, count).Select(index => new BookNoteDao
                {
                    Id = Guid.NewGuid(),
                    AccountId = accountId,
                    BookId = bookId,
                    ChapterId = chapterId,
                    OffsetSeconds = index,
                    Text = $"Нотатка {index}",
                    CreatedAt = now,
                    UpdatedAt = now,
                }));

            return await database.SaveChangesAsync();
        });

    public static Task<Guid> AccountIdAsync(AccountApiFixture fixture, string email) =>
        fixture.ReadAsync(database => database.Users
            .Where(account => account.NormalizedEmail == email.ToUpperInvariant())
            .Select(account => account.Id)
            .SingleAsync());

    internal sealed record Note(
        Guid Id,
        int ChapterPosition,
        string ChapterTitle,
        int OffsetSeconds,
        string Text,
        DateTimeOffset CreatedAt,
        DateTimeOffset UpdatedAt);

    private sealed record Collection(Note[] Items);
}
