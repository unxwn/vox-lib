using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.Listening;

/// <summary>
/// FR-021 and FR-027: one position per person per book, readable and writable
/// only by its owner, with every write guarded as the account's other writes are.
/// </summary>
[Collection(AccountCollection.Name)]
public class ListeningPositionTests(AccountApiFixture fixture)
{
    private const string Slug = SeededCatalogue.RecordedSlug;

    private static readonly DateTimeOffset Reached =
        new DateTimeOffset(2026, 11, 23, 18, 4, 31, TimeSpan.Zero);

    [Fact]
    public async Task An_anonymous_caller_can_neither_read_nor_report()
    {
        var client = fixture.CreateSeparateBrowser();

        var read = await client.GetAsync(Positions.PathFor(Slug));
        var report = await Positions.PutAsync(client, Slug, 2, 750, false, Reached);

        Assert.Equal(HttpStatusCode.Unauthorized, read.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, report.StatusCode);
    }

    [Fact]
    public async Task A_reported_position_is_read_back_as_it_was_sent()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var report = await Positions.PutAsync(client, Slug, 2, 750, false, Reached);

        Assert.Equal(HttpStatusCode.NoContent, report.StatusCode);
        Assert.Equal(
            new Positions.Saved(2, 750, false, Reached),
            await Positions.ReadAsync(client, Slug));
    }

    [Fact]
    public async Task One_account_never_sees_or_changes_another_accounts_position()
    {
        var (mine, _) = await Accounts.SignedInAsync(fixture);
        var (theirs, _) = await Accounts.SignedInAsync(fixture);

        await Positions.PutAsync(mine, Slug, 3, 100, false, Reached);

        Assert.Null(await Positions.ReadAsync(theirs, Slug));

        // Theirs is newer, and still lands only on their own account.
        await Positions.PutAsync(theirs, Slug, 5, 200, false, Reached.AddHours(1));

        Assert.Equal(
            new Positions.Saved(3, 100, false, Reached),
            await Positions.ReadAsync(mine, Slug));
    }

    [Fact]
    public async Task There_is_no_position_before_one_is_saved()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.GetAsync(Positions.PathFor(Slug));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task There_is_no_book_to_report_on_behind_an_unknown_slug()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var read = await client.GetAsync(Positions.PathFor("no-such-book"));
        var report = await Positions.PutAsync(client, "no-such-book", 1, 0, false, Reached);

        Assert.Equal(HttpStatusCode.NotFound, read.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, report.StatusCode);
    }

    /// <summary>
    /// The spec's edge case: a position in a book that is no longer published is
    /// not offered, and the row is kept for when it returns.
    /// </summary>
    [Fact]
    public async Task A_position_in_a_book_that_is_unpublished_is_hidden_and_kept()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await Positions.PutAsync(client, book.Slug, 2, 30, false, Reached);

        await fixture.ReadAsync(database => database.Books
            .Where(candidate => candidate.Id == book.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(
                candidate => candidate.PublicationState,
                PublicationState.Draft)));

        var read = await client.GetAsync(Positions.PathFor(book.Slug));
        var report = await Positions.PutAsync(client, book.Slug, 1, 0, false, Reached.AddHours(1));

        Assert.Equal(HttpStatusCode.NotFound, read.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, report.StatusCode);
        Assert.Equal(1, await Positions.StoredForBookAsync(fixture, book.Id));
    }

    /// <summary>
    /// Nobody can have listened to a book with no recording, so a report about
    /// one names nothing there is to continue, and is answered as a missing book.
    /// </summary>
    [Fact]
    public async Task A_book_without_a_recording_takes_no_position()
    {
        var book = await Positions.CreateBookAsync(fixture, recorded: false);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var report = await Positions.PutAsync(client, book.Slug, 1, 30, false, Reached);
        var read = await client.GetAsync(Positions.PathFor(book.Slug));

        Assert.Equal(HttpStatusCode.NotFound, report.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, read.StatusCode);
        Assert.Equal(0, await Positions.StoredForBookAsync(fixture, book.Id));

        await Positions.DeleteBookAsync(fixture, book.Id);
    }

    /// <summary>As for an unpublished book: hidden while there is nothing to play, and kept.</summary>
    [Fact]
    public async Task A_position_in_a_book_that_loses_its_recording_is_hidden_and_kept()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await Positions.PutAsync(client, book.Slug, 2, 30, false, Reached);

        await fixture.ReadAsync(database => database.Chapters
            .Where(chapter => chapter.Id == book.ChapterIds[1])
            .ExecuteUpdateAsync(set => set.SetProperty(
                chapter => chapter.RecordingKey,
                (string?)null)));

        Assert.Null(await Positions.ReadAsync(client, book.Slug));
        Assert.Equal(1, await Positions.StoredForBookAsync(fixture, book.Id));

        await Positions.DeleteBookAsync(fixture, book.Id);
    }

    /// <summary>FR-026: only the last chapter playing to its end finishes a book.</summary>
    [Fact]
    public async Task Finishing_at_a_chapter_before_the_last_is_refused()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await Positions.PutAsync(
            client,
            Slug,
            SeededCatalogue.RecordedChapterCount - 1,
            30,
            true,
            Reached);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();

        Assert.True(problem.GetProperty("errors").TryGetProperty("finished", out _));
        Assert.Null(await Positions.ReadAsync(client, Slug));
    }

    [Fact]
    public async Task Finishing_at_the_last_chapter_is_accepted()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await Positions.PutAsync(
            client,
            Slug,
            SeededCatalogue.RecordedChapterCount,
            30,
            true,
            Reached);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(
            new Positions.Saved(SeededCatalogue.RecordedChapterCount, 30, true, Reached),
            await Positions.ReadAsync(client, Slug));
    }

    [Theory]
    [InlineData(SeededCatalogue.RecordedChapterCount + 1, 0)]
    [InlineData(0, 0)]
    [InlineData(1, -1)]
    public async Task A_chapter_the_book_lacks_or_a_negative_offset_is_refused(
        int chapterPosition,
        int offsetSeconds)
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await Positions.PutAsync(
            client,
            Slug,
            chapterPosition,
            offsetSeconds,
            false,
            Reached);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Null(await Positions.ReadAsync(client, Slug));
    }

    [Fact]
    public async Task A_report_without_its_time_is_refused()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await AccountApiFixture.PutAsync(
            client,
            Positions.PathFor(Slug),
            new { chapterPosition = 1, offsetSeconds = 0, finished = false });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task A_report_without_the_antiforgery_header_is_refused()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.PutAsJsonAsync(
            Positions.PathFor(Slug),
            new { chapterPosition = 1, offsetSeconds = 0, finished = false, updatedAt = Reached });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Null(await Positions.ReadAsync(client, Slug));
    }

    /// <summary>
    /// Research R8: a token embeds the identity it was issued to. One fetched
    /// while anonymous and still held after signing in is refused, which is why
    /// the client fetches a new one when the session changes.
    /// </summary>
    [Fact]
    public async Task A_token_issued_before_signing_in_is_refused_after()
    {
        var email = await Accounts.ConfirmedAsync(fixture);
        var client = fixture.CreateSeparateBrowser();

        var anonymousToken = await AccountApiFixture.TokenAsync(client);

        // Signing in with that same token is what shows it was good for this
        // browser, so the refusal below can only be about who it was issued to.
        var signIn = new HttpRequestMessage(HttpMethod.Post, "/api/account/session")
        {
            Content = JsonContent.Create(new { email, password = Accounts.Password }),
        };
        signIn.Headers.Add("X-XSRF-TOKEN", anonymousToken);
        (await client.SendAsync(signIn)).EnsureSuccessStatusCode();

        var request = new HttpRequestMessage(HttpMethod.Put, Positions.PathFor(Slug))
        {
            Content = JsonContent.Create(
                new { chapterPosition = 1, offsetSeconds = 0, finished = false, updatedAt = Reached }),
        };
        request.Headers.Add("X-XSRF-TOKEN", anonymousToken);

        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Null(await Positions.ReadAsync(client, Slug));
    }

    [Fact]
    public async Task Positions_are_neither_cached_nor_indexed()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var report = await Positions.PutAsync(client, Slug, 1, 10, false, Reached);
        var read = await client.GetAsync(Positions.PathFor(Slug));

        foreach (var response in new[] { report, read })
        {
            Assert.True(response.IsSuccessStatusCode);
            Assert.True(response.Headers.CacheControl?.NoStore);
            Assert.Equal("noindex", Assert.Single(response.Headers.GetValues("X-Robots-Tag")));
        }
    }

    [Fact]
    public async Task A_save_with_a_device_is_read_back_with_it_in_the_read_and_in_the_list()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var device = Guid.NewGuid();

        await Positions.PutAsync(client, Slug, 2, 750, false, Reached, device);

        Assert.Equal(device, (await Positions.ReadAsync(client, Slug))?.DeviceId);

        var list = await client.GetFromJsonAsync<JsonElement>("/api/account/listening-positions");
        var entry = list.GetProperty("items").EnumerateArray().Single();

        Assert.Equal(device, entry.GetProperty("position").GetProperty("deviceId").GetGuid());
    }

    [Fact]
    public async Task A_save_without_a_device_reads_back_with_none()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await Positions.PutAsync(client, Slug, 2, 750, false, Reached);

        var read = await client.GetFromJsonAsync<JsonElement>(Positions.PathFor(Slug));

        Assert.Equal(JsonValueKind.Null, read.GetProperty("deviceId").ValueKind);
    }

    [Fact]
    public async Task A_device_that_is_not_a_uuid_is_a_400_naming_it()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await Positions.PutWithDeviceTextAsync(client, Slug, "not-a-uuid");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();

        Assert.True(problem.GetProperty("errors").TryGetProperty("deviceId", out _));
        Assert.Null(await Positions.ReadAsync(client, Slug));
    }

    [Fact]
    public async Task An_older_save_from_another_device_changes_neither_the_position_nor_its_device_and_a_newer_one_changes_both()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var phone = Guid.NewGuid();
        var laptop = Guid.NewGuid();

        await Positions.PutAsync(client, Slug, 3, 100, false, Reached, phone);
        await Positions.PutAsync(client, Slug, 1, 5, false, Reached.AddMinutes(-10), laptop);

        Assert.Equal(
            new Positions.Saved(3, 100, false, Reached, phone),
            await Positions.ReadAsync(client, Slug));

        await Positions.PutAsync(client, Slug, 4, 40, false, Reached.AddMinutes(10), laptop);

        Assert.Equal(
            new Positions.Saved(4, 40, false, Reached.AddMinutes(10), laptop),
            await Positions.ReadAsync(client, Slug));
    }
}
