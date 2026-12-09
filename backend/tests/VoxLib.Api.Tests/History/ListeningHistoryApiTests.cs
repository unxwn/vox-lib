using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Api.Tests.Library;
using VoxLib.Api.Tests.Listening;
using NotesApi = VoxLib.Api.Tests.Notes.Notes;

namespace VoxLib.Api.Tests.History;

/// <summary>
/// The listening history resource (012 contracts/listening-history.md): a few
/// meaningful events per book, delivered in batches that can be repeated, in
/// any order, without loss or duplicates, private to the account that made
/// them, never cached, and written only with the antiforgery header.
/// </summary>
[Collection(AccountCollection.Name)]
public class ListeningHistoryApiTests(AccountApiFixture fixture)
{
    [Fact]
    public async Task Every_kind_round_trips_with_every_field_and_the_posters_device()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var device = Guid.NewGuid();
        var start = History.Ago(TimeSpan.FromMinutes(90));

        var segment = History.Segment(Guid.NewGuid(), (1, 0), (1, 2480), start, start.AddMinutes(41), 2480, 166);
        var pause = History.Pause(Guid.NewGuid(), (1, 2480), start.AddMinutes(41));
        var jump = History.Jump(Guid.NewGuid(), (2, 100), (1, 20), start.AddMinutes(42), "note");
        var advanced = History.ChapterAdvanced(Guid.NewGuid(), (2, 0), start.AddMinutes(43));
        var stop = History.TimerStop(Guid.NewGuid(), (2, 900), start.AddMinutes(44));
        var continued = History.Continued(Guid.NewGuid(), (1, 30), (2, 120), start.AddMinutes(45));
        var continuedWithoutPlace = History.Continued(Guid.NewGuid(), null, (2, 120), start.AddMinutes(46));

        var rejected = await History.RejectedAsync(
            await History.PostEventsAsync(
                client,
                book.Slug,
                device,
                segment,
                pause,
                jump,
                advanced,
                stop,
                continued,
                continuedWithoutPlace));

        Assert.Empty(rejected);

        var items = (await History.ListAsync(client, book.Slug)).ToDictionary(item => item.Id);

        Assert.Equal(7, items.Count);
        Assert.All(items.Values, item => Assert.Equal(device, item.DeviceId));

        var storedSegment = items[(Guid)segment["id"]!];

        Assert.Equal("segment", storedSegment.Kind);
        Assert.Null(storedSegment.Cause);
        Assert.Equal(new History.PlaceItem(1, 0), storedSegment.From);
        Assert.Equal(new History.PlaceItem(1, 2480), storedSegment.To);
        Assert.Equal(start, storedSegment.OccurredAt);
        Assert.Equal(start.AddMinutes(41), storedSegment.EndedAt);
        Assert.Equal(2480, storedSegment.DurationSeconds);
        Assert.Equal(166, storedSegment.Revision);

        var storedJump = items[(Guid)jump["id"]!];

        Assert.Equal("jump", storedJump.Kind);
        Assert.Equal("note", storedJump.Cause);
        Assert.Equal(new History.PlaceItem(2, 100), storedJump.From);
        Assert.Equal(new History.PlaceItem(1, 20), storedJump.To);
        Assert.Equal(storedJump.OccurredAt, storedJump.EndedAt);
        Assert.Null(storedJump.DurationSeconds);

