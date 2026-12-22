using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Book;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.Listening;

/// <summary>
/// Reporting and reading listening positions as a browser does, and a book of
/// a test's own for the cases that change or delete one.
/// </summary>
internal static class Positions
{
    public static string PathFor(string slug) => $"/api/account/listening-positions/{slug}";

    public static string HidePathFor(string slug) => $"{PathFor(slug)}/hidden";

    /// <summary>
    /// Takes the book off «Продовжити слухати» as the client does: no body, with the antiforgery
    /// header, or without it when <paramref name="withToken"/> is false.
    /// </summary>
    public static Task<HttpResponseMessage> HideAsync(HttpClient client, string slug, bool withToken = true) =>
        SendHiddenAsync(client, HttpMethod.Put, slug, withToken);

    /// <summary>Puts the book back, as <see cref="HideAsync"/> sends it.</summary>
    public static Task<HttpResponseMessage> ShowAsync(HttpClient client, string slug, bool withToken = true) =>
        SendHiddenAsync(client, HttpMethod.Delete, slug, withToken);

    private static async Task<HttpResponseMessage> SendHiddenAsync(
        HttpClient client,
        HttpMethod method,
        string slug,
        bool withToken)
    {
        var request = new HttpRequestMessage(method, HidePathFor(slug));

        if (withToken)
        {
            request.Headers.Add("X-XSRF-TOKEN", await AccountApiFixture.TokenAsync(client));
        }

        return await client.SendAsync(request);
    }

    /// <summary>A report as the client sends it, with the antiforgery header.</summary>
    public static Task<HttpResponseMessage> PutAsync(
        HttpClient client,
        string slug,
        int chapterPosition,
        int offsetSeconds,
        bool finished,
        DateTimeOffset updatedAt,
        Guid? deviceId = null) =>
        AccountApiFixture.PutAsync(
            client,
            PathFor(slug),
            new { chapterPosition, offsetSeconds, finished, updatedAt, deviceId });

    /// <summary>A report whose device id is not a uuid, for the case about validation.</summary>
    public static Task<HttpResponseMessage> PutWithDeviceTextAsync(
        HttpClient client,
        string slug,
        string deviceId) =>
        AccountApiFixture.PutAsync(
            client,
            PathFor(slug),
            new
            {
                chapterPosition = 1,
                offsetSeconds = 5,
                finished = false,
                updatedAt = DateTimeOffset.UtcNow.AddMinutes(-1),
                deviceId,
            });

    /// <summary>The stored position, or null when the server answers 404.</summary>
    public static async Task<Saved?> ReadAsync(HttpClient client, string slug)
    {
        var response = await client.GetAsync(PathFor(slug));

        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }

        response.EnsureSuccessStatusCode();

        return await response.Content.ReadFromJsonAsync<Saved>(
            new JsonSerializerOptions(JsonSerializerDefaults.Web));
    }

    /// <summary>
    /// A published book with two chapters that only this test knows about, so
    /// deleting or unpublishing it cannot disturb a test reading the seeded
    /// catalogue. Recorded unless <paramref name="recorded"/> says otherwise,
    /// because only a book with a recording has a position. The keys name
    /// nothing in storage, and nothing here asks storage for them.
    /// </summary>
    public static async Task<OwnBook> CreateBookAsync(AccountApiFixture fixture, bool recorded = true)
    {
        var slug = $"positions-{Guid.NewGuid():N}";

        var book = new BookDao
        {
            Id = Guid.NewGuid(),
            Slug = slug,
            Title = "Книжка для перевірки позицій",
            PublicationState = PublicationState.Published,
            AddedToCatalogue = DateTimeOffset.UtcNow,
            Chapters =
            [
                new ChapterDao
                {
                    Id = Guid.NewGuid(),
                    Title = "Перший розділ",
                    Position = 1,
                    RunningTime = TimeSpan.FromMinutes(10),
                    RecordingKey = recorded ? $"recordings/{slug}/01.mp3" : null,
                },
                new ChapterDao
                {
                    Id = Guid.NewGuid(),
                    Title = "Другий розділ",
                    Position = 2,
                    RunningTime = TimeSpan.FromMinutes(10),
                    RecordingKey = recorded ? $"recordings/{slug}/02.mp3" : null,
                },
            ],
        };

        await fixture.ReadAsync(async database =>
        {
            database.Books.Add(book);
            return await database.SaveChangesAsync();
        });

        return new OwnBook(book.Id, book.Slug, [.. book.Chapters.Select(chapter => chapter.Id)]);
    }

    public static Task<int> DeleteBookAsync(AccountApiFixture fixture, Guid bookId) =>
        fixture.ReadAsync(database => database.Books
            .Where(book => book.Id == bookId)
            .ExecuteDeleteAsync());

    /// <summary>How many positions are stored for a book, by anyone, read from the table itself.</summary>
    public static Task<int> StoredForBookAsync(AccountApiFixture fixture, Guid bookId) =>
        fixture.ReadAsync(database => database.ListeningPositions
            .CountAsync(position => position.BookId == bookId));

    internal sealed record Saved(
        int ChapterPosition,
        int OffsetSeconds,
        bool Finished,
        DateTimeOffset UpdatedAt,
        Guid? DeviceId = null,
        bool Hidden = false);

    internal sealed record OwnBook(Guid Id, string Slug, Guid[] ChapterIds);
}
