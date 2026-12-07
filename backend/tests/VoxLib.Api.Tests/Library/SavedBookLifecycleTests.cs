using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Api.Tests.Listening;
using VoxLib.Dal.Library;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.Library;

/// <summary>
/// What happens to a save over time (008 data model, "Lifecycle of a save"):
/// the order of the collection, a book that loses its recording or its
/// publication, and the cascades that are the whole of deleting a book or an
/// account (FR-026 to FR-029, SC-008).
/// </summary>
[Collection(AccountCollection.Name)]
public class SavedBookLifecycleTests(AccountApiFixture fixture)
{
    [Fact]
    public async Task The_collection_is_newest_first()
    {
        var older = await SavedBooks.OwnBookAsync(fixture);
        var newer = await SavedBooks.OwnBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await SavedBooks.PutAsync(client, older.Slug);
        await SavedBooks.PutAsync(client, newer.Slug);

        Assert.Equal(
            [newer.Slug, older.Slug],
            (await SavedBooks.ListAsync(client)).Select(saved => saved.Book.Slug));

        // Removing and saving again is a new save, so the book moves to the top.
        await SavedBooks.DeleteAsync(client, older.Slug);
        await SavedBooks.PutAsync(client, older.Slug);

        Assert.Equal(
            [older.Slug, newer.Slug],
            (await SavedBooks.ListAsync(client)).Select(saved => saved.Book.Slug));
    }

    /// <summary>
    /// Two saves at the same instant are ordered by slug, so the order is total.
    /// The server's clock cannot be made to repeat itself, so the rows are
    /// written directly.
    /// </summary>
    [Fact]
    public async Task Saves_made_at_the_same_moment_are_ordered_by_slug()
    {
        var first = await SavedBooks.OwnBookAsync(fixture);
        var second = await SavedBooks.OwnBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await SavedBooks.AccountIdAsync(fixture, email);
        var moment = new DateTimeOffset(2026, 12, 6, 12, 0, 0, TimeSpan.Zero);

        await fixture.ReadAsync(database =>
        {
            database.SavedBooks.AddRange(
                new SavedBookDao { AccountId = accountId, BookId = first.Id, SavedAt = moment },
                new SavedBookDao { AccountId = accountId, BookId = second.Id, SavedAt = moment });

            return database.SaveChangesAsync();
        });

        Assert.Equal(
            new[] { first.Slug, second.Slug }.Order(StringComparer.Ordinal),
            (await SavedBooks.ListAsync(client)).Select(saved => saved.Book.Slug));
    }

    /// <summary>FR-027: a saved book whose recording is withdrawn stays saved.</summary>
    [Fact]
    public async Task A_saved_book_that_loses_its_recording_stays_saved()
    {
        var book = await SavedBooks.OwnBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await SavedBooks.PutAsync(client, book.Slug);

        await fixture.ReadAsync(database => database.Chapters
            .Where(chapter => book.ChapterIds.Contains(chapter.Id))
            .ExecuteUpdateAsync(set => set.SetProperty(
                chapter => chapter.RecordingKey,
                (string?)null)));

        var saved = Assert.Single(await SavedBooks.ListAsync(client));

        Assert.Equal(book.Slug, saved.Book.Slug);
        Assert.False(saved.Book.HasRecording);
    }

    /// <summary>
    /// FR-026 and SC-008: unpublishing hides a save and keeps it, and
    /// publishing again brings it back as it was, its time included.
    /// </summary>
    [Fact]
    public async Task A_saved_book_that_is_unpublished_is_hidden_and_returns_as_it_was()
    {
        var book = await SavedBooks.OwnBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await SavedBooks.AccountIdAsync(fixture, email);

        await SavedBooks.PutAsync(client, book.Slug);
        var before = await SavedBooks.ReadAsync(client, book.Slug);

        await SavedBooks.SetPublicationAsync(fixture, book.Id, PublicationState.Draft);

        Assert.Null(await SavedBooks.ReadAsync(client, book.Slug));
        Assert.Empty(await SavedBooks.ListAsync(client));
        Assert.Equal(1, await SavedBooks.StoredForAccountAsync(fixture, accountId));

        // A removal while hidden answers 204 and changes nothing (research R2).
        await SavedBooks.DeleteAsync(client, book.Slug);
        Assert.Equal(1, await SavedBooks.StoredForAccountAsync(fixture, accountId));

        await SavedBooks.SetPublicationAsync(fixture, book.Id, PublicationState.Published);

        Assert.NotNull(before);
        Assert.Equal(before, await SavedBooks.ReadAsync(client, book.Slug));
        Assert.Equal([before], await SavedBooks.ListAsync(client));
    }

    [Fact]
    public async Task Deleting_the_book_removes_the_save()
    {
        var book = await SavedBooks.OwnBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await SavedBooks.AccountIdAsync(fixture, email);

        await SavedBooks.PutAsync(client, book.Slug);
        Assert.Equal(1, await SavedBooks.StoredForAccountAsync(fixture, accountId));

        await Positions.DeleteBookAsync(fixture, book.Id);

        Assert.Equal(0, await SavedBooks.StoredForAccountAsync(fixture, accountId));
    }

    /// <summary>FR-028: whatever removes an account later removes its saves without knowing they exist.</summary>
    [Fact]
    public async Task Deleting_the_account_removes_its_saves()
    {
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await SavedBooks.AccountIdAsync(fixture, email);

        await SavedBooks.PutAsync(client, SeededCatalogue.RecordedSlug);
        Assert.Equal(1, await SavedBooks.StoredForAccountAsync(fixture, accountId));

        await fixture.ReadAsync(database => database.Users
            .Where(account => account.Id == accountId)
            .ExecuteDeleteAsync());

        Assert.Equal(0, await SavedBooks.StoredForAccountAsync(fixture, accountId));
    }
}
