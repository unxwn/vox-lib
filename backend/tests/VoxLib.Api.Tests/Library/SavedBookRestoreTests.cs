using System.Net;
using System.Net.Http.Json;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Library;

/// <summary>
/// Saving at a time of its own, which is what the undo of a removal sends (023 research R3): the
/// book returns to its place in «Збережені», the time is capped at the server's, and a book
/// already saved keeps its own.
/// </summary>
[Collection(AccountCollection.Name)]
public class SavedBookRestoreTests(AccountApiFixture fixture)
{
    [Fact]
    public async Task A_save_with_no_body_is_made_now_as_before()
    {
        var book = await SavedBooks.OwnBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var before = DateTimeOffset.UtcNow;
        var response = await SavedBooks.PutAsync(client, book.Slug);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.InRange((await SavedBooks.ReadAsync(client, book.Slug))!.SavedAt, before.AddMilliseconds(-1), DateTimeOffset.UtcNow.AddMilliseconds(1));
    }

    [Fact]
    public async Task A_body_without_a_time_is_made_now()
    {
        var book = await SavedBooks.OwnBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var before = DateTimeOffset.UtcNow;
        var response = await PutAtAsync(client, book.Slug, new { });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.InRange((await SavedBooks.ReadAsync(client, book.Slug))!.SavedAt, before.AddMilliseconds(-1), DateTimeOffset.UtcNow.AddMilliseconds(1));
    }

    [Fact]
    public async Task A_past_time_is_kept_and_orders_the_collection()
    {
        var older = await SavedBooks.OwnBookAsync(fixture);
        var newer = await SavedBooks.OwnBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);
        var then = new DateTimeOffset(2026, 12, 1, 9, 30, 0, TimeSpan.Zero);

        await SavedBooks.PutAsync(client, newer.Slug);

        // Saved after, but asked to be at an earlier time: it sorts below the other.
        var response = await PutAtAsync(client, older.Slug, new { savedAt = then });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(then, (await SavedBooks.ReadAsync(client, older.Slug))!.SavedAt);
        Assert.Equal(
            [newer.Slug, older.Slug],
            (await SavedBooks.ListAsync(client)).Select(saved => saved.Book.Slug));
    }

    [Fact]
    public async Task A_future_time_is_capped_at_now()
    {
        var book = await SavedBooks.OwnBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await PutAtAsync(client, book.Slug, new { savedAt = DateTimeOffset.UtcNow.AddDays(3) });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.True((await SavedBooks.ReadAsync(client, book.Slug))!.SavedAt <= DateTimeOffset.UtcNow.AddMilliseconds(1));
    }

    [Fact]
    public async Task A_book_already_saved_keeps_its_own_time()
    {
        var book = await SavedBooks.OwnBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await SavedBooks.PutAsync(client, book.Slug);

        var first = (await SavedBooks.ReadAsync(client, book.Slug))!.SavedAt;
        var response = await PutAtAsync(client, book.Slug, new { savedAt = first.AddDays(-10) });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(first, (await SavedBooks.ReadAsync(client, book.Slug))!.SavedAt);
    }

    [Fact]
    public async Task A_malformed_date_is_refused_and_saves_nothing()
    {
        var book = await SavedBooks.OwnBookAsync(fixture);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var response = await PutAtAsync(client, book.Slug, new { savedAt = "not a date" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Null(await SavedBooks.ReadAsync(client, book.Slug));
    }

    private static async Task<HttpResponseMessage> PutAtAsync(HttpClient client, string slug, object body)
    {
        var request = new HttpRequestMessage(HttpMethod.Put, SavedBooks.PathFor(slug))
        {
            Content = JsonContent.Create(body),
        };

        request.Headers.Add("X-XSRF-TOKEN", await AccountApiFixture.TokenAsync(client));

        return await client.SendAsync(request);
    }
}
