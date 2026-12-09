using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.History;

namespace VoxLib.Api.Tests.History;

/// <summary>
/// Delivering, reading and clearing listening history as a browser does, the
/// event builders with the wire names of
/// specs/012-listening-history/contracts/listening-history.md, and the few reads
/// and writes that go to the database itself.
/// </summary>
internal static class History
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static string CollectionFor(string slug) => $"/api/account/listening-history/{slug}";

    public static string EventsFor(string slug) => $"{CollectionFor(slug)}/events";

    public static Task<HttpResponseMessage> PostEventsAsync(
        HttpClient client,
        string slug,
        Guid deviceId,
        params object[] events) =>
        PostRawAsync(client, slug, new { deviceId, events });

    /// <summary>A delivery carrying exactly this body, for the cases about the batch itself.</summary>
    public static Task<HttpResponseMessage> PostRawAsync(HttpClient client, string slug, object body) =>
        AccountApiFixture.PostAsync(client, EventsFor(slug), body);

    public static Task<HttpResponseMessage> ClearAsync(HttpClient client, string slug) =>
        AccountApiFixture.DeleteAsync(client, CollectionFor(slug));

    public static async Task<Item[]> ListAsync(HttpClient client, string slug)
    {
        var response = await client.GetAsync(CollectionFor(slug));

        response.EnsureSuccessStatusCode();

        var body = await response.Content.ReadFromJsonAsync<Listed>(Json);

        return body?.Items ?? throw new InvalidOperationException("The history had no body.");
    }

    public static async Task<Guid[]> RejectedAsync(HttpResponseMessage response)
    {
        response.EnsureSuccessStatusCode();

        var body = await response.Content.ReadFromJsonAsync<Result>(Json);

        return body?.Rejected ?? throw new InvalidOperationException("The answer had no list of rejections.");
    }

    /// <summary>The field names a validation problem blames.</summary>
    public static async Task<string[]> ErrorFieldsAsync(HttpResponseMessage response)
    {
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();

        return [.. problem.GetProperty("errors").EnumerateObject().Select(error => error.Name)];
    }

    /// <summary>A moment whole seconds ago, so storage and the wire agree on it to the digit.</summary>
    public static DateTimeOffset Ago(TimeSpan span)
    {
        var moment = DateTimeOffset.UtcNow - span;

        return new DateTimeOffset(moment.Year, moment.Month, moment.Day, moment.Hour, moment.Minute, moment.Second, TimeSpan.Zero);
    }

    public static object At(int chapterPosition, int offsetSeconds) => new { chapterPosition, offsetSeconds };

    // The builders return dictionaries so that a rule's case can change or drop
    // one field of an otherwise valid event.

    public static Dictionary<string, object?> Segment(
        Guid id,
        (int Chapter, int Offset) from,
        (int Chapter, int Offset) to,
        DateTimeOffset occurredAt,
        DateTimeOffset endedAt,
        int durationSeconds,
        int revision = 0) =>
        new()
        {
            ["id"] = id,
            ["kind"] = "segment",
            ["from"] = At(from.Chapter, from.Offset),
            ["to"] = At(to.Chapter, to.Offset),
            ["occurredAt"] = occurredAt,
            ["endedAt"] = endedAt,
            ["durationSeconds"] = durationSeconds,
            ["revision"] = revision,
        };

    public static Dictionary<string, object?> Pause(Guid id, (int Chapter, int Offset) to, DateTimeOffset occurredAt) =>
        Instant(id, "pause", to, occurredAt);

    public static Dictionary<string, object?> ChapterAdvanced(Guid id, (int Chapter, int Offset) to, DateTimeOffset occurredAt) =>
        Instant(id, "chapterAdvanced", to, occurredAt);

    public static Dictionary<string, object?> TimerStop(Guid id, (int Chapter, int Offset) to, DateTimeOffset occurredAt) =>
        Instant(id, "timerStop", to, occurredAt);

    public static Dictionary<string, object?> Jump(
        Guid id,
        (int Chapter, int Offset) from,
        (int Chapter, int Offset) to,
        DateTimeOffset occurredAt,
        string cause)
    {
        var jump = Instant(id, "jump", to, occurredAt);

        jump["from"] = At(from.Chapter, from.Offset);
        jump["cause"] = cause;

        return jump;
    }

    public static Dictionary<string, object?> Continued(
        Guid id,
        (int Chapter, int Offset)? from,
        (int Chapter, int Offset) to,
        DateTimeOffset occurredAt)
    {
        var continued = Instant(id, "continued", to, occurredAt);

        if (from is { } start)
        {
            continued["from"] = At(start.Chapter, start.Offset);
        }

        return continued;
    }

    public static Dictionary<string, object?> With(Dictionary<string, object?> then, string field, object? value)
    {
        var copy = new Dictionary<string, object?>(then) { [field] = value };

        return copy;
    }

    public static Dictionary<string, object?> Without(Dictionary<string, object?> then, string field)
    {
        var copy = new Dictionary<string, object?>(then);

        copy.Remove(field);

        return copy;
    }

    /// <summary>How many events a book holds for an account, read from the table itself.</summary>
    public static Task<int> StoredAsync(AccountApiFixture fixture, Guid accountId, Guid bookId) =>
        fixture.ReadAsync(database => database.ListeningEvents
            .CountAsync(row => row.AccountId == accountId && row.BookId == bookId));

    /// <summary>
    /// Fills a book with events through the table rather than the API, because
    /// five hundred requests would prove nothing the first one does not. The
    /// first ends at <paramref name="newest"/>, the rest one minute apart before it.
    /// </summary>
    public static Task<int> InsertAsync(
        AccountApiFixture fixture,
        Guid accountId,
        Guid bookId,
        int count,
        DateTimeOffset newest) =>
        fixture.ReadAsync(async database =>
        {
            database.ListeningEvents.AddRange(
                Enumerable.Range(0, count).Select(index => Row(accountId, bookId, newest.AddMinutes(-index))));

            return await database.SaveChangesAsync();
        });

    public static ListeningEventDao Row(Guid accountId, Guid bookId, DateTimeOffset endedAt) =>
        new()
        {
            Id = Guid.NewGuid(),
            AccountId = accountId,
            BookId = bookId,
            DeviceId = Guid.NewGuid(),
            Kind = "pause",
            ToChapter = 1,
            ToOffset = 10,
            OccurredAt = endedAt,
            EndedAt = endedAt,
            Revision = 0,
            ReceivedAt = DateTimeOffset.UtcNow,
        };

    public static Task<Guid> AccountIdAsync(AccountApiFixture fixture, string email) =>
        fixture.ReadAsync(database => database.Users
            .Where(account => account.NormalizedEmail == email.ToUpperInvariant())
            .Select(account => account.Id)
            .SingleAsync());

    private static Dictionary<string, object?> Instant(
        Guid id,
        string kind,
        (int Chapter, int Offset) to,
        DateTimeOffset occurredAt) =>
        new()
        {
            ["id"] = id,
            ["kind"] = kind,
            ["to"] = At(to.Chapter, to.Offset),
            ["occurredAt"] = occurredAt,
            ["revision"] = 0,
        };

    internal sealed record PlaceItem(int ChapterPosition, int OffsetSeconds);

    internal sealed record Item(
        Guid Id,
        string Kind,
        string? Cause,
        PlaceItem? From,
        PlaceItem To,
        DateTimeOffset OccurredAt,
        DateTimeOffset EndedAt,
        int? DurationSeconds,
        int Revision,
        Guid DeviceId);

    private sealed record Listed(Item[] Items);

    private sealed record Result(Guid[] Rejected);
}
