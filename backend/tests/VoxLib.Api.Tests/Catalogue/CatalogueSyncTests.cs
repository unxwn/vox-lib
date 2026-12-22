using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Book;
using VoxLib.Dal.Seed;
using VoxLib.Model.Book;
using static VoxLib.Api.Tests.Infrastructure.Sources;

namespace VoxLib.Api.Tests.Catalogue;

/// <summary>
/// SC-004 and SC-005: every row of the operations table in data-model.md
/// section 1, over a database that holds an account, a session and listening
/// positions, which no run may disturb. Each test has a database of its own.
/// </summary>
public class CatalogueSyncTests
{
    private static readonly SeedAuthor Vovchok = Person("Марко Вовчок", "Вовчок Марко");
    private static readonly SeedAuthor Ukrainka = Person("Леся Українка", "Українка Леся");

    private static CatalogueSource Initial() =>
        Of(
            [Vovchok, Ukrainka],
            Entry("maria", [Vovchok.Name], [Chapter(1, "recordings/a.mp3"), Chapter(2, "recordings/b.mp3"), Chapter(3)]),
            Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/c.mp3")]));

    private static async Task<BookDao> BookAsync(SyncDatabase db, string slug)
    {
        await using var database = db.Open();

        return await database.Books
            .Include(book => book.Credits)
            .Include(book => book.Chapters)
            .SingleAsync(book => book.Slug == slug);
    }

    [Fact]
    public async Task An_empty_database_gets_every_person_book_credit_and_chapter()
    {
        await using var db = await SyncDatabase.CreateAsync();

        var report = await db.SyncAsync(Initial());

        Assert.Equal(new SyncReport(2, 0, 0, 0, 2, 0, 0), report);

        var maria = await BookAsync(db, "maria");
        Assert.Equal("Book maria", maria.Title);
        Assert.Single(maria.Credits);
        Assert.Equal([1, 2, 3], maria.Chapters.Select(chapter => chapter.Position).Order());
        Assert.Equal("recordings/b.mp3", maria.Chapters.Single(chapter => chapter.Position == 2).RecordingKey);
        Assert.Equal(TimeSpan.FromSeconds(600), maria.Chapters[0].RunningTime);
    }

    [Fact]
    public async Task A_second_identical_run_reports_no_change_and_writes_nothing()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());
        var before = await BookAsync(db, "maria");

        var report = await db.SyncAsync(Initial());

        Assert.Equal(new SyncReport(0, 0, 0, 2, 0, 0, 2), report);
        Assert.False(report.ChangedAnything);

