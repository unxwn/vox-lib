using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Api.Tests.Listening;
using VoxLib.Orchestrator.History;

namespace VoxLib.Api.Tests.History;

/// <summary>
/// What listening history holds on to and for how long (012 FR-015, research
/// R8): five hundred events a book, ninety days, and the pass that forgets.
/// </summary>
[Collection(AccountCollection.Name)]
public class ListeningHistoryLimitsTests(AccountApiFixture fixture)
{
    [Fact]
    public async Task A_book_keeps_its_newest_five_hundred_and_other_books_are_left_alone()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var other = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await History.AccountIdAsync(fixture, email);
        var newest = History.Ago(TimeSpan.FromMinutes(10));

        await History.InsertAsync(fixture, accountId, book.Id, 500, newest);
        await History.InsertAsync(fixture, accountId, other.Id, 3, newest);

        var oldest = await fixture.ReadAsync(database => database.ListeningEvents
            .Where(row => row.AccountId == accountId && row.BookId == book.Id)
            .OrderBy(row => row.EndedAt)
            .Select(row => row.Id)
            .FirstAsync());
        var added = History.Pause(Guid.NewGuid(), (1, 5), newest.AddMinutes(5));

        await History.PostEventsAsync(client, book.Slug, Guid.NewGuid(), added);

        Assert.Equal(500, await History.StoredAsync(fixture, accountId, book.Id));
        Assert.Equal(3, await History.StoredAsync(fixture, accountId, other.Id));
        Assert.False(await fixture.ReadAsync(database => database.ListeningEvents.AnyAsync(row => row.Id == oldest)));
        Assert.True(
            await fixture.ReadAsync(database => database.ListeningEvents.AnyAsync(row => row.Id == (Guid)added["id"]!)));
    }

    [Fact]
    public async Task An_event_that_ended_ninety_one_days_ago_is_not_listed()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await History.AccountIdAsync(fixture, email);

        await History.InsertAsync(fixture, accountId, book.Id, 1, History.Ago(TimeSpan.FromDays(91)));
        await History.InsertAsync(fixture, accountId, book.Id, 1, History.Ago(TimeSpan.FromDays(89)));

        var listed = await History.ListAsync(client, book.Slug);

        Assert.Single(listed);
        Assert.True(listed[0].EndedAt > History.Ago(TimeSpan.FromDays(90)));
    }

    [Fact]
    public async Task An_event_from_ninety_one_days_ago_is_accepted_and_stores_nothing()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await History.AccountIdAsync(fixture, email);

        var rejected = await History.RejectedAsync(
            await History.PostEventsAsync(
                client,
                book.Slug,
                Guid.NewGuid(),
                History.Pause(Guid.NewGuid(), (1, 5), History.Ago(TimeSpan.FromDays(91)))));

        Assert.Empty(rejected);
        Assert.Equal(0, await History.StoredAsync(fixture, accountId, book.Id));
    }

    [Fact]
    public async Task The_pass_that_forgets_deletes_what_ended_ninety_one_days_ago_for_every_account_and_keeps_the_rest()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (_, firstEmail) = await Accounts.SignedInAsync(fixture);
        var (_, secondEmail) = await Accounts.SignedInAsync(fixture);
        var first = await History.AccountIdAsync(fixture, firstEmail);
        var second = await History.AccountIdAsync(fixture, secondEmail);

        foreach (var account in new[] { first, second })
        {
            await History.InsertAsync(fixture, account, book.Id, 2, History.Ago(TimeSpan.FromDays(91)));
            await History.InsertAsync(fixture, account, book.Id, 2, History.Ago(TimeSpan.FromDays(89)));
        }

        await using var scope = fixture.Services.CreateAsyncScope();
        var deleted = await scope.ServiceProvider
            .GetRequiredService<ListeningHistory>()
            .ForgetExpiredAsync(CancellationToken.None);

        Assert.True(deleted >= 4);
        Assert.Equal(2, await History.StoredAsync(fixture, first, book.Id));
        Assert.Equal(2, await History.StoredAsync(fixture, second, book.Id));
    }
}
