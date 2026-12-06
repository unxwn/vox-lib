using System.Net;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Listening;

/// <summary>
/// FR-023 and FR-024: the position reached most recently wins, whatever order
/// the reports arrive in, and a position goes when what it names goes (research
/// R7).
/// </summary>
[Collection(AccountCollection.Name)]
public class ListeningPositionOrderTests(AccountApiFixture fixture)
{
    private const string Slug = SeededCatalogue.RecordedSlug;

    private static readonly DateTimeOffset Reached =
        new DateTimeOffset(2026, 11, 23, 18, 4, 31, TimeSpan.Zero);

    [Fact]
    public async Task An_older_report_is_accepted_and_ignored()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await Positions.PutAsync(client, Slug, 4, 400, false, Reached);

        var older = await Positions.PutAsync(client, Slug, 1, 10, false, Reached.AddMinutes(-5));

        Assert.Equal(HttpStatusCode.NoContent, older.StatusCode);
        Assert.Equal(
            new Positions.Saved(4, 400, false, Reached),
            await Positions.ReadAsync(client, Slug));
    }

    /// <summary>
    /// A device whose clock runs fast would otherwise win every comparison until
    /// real time caught up with it.
    /// </summary>
    [Fact]
    public async Task A_time_in_the_future_is_stored_as_the_servers_now()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var before = DateTimeOffset.UtcNow;
        await Positions.PutAsync(client, Slug, 2, 60, false, before.AddHours(1));
        var after = DateTimeOffset.UtcNow;

        var saved = await Positions.ReadAsync(client, Slug);

        Assert.NotNull(saved);

        // PostgreSQL keeps microseconds, so allow for the ticks it drops.
        Assert.InRange(
            saved.UpdatedAt,
            before.AddMilliseconds(-1),
            after.AddMilliseconds(1));
    }

    /// <summary>
    /// An offline queue is flushed in whatever order it is flushed, and two
    /// devices interleave. Every order has to end at the newest report.
    /// </summary>
    [Theory]
    [InlineData(0, 1, 2, 3, 4)]
    [InlineData(4, 3, 2, 1, 0)]
    [InlineData(2, 4, 0, 3, 1)]
    [InlineData(1, 0, 4, 2, 3)]
    public async Task Reports_replayed_in_any_order_converge_on_the_newest(params int[] order)
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        // The newest report finishes the book, so it is on the last chapter.
        const int FirstChapter = SeededCatalogue.RecordedChapterCount - 4;

        foreach (var report in order)
        {
            var response = await Positions.PutAsync(
                client,
                Slug,
                FirstChapter + report,
                report * 100,
                report == 4,
                Reached.AddMinutes(report));

            Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        }

        Assert.Equal(
            new Positions.Saved(SeededCatalogue.RecordedChapterCount, 400, true, Reached.AddMinutes(4)),
            await Positions.ReadAsync(client, Slug));
    }

    /// <summary>
    /// The spec's edge case of a saved position in a chapter that no longer
    /// exists: the row goes, and the page offers to start rather than continue.
    /// </summary>
    [Fact]
    public async Task Deleting_the_chapter_removes_the_position()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await Positions.PutAsync(client, book.Slug, 2, 30, false, Reached);
        Assert.Equal(1, await Positions.StoredForBookAsync(fixture, book.Id));

        await fixture.ReadAsync(database => database.Chapters
            .Where(chapter => chapter.Id == book.ChapterIds[1])
            .ExecuteDeleteAsync());

        Assert.Equal(0, await Positions.StoredForBookAsync(fixture, book.Id));
        Assert.Null(await Positions.ReadAsync(client, book.Slug));

        await Positions.DeleteBookAsync(fixture, book.Id);
    }

    [Fact]
    public async Task Deleting_the_book_removes_the_position()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await Positions.PutAsync(client, book.Slug, 1, 30, false, Reached);
        Assert.Equal(1, await Positions.StoredForBookAsync(fixture, book.Id));

        await Positions.DeleteBookAsync(fixture, book.Id);

        Assert.Equal(0, await Positions.StoredForBookAsync(fixture, book.Id));
    }

    [Fact]
    public async Task Deleting_the_account_removes_the_position()
    {
        var (client, email) = await Accounts.SignedInAsync(fixture);

        await Positions.PutAsync(client, Slug, 1, 30, false, Reached);

        var accountId = await fixture.ReadAsync(database => database.Users
            .Where(account => account.NormalizedEmail == email.ToUpperInvariant())
            .Select(account => account.Id)
            .SingleAsync());

        Assert.Equal(1, await StoredForAccountAsync(accountId));

        await fixture.ReadAsync(database => database.Users
            .Where(account => account.Id == accountId)
            .ExecuteDeleteAsync());

        Assert.Equal(0, await StoredForAccountAsync(accountId));
    }

    private Task<int> StoredForAccountAsync(Guid accountId) =>
        fixture.ReadAsync(database => database.ListeningPositions
            .CountAsync(position => position.AccountId == accountId));
}