        var after = await BookAsync(db, "maria");
        Assert.Equal(before.Id, after.Id);
        Assert.Equal(before.AddedToCatalogue, after.AddedToCatalogue);
        Assert.Equal(
            before.Chapters.Select(chapter => chapter.Id).Order(),
            after.Chapters.Select(chapter => chapter.Id).Order());
    }

    [Fact]
    public async Task The_embedded_catalogue_synchronises_to_no_change_the_second_time()
    {
        await using var db = await SyncDatabase.CreateAsync();

        var first = await db.SyncAsync(CatalogueSource.Embedded());
        var second = await db.SyncAsync(CatalogueSource.Embedded());

        Assert.True(first.ChangedAnything);
        Assert.False(second.ChangedAnything);
        Assert.Equal(first.BooksAdded, second.BooksUnchanged);
        Assert.Equal(first.PeopleAdded, second.PeopleUnchanged);
    }

    [Fact]
    public async Task An_edited_book_is_updated_in_place_keeping_its_id_and_the_day_it_was_added()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());
        var before = await BookAsync(db, "maria");

        var edited = Of(
            [Vovchok, Ukrainka],
            Entry("maria", [Vovchok.Name], [Chapter(1, "recordings/a.mp3"), Chapter(2, "recordings/b.mp3"), Chapter(3)], title: "Марія"),
            Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/c.mp3")]));
        var report = await db.SyncAsync(edited);

        Assert.Equal(new SyncReport(0, 1, 0, 1, 0, 0, 2), report);

        var after = await BookAsync(db, "maria");
        Assert.Equal("Марія", after.Title);
        Assert.Equal(before.Id, after.Id);
        Assert.Equal(before.AddedToCatalogue, after.AddedToCatalogue);
    }

    [Fact]
    public async Task A_person_is_updated_in_place_and_one_the_source_dropped_is_left_alone()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());

        var renamed = Vovchok with { SortName = "Вовчок, Марко" };
        var report = await db.SyncAsync(Of([renamed], Entry("maria", [renamed.Name], [Chapter(1)])));

        Assert.Equal(1, report.PeopleUpdated);
        Assert.Equal(1, report.PeopleUnchanged);

        await using var database = db.Open();
        Assert.Equal(
            "Вовчок, Марко",
            (await database.Authors.SingleAsync(author => author.Slug == Vovchok.Slug)).SortName);
        Assert.True(await database.Authors.AnyAsync(author => author.Slug == Ukrainka.Slug));
    }

    [Fact]
    public async Task A_chapter_retitled_re_timed_and_re_recorded_keeps_its_id_and_its_listeners_position()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());
        await db.AddListenerAsync("a@example.test", ("maria", 2));
        var before = (await BookAsync(db, "maria")).Chapters.Single(chapter => chapter.Position == 2);

        var edited = Of(
            [Vovchok, Ukrainka],
            Entry(
                "maria",
                [Vovchok.Name],
                [Chapter(1, "recordings/a.mp3"), Chapter(2, "recordings/new.mp3", "Нова назва", 700), Chapter(3)]),
            Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/c.mp3")]));
        await db.SyncAsync(edited);

        var after = (await BookAsync(db, "maria")).Chapters.Single(chapter => chapter.Position == 2);
        Assert.Equal(before.Id, after.Id);
        Assert.Equal("Нова назва", after.Title);
        Assert.Equal(TimeSpan.FromSeconds(700), after.RunningTime);
        Assert.Equal("recordings/new.mp3", after.RecordingKey);
        Assert.Equal((1, 1, 1), await db.CountsAsync());
    }

    [Fact]
    public async Task A_chapter_the_source_dropped_goes_with_its_listening_position_and_no_other()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());
        await db.AddListenerAsync("a@example.test", ("maria", 3));
        await db.AddListenerAsync("b@example.test", ("maria", 1));

        var shorter = Of(
            [Vovchok, Ukrainka],
            Entry("maria", [Vovchok.Name], [Chapter(1, "recordings/a.mp3"), Chapter(2, "recordings/b.mp3")]),
            Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/c.mp3")]));
        await db.SyncAsync(shorter);

        Assert.Equal(2, (await BookAsync(db, "maria")).Chapters.Count);
        Assert.Equal((2, 2, 1), await db.CountsAsync());
    }

    [Fact]
    public async Task A_chapter_the_source_added_is_inserted()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());

        var longer = Of(
            [Vovchok, Ukrainka],
            Entry("maria", [Vovchok.Name], [Chapter(1, "recordings/a.mp3"), Chapter(2, "recordings/b.mp3"), Chapter(3), Chapter(4, "recordings/d.mp3")]),
            Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/c.mp3")]));
        var report = await db.SyncAsync(longer);

        Assert.Equal(1, report.BooksUpdated);
        Assert.Equal(4, (await BookAsync(db, "maria")).Chapters.Count);
    }

    [Fact]
    public async Task A_book_the_source_dropped_is_withdrawn_keeps_its_positions_and_returns_as_the_same_book()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());
        await db.AddListenerAsync("a@example.test", ("maria", 2));
        var first = await BookAsync(db, "maria");
        var id = first.Id;

        var without = Of([Vovchok, Ukrainka], Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/c.mp3")]));
        var withdrawn = await db.SyncAsync(without);

        Assert.Equal(new SyncReport(0, 0, 1, 1, 0, 0, 2), withdrawn);
        Assert.Equal(PublicationState.Draft, (await BookAsync(db, "maria")).PublicationState);
        Assert.Equal((1, 1, 1), await db.CountsAsync());

        // Already withdrawn: no write, and it is counted as unchanged.
        Assert.Equal(new SyncReport(0, 0, 0, 2, 0, 0, 2), await db.SyncAsync(without));

        var back = await db.SyncAsync(Initial());

        Assert.Equal(1, back.BooksUpdated);
        var returned = await BookAsync(db, "maria");
        Assert.Equal(id, returned.Id);
        Assert.Equal(PublicationState.Published, returned.PublicationState);

        // The addition time is when the book first joined, not when it came back
        // (024 FR-007).
        Assert.Equal(first.AddedToCatalogue, returned.AddedToCatalogue);
        Assert.Equal((1, 1, 1), await db.CountsAsync());
    }

    [Fact]
    public async Task A_recommended_place_is_copied_changed_and_cleared_by_the_source()
    {
        await using var db = await SyncDatabase.CreateAsync();
        CatalogueSource With(int? place) =>
            Of([Vovchok], Entry("maria", [Vovchok.Name], [Chapter(1)], recommendedPlace: place));

        await db.SyncAsync(With(2));
        Assert.Equal(2, (await BookAsync(db, "maria")).RecommendedPlace);

        var changed = await db.SyncAsync(With(1));
        Assert.Equal(1, changed.BooksUpdated);
        Assert.Equal(1, (await BookAsync(db, "maria")).RecommendedPlace);

        var cleared = await db.SyncAsync(With(null));
        Assert.Equal(1, cleared.BooksUpdated);
        Assert.Null((await BookAsync(db, "maria")).RecommendedPlace);

        // Differs compares the place, so an unchanged source writes nothing.
        Assert.False((await db.SyncAsync(With(null))).ChangedAnything);
    }

    [Fact]
    public async Task A_book_the_source_marks_draft_is_an_update_not_a_withdrawal()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());

        var report = await db.SyncAsync(Of(
            [Vovchok, Ukrainka],
            Entry("maria", [Vovchok.Name], [Chapter(1, "recordings/a.mp3"), Chapter(2, "recordings/b.mp3"), Chapter(3)], state: PublicationState.Draft),
            Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/c.mp3")])));

        Assert.Equal(1, report.BooksUpdated);
        Assert.Equal(0, report.BooksWithdrawn);
        Assert.Equal(PublicationState.Draft, (await BookAsync(db, "maria")).PublicationState);
    }

    [Fact]
    public async Task Keys_swapped_between_two_chapters_in_one_run_do_not_meet_in_the_unique_index()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());

        var swapped = Of(
            [Vovchok, Ukrainka],
            Entry("maria", [Vovchok.Name], [Chapter(1, "recordings/b.mp3"), Chapter(2, "recordings/a.mp3"), Chapter(3)]),
            Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/c.mp3")]));
        await db.SyncAsync(swapped);

        var chapters = (await BookAsync(db, "maria")).Chapters.OrderBy(chapter => chapter.Position).ToList();
        Assert.Equal("recordings/b.mp3", chapters[0].RecordingKey);
        Assert.Equal("recordings/a.mp3", chapters[1].RecordingKey);
    }

    [Fact]
    public async Task A_key_may_move_from_a_withdrawn_book_to_a_new_one()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());

        var report = await db.SyncAsync(Of(
            [Vovchok, Ukrainka],
            Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/c.mp3")]),
            Entry("nova", [Vovchok.Name], [Chapter(1, "recordings/a.mp3")])));

        Assert.Equal(1, report.BooksAdded);
        Assert.Equal(1, report.BooksWithdrawn);
        Assert.Equal("recordings/a.mp3", (await BookAsync(db, "nova")).Chapters.Single().RecordingKey);
        Assert.Null((await BookAsync(db, "maria")).Chapters.Single(chapter => chapter.Position == 1).RecordingKey);
    }

    [Fact]
    public async Task Credits_are_replaced_where_they_differ()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());

        // Ukrainka joins as compiler, Vovchok goes.
        var report = await db.SyncAsync(Of(
            [Vovchok, Ukrainka],
            Entry("maria", [Ukrainka.Name], [Chapter(1, "recordings/a.mp3"), Chapter(2, "recordings/b.mp3"), Chapter(3)], role: CreditRole.Compiler),
            Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/c.mp3")])));

        Assert.Equal(1, report.BooksUpdated);

        var credit = Assert.Single((await BookAsync(db, "maria")).Credits);
        Assert.Equal(CreditRole.Compiler, credit.Role);

        await using var database = db.Open();
        Assert.Equal(
            Ukrainka.Slug,
            (await database.Authors.SingleAsync(author => author.Id == credit.AuthorId)).Slug);
    }

    [Fact]
    public async Task A_role_change_for_the_same_person_is_an_update_of_the_credit()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());

        await db.SyncAsync(Of(
            [Vovchok, Ukrainka],
            Entry("maria", [Vovchok.Name], [Chapter(1, "recordings/a.mp3"), Chapter(2, "recordings/b.mp3"), Chapter(3)], role: CreditRole.Compiler),
            Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/c.mp3")])));

        Assert.Equal(CreditRole.Compiler, Assert.Single((await BookAsync(db, "maria")).Credits).Role);
    }

    [Fact]
    public async Task No_run_changes_the_number_of_accounts_sessions_or_positions()
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Initial());
        await db.AddListenerAsync("a@example.test", ("maria", 1), ("lisova", 1));
        var before = await db.CountsAsync();

        await db.SyncAsync(Of([Ukrainka], Entry("lisova", [Ukrainka.Name], [Chapter(1, "recordings/z.mp3", "Інша")])));
        await db.SyncAsync(CatalogueSource.Embedded());
        await db.SyncAsync(Initial());

        Assert.Equal((1, 1, 2), before);
        Assert.Equal(before, await db.CountsAsync());
    }
}