        Assert.Equal("pause", items[(Guid)pause["id"]!].Kind);
        Assert.Null(items[(Guid)pause["id"]!].From);
        Assert.Equal("chapterAdvanced", items[(Guid)advanced["id"]!].Kind);
        Assert.Equal("timerStop", items[(Guid)stop["id"]!].Kind);
        Assert.Equal(new History.PlaceItem(1, 30), items[(Guid)continued["id"]!].From);
        Assert.Equal("continued", items[(Guid)continuedWithoutPlace["id"]!].Kind);
        Assert.Null(items[(Guid)continuedWithoutPlace["id"]!].From);
    }

    [Fact]
    public async Task The_history_is_listed_newest_first_by_when_it_ended_then_by_id()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var start = History.Ago(TimeSpan.FromHours(2));

        // A long segment sorts at the time it ended, above the marker inside it.
        var segment = History.Segment(Guid.NewGuid(), (1, 0), (1, 3000), start, start.AddMinutes(50), 3000);
        var marker = History.ChapterAdvanced(Guid.NewGuid(), (2, 0), start.AddMinutes(20));
        var sameTimeA = History.Pause(Guid.Parse("00000000-0000-0000-0000-00000000000a"), (1, 5), start.AddMinutes(10));
        var sameTimeB = History.Pause(Guid.Parse("00000000-0000-0000-0000-00000000000b"), (1, 5), start.AddMinutes(10));

        await History.PostEventsAsync(client, book.Slug, Guid.NewGuid(), marker, sameTimeA, segment, sameTimeB);

        Assert.Equal(
            [segment["id"], marker["id"], sameTimeB["id"], sameTimeA["id"]],
            (await History.ListAsync(client, book.Slug)).Select(item => (object)item.Id));
    }

    [Fact]
    public async Task An_empty_history_is_an_empty_list_not_a_404()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.GetAsync(History.CollectionFor(book.Slug));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Empty(await History.ListAsync(client, book.Slug));
    }

    [Fact]
    public async Task The_same_batch_posted_twice_leaves_one_row_per_id()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var device = Guid.NewGuid();
        var at = History.Ago(TimeSpan.FromMinutes(5));
        var batch = new object[]
        {
            History.Pause(Guid.NewGuid(), (1, 5), at),
            History.Jump(Guid.NewGuid(), (1, 5), (2, 50), at.AddSeconds(1), "slider"),
        };

        await History.PostEventsAsync(client, book.Slug, device, batch);
        await History.PostEventsAsync(client, book.Slug, device, batch);

        Assert.Equal(2, (await History.ListAsync(client, book.Slug)).Length);
        Assert.Equal(
            2,
            await History.StoredAsync(fixture, await History.AccountIdAsync(fixture, email), book.Id));
    }

    [Fact]
    public async Task A_segments_higher_revision_replaces_where_it_ended_and_a_lower_or_equal_one_changes_nothing()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var device = Guid.NewGuid();
        var id = Guid.NewGuid();
        var start = History.Ago(TimeSpan.FromMinutes(20));

        var first = History.Segment(id, (1, 0), (1, 60), start, start.AddMinutes(1), 60, 1);
        var longer = History.Segment(id, (1, 0), (1, 300), start, start.AddMinutes(5), 300, 2);
        var staleEqual = History.Segment(id, (1, 0), (1, 90), start, start.AddMinutes(2), 90, 2);
        var staleLower = History.Segment(id, (1, 0), (1, 30), start, start.AddSeconds(30), 30, 1);

        await History.PostEventsAsync(client, book.Slug, device, first);
        await History.PostEventsAsync(client, book.Slug, device, longer);
        await History.PostEventsAsync(client, book.Slug, device, staleEqual);
        await History.PostEventsAsync(client, book.Slug, device, staleLower);

        var stored = Assert.Single(await History.ListAsync(client, book.Slug));

        Assert.Equal(new History.PlaceItem(1, 300), stored.To);
        Assert.Equal(start.AddMinutes(5), stored.EndedAt);
        Assert.Equal(300, stored.DurationSeconds);
        Assert.Equal(2, stored.Revision);
    }

    [Fact]
    public async Task Posting_revision_3_then_2_gives_the_same_row_as_posting_2_then_3()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var start = History.Ago(TimeSpan.FromMinutes(20));
        var idThenLower = Guid.NewGuid();
        var idLowerFirst = Guid.NewGuid();

        Dictionary<string, object?> Revision(Guid id, int revision) =>
            History.Segment(id, (1, 0), (1, revision * 100), start, start.AddMinutes(revision), revision * 100, revision);

        var device = Guid.NewGuid();

        await History.PostEventsAsync(client, book.Slug, device, Revision(idThenLower, 3));
        await History.PostEventsAsync(client, book.Slug, device, Revision(idThenLower, 2));
        await History.PostEventsAsync(client, book.Slug, device, Revision(idLowerFirst, 2));
        await History.PostEventsAsync(client, book.Slug, device, Revision(idLowerFirst, 3));

        var items = (await History.ListAsync(client, book.Slug)).ToDictionary(item => item.Id);

        Assert.Equal(items[idThenLower] with { Id = idLowerFirst }, items[idLowerFirst]);
        Assert.Equal(300, items[idLowerFirst].DurationSeconds);
    }

    [Fact]
    public async Task A_different_kind_under_an_existing_id_changes_nothing()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var device = Guid.NewGuid();
        var id = Guid.NewGuid();
        var at = History.Ago(TimeSpan.FromMinutes(5));

        await History.PostEventsAsync(client, book.Slug, device, History.Pause(id, (1, 5), at));

        var response = await History.PostEventsAsync(
            client,
            book.Slug,
            device,
            History.With(History.TimerStop(id, (2, 99), at.AddSeconds(5)), "revision", 4));

        Assert.Empty(await History.RejectedAsync(response));

        var stored = Assert.Single(await History.ListAsync(client, book.Slug));

        Assert.Equal("pause", stored.Kind);
        Assert.Equal(new History.PlaceItem(1, 5), stored.To);
        Assert.Equal(0, stored.Revision);
    }

    public static TheoryData<string> BrokenRules =>
    [
        "unknown kind",
        "jump without a cause",
        "cause on a pause",
        "segment without from",
        "segment without a duration",
        "duration of a week and a second",
        "ended before it began",
        "chapter position 0",
        "negative offset",
        "negative revision",
        "unknown cause",
    ];

    [Theory]
    [MemberData(nameof(BrokenRules))]
    public async Task An_event_that_breaks_a_rule_is_rejected_alone_and_the_rest_of_the_batch_is_stored(string rule)
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var at = History.Ago(TimeSpan.FromMinutes(10));
        var good = History.Pause(Guid.NewGuid(), (1, 5), at);
        var bad = Broken(rule, at);

        var rejected = await History.RejectedAsync(
            await History.PostEventsAsync(client, book.Slug, Guid.NewGuid(), bad, good));

        Assert.Equal([(Guid)bad["id"]!], rejected);
        Assert.Equal([(Guid)good["id"]!], (await History.ListAsync(client, book.Slug)).Select(item => item.Id));
    }

    private static Dictionary<string, object?> Broken(string rule, DateTimeOffset at)
    {
        var id = Guid.NewGuid();
        var segment = History.Segment(id, (1, 0), (1, 60), at, at.AddMinutes(1), 60);

        return rule switch
        {
            "unknown kind" => History.With(History.Pause(id, (1, 5), at), "kind", "applause"),
            "jump without a cause" => History.Without(History.Jump(id, (1, 0), (2, 0), at, "note"), "cause"),
            "cause on a pause" => History.With(History.Pause(id, (1, 5), at), "cause", "note"),
            "segment without from" => History.Without(segment, "from"),
            "segment without a duration" => History.Without(segment, "durationSeconds"),
            "duration of a week and a second" => History.With(segment, "durationSeconds", 604_801),
            "ended before it began" => History.With(segment, "endedAt", at.AddSeconds(-1)),
            "chapter position 0" => History.With(History.Pause(id, (1, 5), at), "to", History.At(0, 5)),
            "negative offset" => History.With(History.Pause(id, (1, 5), at), "to", History.At(1, -1)),
            "negative revision" => History.With(History.Pause(id, (1, 5), at), "revision", -1),
            "unknown cause" => History.With(History.Jump(id, (1, 0), (2, 0), at, "note"), "cause", "whim"),
            _ => throw new ArgumentOutOfRangeException(nameof(rule), rule, "No such case."),
        };
    }

    [Fact]
    public async Task A_time_in_the_future_is_stored_capped_at_the_servers_now()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var future = DateTimeOffset.UtcNow.AddHours(3);

        var before = DateTimeOffset.UtcNow;
        var rejected = await History.RejectedAsync(
            await History.PostEventsAsync(
                client,
                book.Slug,
                Guid.NewGuid(),
                History.Segment(Guid.NewGuid(), (1, 0), (1, 60), future, future.AddMinutes(1), 60),
                History.Pause(Guid.NewGuid(), (1, 60), future.AddMinutes(1))));
        var after = DateTimeOffset.UtcNow;

        Assert.Empty(rejected);

        foreach (var item in await History.ListAsync(client, book.Slug))
        {
            Assert.InRange(item.OccurredAt, before.AddMilliseconds(-1), after.AddMilliseconds(1));
            Assert.InRange(item.EndedAt, before.AddMilliseconds(-1), after.AddMilliseconds(1));
        }
    }

    [Theory]
    [InlineData("missing")]
    [InlineData("not a uuid")]
    public async Task A_delivery_without_a_usable_device_is_a_400_naming_it(string case_)
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var events = new[] { History.Pause(Guid.NewGuid(), (1, 5), History.Ago(TimeSpan.FromMinutes(1))) };

        var response = await History.PostRawAsync(
            client,
            book.Slug,
            case_ == "missing" ? new { events } : new { deviceId = "not-a-uuid", events });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("deviceId", await History.ErrorFieldsAsync(response));
    }

    [Fact]
    public async Task A_delivery_of_no_events_or_of_more_than_a_hundred_is_a_400_naming_them()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var device = Guid.NewGuid();
        var at = History.Ago(TimeSpan.FromMinutes(1));

        var none = await History.PostEventsAsync(client, book.Slug, device);
        var missing = await History.PostRawAsync(client, book.Slug, new { deviceId = device });
        var tooMany = await History.PostEventsAsync(
            client,
            book.Slug,
            device,
            [.. Enumerable.Range(0, 101).Select(_ => (object)History.Pause(Guid.NewGuid(), (1, 5), at))]);

        foreach (var response in new[] { none, missing, tooMany })
        {
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            Assert.Contains("events", await History.ErrorFieldsAsync(response));
        }

        Assert.Empty(await History.ListAsync(client, book.Slug));
    }

    [Fact]
    public async Task A_hundred_events_are_accepted()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var at = History.Ago(TimeSpan.FromMinutes(200));

        var response = await History.PostEventsAsync(
            client,
            book.Slug,
            Guid.NewGuid(),
            [.. Enumerable.Range(0, 100).Select(index => (object)History.Pause(Guid.NewGuid(), (1, 5), at.AddMinutes(index)))]);

        Assert.Empty(await History.RejectedAsync(response));
        Assert.Equal(100, (await History.ListAsync(client, book.Slug)).Length);
    }

    [Fact]
    public async Task Another_accounts_event_id_changes_nothing_and_neither_account_lists_the_others_events()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (mine, _) = await Accounts.SignedInAsync(fixture);
        var (theirs, _) = await Accounts.SignedInAsync(fixture);
        var id = Guid.NewGuid();
        var at = History.Ago(TimeSpan.FromMinutes(5));
        var start = at.AddMinutes(-5);

        await History.PostEventsAsync(
            mine,
            book.Slug,
            Guid.NewGuid(),
            History.Segment(id, (1, 0), (1, 60), start, start.AddMinutes(1), 60, 1));

        var response = await History.PostEventsAsync(
            theirs,
            book.Slug,
            Guid.NewGuid(),
            History.Segment(id, (2, 0), (2, 999), start, start.AddMinutes(9), 999, 9));

        Assert.Empty(await History.RejectedAsync(response));

        var kept = Assert.Single(await History.ListAsync(mine, book.Slug));

        Assert.Equal(new History.PlaceItem(1, 60), kept.To);
        Assert.Equal(1, kept.Revision);
        Assert.Empty(await History.ListAsync(theirs, book.Slug));
    }

    [Fact]
    public async Task An_anonymous_caller_can_neither_read_nor_deliver_and_is_told_not_to_cache_it()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var client = fixture.CreateSeparateBrowser();

        var responses = new[]
        {
            await client.GetAsync(History.CollectionFor(book.Slug)),
            await History.PostEventsAsync(
                client,
                book.Slug,
                Guid.NewGuid(),
                History.Pause(Guid.NewGuid(), (1, 5), History.Ago(TimeSpan.FromMinutes(1)))),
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

        var responses = new[]
        {
            await client.GetAsync(History.CollectionFor(book.Slug)),
            await History.PostEventsAsync(
                client,
                book.Slug,
                Guid.NewGuid(),
                History.Pause(Guid.NewGuid(), (1, 5), History.Ago(TimeSpan.FromMinutes(1)))),
            await History.PostEventsAsync(client, book.Slug, Guid.NewGuid()),
            await client.GetAsync(History.CollectionFor("no-such-book")),
        };

        foreach (var response in responses)
        {
            Assert.True(response.Headers.CacheControl?.NoStore, $"{response.RequestMessage?.RequestUri} {response.StatusCode}");
            Assert.Equal("noindex", Assert.Single(response.Headers.GetValues("X-Robots-Tag")));
        }
    }

    [Fact]
    public async Task A_delivery_without_the_antiforgery_header_is_refused_and_stores_nothing()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await client.PostAsJsonAsync(
            History.EventsFor(book.Slug),
            new
            {
                deviceId = Guid.NewGuid(),
                events = new[] { History.Pause(Guid.NewGuid(), (1, 5), History.Ago(TimeSpan.FromMinutes(1))) },
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(await History.ListAsync(client, book.Slug));
    }

    [Fact]
    public async Task An_unknown_book_is_a_404_for_a_read_and_for_a_delivery()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var read = await client.GetAsync(History.CollectionFor("no-such-book"));
        var delivery = await History.PostEventsAsync(
            client,
            "no-such-book",
            Guid.NewGuid(),
            History.Pause(Guid.NewGuid(), (1, 5), History.Ago(TimeSpan.FromMinutes(1))));

        Assert.Equal(HttpStatusCode.NotFound, read.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, delivery.StatusCode);
    }

    [Fact]
    public async Task Clearing_empties_the_history_and_leaves_the_position_the_notes_and_the_saved_book_alone()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, email) = await Accounts.SignedInAsync(fixture);
        var accountId = await History.AccountIdAsync(fixture, email);
        var at = History.Ago(TimeSpan.FromMinutes(10));

        await Positions.PutAsync(client, book.Slug, 2, 77, false, at);
        await NotesApi.CreateAsync(client, book.Slug, 1, 5, "лишається");
        await SavedBooks.PutAsync(client, book.Slug);
        await History.PostEventsAsync(client, book.Slug, Guid.NewGuid(), History.Pause(Guid.NewGuid(), (1, 5), at));

        var response = await History.ClearAsync(client, book.Slug);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Empty(await History.ListAsync(client, book.Slug));
        Assert.Equal(0, await History.StoredAsync(fixture, accountId, book.Id));
        Assert.Equal(2, (await Positions.ReadAsync(client, book.Slug))?.ChapterPosition);
        Assert.Single(await NotesApi.ListAsync(client, book.Slug));
        Assert.NotNull(await SavedBooks.ReadAsync(client, book.Slug));
    }

    [Fact]
    public async Task Clearing_twice_answers_204_twice()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        Assert.Equal(HttpStatusCode.NoContent, (await History.ClearAsync(client, book.Slug)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await History.ClearAsync(client, book.Slug)).StatusCode);
    }

    [Fact]
    public async Task Clearing_touches_neither_another_book_nor_another_account()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var other = await Positions.CreateBookAsync(fixture);
        var (mine, _) = await Accounts.SignedInAsync(fixture);
        var (theirs, _) = await Accounts.SignedInAsync(fixture);
        var at = History.Ago(TimeSpan.FromMinutes(10));

        await History.PostEventsAsync(mine, book.Slug, Guid.NewGuid(), History.Pause(Guid.NewGuid(), (1, 5), at));
        await History.PostEventsAsync(mine, other.Slug, Guid.NewGuid(), History.Pause(Guid.NewGuid(), (1, 5), at));
        await History.PostEventsAsync(theirs, book.Slug, Guid.NewGuid(), History.Pause(Guid.NewGuid(), (1, 5), at));

        await History.ClearAsync(mine, book.Slug);

        Assert.Empty(await History.ListAsync(mine, book.Slug));
        Assert.Single(await History.ListAsync(mine, other.Slug));
        Assert.Single(await History.ListAsync(theirs, book.Slug));
    }

    [Fact]
    public async Task An_event_from_before_the_clear_is_accepted_and_not_stored_and_one_after_it_is_stored()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var before = History.Ago(TimeSpan.FromMinutes(5));

        await History.ClearAsync(client, book.Slug);

        var late = History.Pause(Guid.NewGuid(), (1, 5), before);
        var rejected = await History.RejectedAsync(
            await History.PostEventsAsync(client, book.Slug, Guid.NewGuid(), late));

        Assert.Empty(rejected);
        Assert.Empty(await History.ListAsync(client, book.Slug));

        await Task.Delay(1100);

        var after = History.Pause(Guid.NewGuid(), (1, 9), DateTimeOffset.UtcNow);

        await History.PostEventsAsync(client, book.Slug, Guid.NewGuid(), after);

        Assert.Equal([(Guid)after["id"]!], (await History.ListAsync(client, book.Slug)).Select(item => item.Id));
    }

    [Fact]
    public async Task Clearing_an_unknown_book_is_a_404_signed_out_a_401_and_without_the_antiforgery_header_a_400()
    {
        var book = await Positions.CreateBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var anonymous = fixture.CreateSeparateBrowser();

        Assert.Equal(HttpStatusCode.NotFound, (await History.ClearAsync(client, "no-such-book")).StatusCode);

        var signedOut = await History.ClearAsync(anonymous, book.Slug);

        Assert.Equal(HttpStatusCode.Unauthorized, signedOut.StatusCode);
        Assert.True(signedOut.Headers.CacheControl?.NoStore);

        var bare = await client.DeleteAsync(History.CollectionFor(book.Slug));

        Assert.Equal(HttpStatusCode.BadRequest, bare.StatusCode);
    }
}
