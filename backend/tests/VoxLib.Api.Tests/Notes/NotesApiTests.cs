using System.Net;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Api.Tests.Listening;

namespace VoxLib.Api.Tests.Notes;

/// <summary>
/// The notes resource (011 contracts/notes.md): a note is a person's text at a
/// chapter and a moment of a listed book, private to the account that wrote it,
/// never cached, written only with the antiforgery header, and capped at five
/// hundred a book.
/// </summary>
[Collection(AccountCollection.Name)]
public class NotesApiTests(AccountApiFixture fixture)
{
    [Fact]
    public async Task A_created_note_answers_201_with_its_location_and_the_chapter_it_is_in()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var before = DateTimeOffset.UtcNow;
        var response = await Notes.PostAsync(client, book.Slug, 2, 2911, "Перечитати історію.");
        var after = DateTimeOffset.UtcNow;

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var note = await Notes.ReadNoteAsync(response);

        Assert.Equal(Notes.PathFor(book.Slug, note.Id), response.Headers.Location?.ToString());
        Assert.Equal(2, note.ChapterPosition);
        Assert.Equal("Другий розділ", note.ChapterTitle);
        Assert.Equal(2911, note.OffsetSeconds);
        Assert.Equal("Перечитати історію.", note.Text);
        Assert.InRange(note.CreatedAt, before.AddMilliseconds(-1), after.AddMilliseconds(1));
        Assert.Equal(note.CreatedAt, note.UpdatedAt);
        Assert.Equal([note], await Notes.ListAsync(client, book.Slug));
    }

    [Fact]
    public async Task The_text_is_kept_trimmed()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var note = await Notes.CreateAsync(client, book.Slug, 1, 0, "  думка \n");

        Assert.Equal("думка", note.Text);
    }

    [Fact]
    public async Task Notes_are_listed_by_chapter_then_moment_then_when_they_were_written()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var late = await Notes.CreateAsync(client, book.Slug, 2, 10, "друга глава, десята секунда");
        var secondInChapter = await Notes.CreateAsync(client, book.Slug, 1, 300, "перша глава, пізніше");
        var first = await Notes.CreateAsync(client, book.Slug, 1, 20, "перша глава, раніше");
        var sameMomentLater = await Notes.CreateAsync(client, book.Slug, 1, 20, "той самий момент, пізніше записана");

        Assert.Equal(
            [first.Id, sameMomentLater.Id, secondInChapter.Id, late.Id],
            (await Notes.ListAsync(client, book.Slug)).Select(note => note.Id));
    }

    [Fact]
    public async Task Moving_a_note_changes_its_chapter_moment_and_place_in_the_list_and_keeps_created_at()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var earlier = await Notes.CreateAsync(client, book.Slug, 2, 10, "раніше");
        var note = await Notes.CreateAsync(client, book.Slug, 2, 99, "було");

        Assert.Equal([earlier.Id, note.Id], (await Notes.ListAsync(client, book.Slug)).Select(listed => listed.Id));

        await Task.Delay(20);
        var response = await Notes.PutAsync(
            client,
            book.Slug,
            note.Id,
            new { chapterPosition = 1, offsetSeconds = 760, text = "  стало " });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var moved = await Notes.ReadNoteAsync(response);

        Assert.Equal(note.Id, moved.Id);
        Assert.Equal(1, moved.ChapterPosition);
        Assert.Equal("Перший розділ", moved.ChapterTitle);
        Assert.Equal(760, moved.OffsetSeconds);
        Assert.Equal("стало", moved.Text);
        Assert.Equal(note.CreatedAt, moved.CreatedAt);
        Assert.True(moved.UpdatedAt > note.UpdatedAt);
        Assert.Equal([moved.Id, earlier.Id], (await Notes.ListAsync(client, book.Slug)).Select(listed => listed.Id));
        Assert.Equal(moved, (await Notes.ListAsync(client, book.Slug))[0]);
    }

    [Fact]
    public async Task Changing_only_the_text_keeps_the_chapter_and_moment_and_moves_updated_at()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var note = await Notes.CreateAsync(client, book.Slug, 2, 99, "було");

        await Task.Delay(20);
        var response = await Notes.PutAsync(
            client,
            book.Slug,
            note.Id,
            new { chapterPosition = 2, offsetSeconds = 99, text = "  стало " });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var changed = await Notes.ReadNoteAsync(response);

        Assert.Equal("стало", changed.Text);
        Assert.Equal(note.Id, changed.Id);
        Assert.Equal(note.ChapterPosition, changed.ChapterPosition);
        Assert.Equal(note.OffsetSeconds, changed.OffsetSeconds);
        Assert.Equal(note.CreatedAt, changed.CreatedAt);
        Assert.True(changed.UpdatedAt > note.UpdatedAt);
        Assert.Equal([changed], await Notes.ListAsync(client, book.Slug));
    }

    [Fact]
    public async Task A_change_without_a_chapter_or_moment_is_refused_naming_each_field()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var note = await Notes.CreateAsync(client, book.Slug, 2, 99, "було");

        var response = await Notes.PutAsync(client, book.Slug, note.Id, new { text = "стало" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(["chapterPosition", "offsetSeconds"], (await Notes.ErrorFieldsAsync(response)).Order());
        Assert.Equal([note], await Notes.ListAsync(client, book.Slug));
    }

    [Fact]
    public async Task A_change_to_a_chapter_the_book_does_not_have_is_refused_naming_chapterPosition_and_changes_nothing()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var note = await Notes.CreateAsync(client, book.Slug, 2, 99, "було");

        var response = await Notes.PutAsync(
            client,
            book.Slug,
            note.Id,
            new { chapterPosition = 99, offsetSeconds = 5, text = "стало" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(["chapterPosition"], await Notes.ErrorFieldsAsync(response));
        Assert.Equal([note], await Notes.ListAsync(client, book.Slug));
    }

    [Fact]
    public async Task A_change_to_a_negative_moment_is_refused_and_changes_nothing()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var note = await Notes.CreateAsync(client, book.Slug, 2, 99, "було");

        var response = await Notes.PutAsync(
            client,
            book.Slug,
            note.Id,
            new { chapterPosition = 1, offsetSeconds = -1, text = "стало" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(["offsetSeconds"], await Notes.ErrorFieldsAsync(response));
        Assert.Equal([note], await Notes.ListAsync(client, book.Slug));
    }

    [Fact]
    public async Task A_deleted_note_is_gone_and_deleting_it_again_succeeds()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var note = await Notes.CreateAsync(client, book.Slug, 1, 5, "на видалення");

        var first = await Notes.DeleteAsync(client, book.Slug, note.Id);
        var again = await Notes.DeleteAsync(client, book.Slug, note.Id);

        Assert.Equal(HttpStatusCode.NoContent, first.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, again.StatusCode);
        Assert.Empty(await Notes.ListAsync(client, book.Slug));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   \n\t ")]
    public async Task A_text_with_nothing_in_it_is_refused_on_create_and_on_change(string text)
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var note = await Notes.CreateAsync(client, book.Slug, 1, 5, "було");

        var create = await Notes.PostAsync(client, book.Slug, 1, 5, text);
        var change = await Notes.PutAsync(client, book.Slug, note.Id, new { chapterPosition = 1, offsetSeconds = 5, text });

        Assert.Equal(HttpStatusCode.BadRequest, create.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, change.StatusCode);
        Assert.Equal(["text"], await Notes.ErrorFieldsAsync(create));
        Assert.Equal(["text"], await Notes.ErrorFieldsAsync(change));
        Assert.Equal(["було"], (await Notes.ListAsync(client, book.Slug)).Select(listed => listed.Text));
    }

    [Fact]
    public async Task Two_thousand_characters_fit_and_one_more_does_not()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var fits = await Notes.PostAsync(client, book.Slug, 1, 1, new string('а', 2000));
        var padded = await Notes.PostAsync(client, book.Slug, 1, 2, "  " + new string('б', 2000) + "  ");
        var tooLong = await Notes.PostAsync(client, book.Slug, 1, 3, new string('в', 2001));

        Assert.Equal(HttpStatusCode.Created, fits.StatusCode);
        Assert.Equal(HttpStatusCode.Created, padded.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        Assert.Equal(["text"], await Notes.ErrorFieldsAsync(tooLong));

        var note = await Notes.ReadNoteAsync(fits);
        var change = await Notes.PutAsync(client, book.Slug, note.Id, new { chapterPosition = 1, offsetSeconds = 5, text = new string('г', 2001) });

        Assert.Equal(HttpStatusCode.BadRequest, change.StatusCode);
        Assert.Equal(["text"], await Notes.ErrorFieldsAsync(change));
    }

    [Fact]
    public async Task A_negative_moment_or_a_missing_field_is_refused_naming_the_field()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var negative = await Notes.PostRawAsync(
            client,
            book.Slug,
            new { chapterPosition = 1, offsetSeconds = -1, text = "x" });
        var empty = await Notes.PostRawAsync(client, book.Slug, new { });
        var zeroChapter = await Notes.PostRawAsync(
            client,
            book.Slug,
            new { chapterPosition = 0, offsetSeconds = 1, text = "x" });
        var noText = await Notes.PutAsync(client, book.Slug, Guid.NewGuid(), new { chapterPosition = 1, offsetSeconds = 1 });

        Assert.Equal(HttpStatusCode.BadRequest, negative.StatusCode);
        Assert.Equal(["offsetSeconds"], await Notes.ErrorFieldsAsync(negative));

        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
        Assert.Equal(
            ["chapterPosition", "offsetSeconds", "text"],
            (await Notes.ErrorFieldsAsync(empty)).Order());

        Assert.Equal(HttpStatusCode.BadRequest, zeroChapter.StatusCode);
        Assert.Equal(["chapterPosition"], await Notes.ErrorFieldsAsync(zeroChapter));

        Assert.Equal(HttpStatusCode.BadRequest, noText.StatusCode);
        Assert.Equal(["text"], await Notes.ErrorFieldsAsync(noText));
        Assert.Empty(await Notes.ListAsync(client, book.Slug));
    }

    [Fact]
    public async Task A_book_that_is_not_listed_has_no_notes_to_read_or_write()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var read = await client.GetAsync(Notes.CollectionFor("no-such-book"));
        var create = await Notes.PostAsync(client, "no-such-book", 1, 1, "x");

        Assert.Equal(HttpStatusCode.NotFound, read.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, create.StatusCode);
    }

    [Fact]
    public async Task A_chapter_the_book_does_not_have_cannot_hold_a_note()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);

        var create = await Notes.PostAsync(client, book.Slug, 3, 1, "x");

        Assert.Equal(HttpStatusCode.NotFound, create.StatusCode);
        Assert.Equal(
            0,
            await Notes.StoredForAccountAsync(fixture, await Notes.AccountIdAsync(fixture, email)));
    }

    [Fact]
    public async Task The_five_hundred_and_first_note_on_a_book_is_refused_with_409()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await Notes.AccountIdAsync(fixture, email);

        await Notes.InsertAsync(fixture, accountId, book.Id, book.ChapterIds[0], 499);

        var fiveHundredth = await Notes.PostAsync(client, book.Slug, 1, 1000, "п'ятисота");
        var over = await Notes.PostAsync(client, book.Slug, 1, 1001, "зайва");

        Assert.Equal(HttpStatusCode.Created, fiveHundredth.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, over.StatusCode);
        Assert.Equal(500, await Notes.StoredForAccountAsync(fixture, accountId));

        // The cap is per book: another book of the same account is not full.
        var other = await Positions.CreateBookAsync(fixture);

        Assert.Equal(
            HttpStatusCode.Created,
            (await Notes.PostAsync(client, other.Slug, 1, 1, "інша книга")).StatusCode);
    }

    [Fact]
    public async Task One_account_never_sees_or_changes_another_accounts_notes()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (mine, _) = await Accounts.SignedInAsync(fixture);
        var (theirs, _) = await Accounts.SignedInAsync(fixture);
        var note = await Notes.CreateAsync(mine, book.Slug, 1, 5, "моя");

        Assert.Empty(await Notes.ListAsync(theirs, book.Slug));

        var change = await Notes.PutAsync(theirs, book.Slug, note.Id, new { chapterPosition = 1, offsetSeconds = 5, text = "чужа" });
        var remove = await Notes.DeleteAsync(theirs, book.Slug, note.Id);

        Assert.Equal(HttpStatusCode.NotFound, change.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, remove.StatusCode);
        Assert.Equal([note], await Notes.ListAsync(mine, book.Slug));
    }

    [Fact]
    public async Task A_note_is_not_reachable_through_another_book()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var other = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var note = await Notes.CreateAsync(client, book.Slug, 1, 5, "тут");

        var change = await Notes.PutAsync(client, other.Slug, note.Id, new { chapterPosition = 1, offsetSeconds = 5, text = "там" });
        var remove = await Notes.DeleteAsync(client, other.Slug, note.Id);

        Assert.Equal(HttpStatusCode.NotFound, change.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, remove.StatusCode);
        Assert.Equal([note], await Notes.ListAsync(client, book.Slug));
    }

    [Fact]
    public async Task A_note_is_seen_from_another_browser_of_the_same_account()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var email = await Accounts.ConfirmedAsync(fixture);
        var first = fixture.CreateSeparateBrowser();
        var second = fixture.CreateSeparateBrowser();

        foreach (var browser in new[] { first, second })
        {
            (await AccountApiFixture.PostAsync(
                browser,
                "/api/account/session",
                new { email, password = Accounts.Password })).EnsureSuccessStatusCode();
        }

        var note = await Notes.CreateAsync(first, book.Slug, 1, 5, "з іншого пристрою");

        Assert.Equal([note], await Notes.ListAsync(second, book.Slug));
    }

    [Fact]
    public async Task An_anonymous_caller_can_neither_read_nor_change_notes_and_is_told_not_to_cache_it()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var client = fixture.CreateSeparateBrowser();

        var responses = new[]
        {
            await client.GetAsync(Notes.CollectionFor(book.Slug)),
            await Notes.PostAsync(client, book.Slug, 1, 1, "x"),
            await Notes.PutAsync(client, book.Slug, Guid.NewGuid(), new { chapterPosition = 1, offsetSeconds = 1, text = "x" }),
            await Notes.DeleteAsync(client, book.Slug, Guid.NewGuid()),
        };

        foreach (var response in responses)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
            Assert.True(response.Headers.CacheControl?.NoStore, $"{response.RequestMessage?.RequestUri}");
        }
    }

    [Fact]
    public async Task Every_answer_is_neither_cached_nor_indexed()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var created = await Notes.PostAsync(client, book.Slug, 1, 1, "x");
        var note = await Notes.ReadNoteAsync(created);

        var responses = new[]
        {
            created,
            await client.GetAsync(Notes.CollectionFor(book.Slug)),
            await Notes.PutAsync(client, book.Slug, note.Id, new { chapterPosition = 1, offsetSeconds = 1, text = "y" }),
            await Notes.PutAsync(client, book.Slug, Guid.NewGuid(), new { chapterPosition = 1, offsetSeconds = 1, text = "y" }),
            await Notes.PostAsync(client, book.Slug, 1, 1, ""),
            await Notes.DeleteAsync(client, book.Slug, note.Id),
            await client.GetAsync(Notes.CollectionFor("no-such-book")),
        };

        foreach (var response in responses)
        {
            Assert.True(response.Headers.CacheControl?.NoStore, $"{response.RequestMessage?.RequestUri} {response.StatusCode}");
            Assert.Equal("noindex", Assert.Single(response.Headers.GetValues("X-Robots-Tag")));
        }
    }

    [Fact]
    public async Task A_write_without_the_antiforgery_header_is_refused_and_changes_nothing()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var note = await Notes.CreateAsync(client, book.Slug, 1, 5, "було");

        var requests = new[]
        {
            new HttpRequestMessage(HttpMethod.Post, Notes.CollectionFor(book.Slug))
            {
                Content = JsonContent(new { chapterPosition = 1, offsetSeconds = 6, text = "нова" }),
            },
            new HttpRequestMessage(HttpMethod.Put, Notes.PathFor(book.Slug, note.Id))
            {
                Content = JsonContent(new { chapterPosition = 1, offsetSeconds = 5, text = "стало" }),
            },
            new HttpRequestMessage(HttpMethod.Delete, Notes.PathFor(book.Slug, note.Id)),
        };

        foreach (var request in requests)
        {
            var response = await client.SendAsync(request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        }

        Assert.Equal([note], await Notes.ListAsync(client, book.Slug));
    }

    /// <summary>FR-020: removing an account removes what it wrote.</summary>
    [Fact]
    public async Task Removing_an_account_removes_its_notes_and_only_its_notes()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (mine, myEmail) = await Accounts.SignedInAsync(fixture);
        var (theirs, theirEmail) = await Accounts.SignedInAsync(fixture);

        await Notes.CreateAsync(mine, book.Slug, 1, 1, "моя");
        await Notes.CreateAsync(theirs, book.Slug, 1, 1, "їхня");

        var myId = await Notes.AccountIdAsync(fixture, myEmail);
        var theirId = await Notes.AccountIdAsync(fixture, theirEmail);

        await fixture.ReadAsync(database => database.Users
            .Where(account => account.Id == myId)
            .ExecuteDeleteAsync());

        Assert.Equal(0, await Notes.StoredForAccountAsync(fixture, myId));
        Assert.Equal(1, await Notes.StoredForAccountAsync(fixture, theirId));
    }

    private static System.Net.Http.Json.JsonContent JsonContent(object body) =>
        System.Net.Http.Json.JsonContent.Create(body);
}
