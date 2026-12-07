using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.Library;

/// <summary>
/// The saved-books resource (008 research R2 and R5): saving and removing are
/// idempotent, a save belongs to one account and is seen by no other, only a
/// listed book can be saved, and every write is guarded as the account's other
/// writes are.
/// </summary>
[Collection(AccountCollection.Name)]
public class SavedBookTests(AccountApiFixture fixture)
{
    private const string Slug = SeededCatalogue.RecordedSlug;

    [Fact]
    public async Task An_anonymous_caller_can_neither_read_nor_change_saves()
    {
        var client = fixture.CreateSeparateBrowser();

        var list = await client.GetAsync(SavedBooks.CollectionPath);
        var read = await client.GetAsync(SavedBooks.PathFor(Slug));
        var save = await SavedBooks.PutAsync(client, Slug);
        var remove = await SavedBooks.DeleteAsync(client, Slug);

        Assert.Equal(HttpStatusCode.Unauthorized, list.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, read.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, save.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, remove.StatusCode);
    }

    [Fact]
    public async Task A_saved_book_is_read_back_as_the_item_and_in_the_collection()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var before = DateTimeOffset.UtcNow;
        var save = await SavedBooks.PutAsync(client, Slug);
        var after = DateTimeOffset.UtcNow;

        Assert.Equal(HttpStatusCode.NoContent, save.StatusCode);

        var item = await SavedBooks.ReadAsync(client, Slug);

        Assert.NotNull(item);
        Assert.Equal(Slug, item.Book.Slug);
        Assert.True(item.Book.HasRecording);

        // The server's clock, not the client's. PostgreSQL keeps microseconds,
        // so allow for the ticks it drops.
        Assert.InRange(item.SavedAt, before.AddMilliseconds(-1), after.AddMilliseconds(1));

        Assert.Equal([item], await SavedBooks.ListAsync(client));
    }

    /// <summary>
    /// Another device of the same account sees the save: it belongs to the
    /// account, not to the browser that made it (SC-001).
    /// </summary>
    [Fact]
    public async Task A_save_is_seen_from_another_browser_of_the_same_account()
    {
        var email = await Accounts.ConfirmedAsync(fixture);
        var first = await SignInAsync(email);
        var second = await SignInAsync(email);

        await SavedBooks.PutAsync(first, Slug);

        Assert.NotNull(await SavedBooks.ReadAsync(second, Slug));
    }

    /// <summary>FR-029: saving again keeps the first time, so the order does not change.</summary>
    [Fact]
    public async Task Saving_twice_keeps_the_first_saved_at()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await SavedBooks.PutAsync(client, Slug);
        var first = await SavedBooks.ReadAsync(client, Slug);

        var again = await SavedBooks.PutAsync(client, Slug);
        var second = await SavedBooks.ReadAsync(client, Slug);

        Assert.Equal(HttpStatusCode.NoContent, again.StatusCode);
        Assert.NotNull(first);
        Assert.Equal(first, second);
        Assert.Single(await SavedBooks.ListAsync(client));
    }

    [Fact]
    public async Task A_removed_book_is_no_longer_saved()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        await SavedBooks.PutAsync(client, Slug);
        var remove = await SavedBooks.DeleteAsync(client, Slug);

        Assert.Equal(HttpStatusCode.NoContent, remove.StatusCode);
        Assert.Equal(
            HttpStatusCode.NotFound,
            (await client.GetAsync(SavedBooks.PathFor(Slug))).StatusCode);
        Assert.Empty(await SavedBooks.ListAsync(client));
    }

    /// <summary>
    /// Research R2: removing is idempotent, and a slug nothing resolves is
    /// answered the same way, because an unlisted book's save is kept.
    /// </summary>
    [Theory]
    [InlineData(Slug)]
    [InlineData("no-such-book")]
    public async Task Removing_a_book_that_is_not_saved_succeeds(string slug)
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var remove = await SavedBooks.DeleteAsync(client, slug);

        Assert.Equal(HttpStatusCode.NoContent, remove.StatusCode);
    }

    [Fact]
    public async Task Nothing_is_saved_before_a_save()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var read = await client.GetAsync(SavedBooks.PathFor(Slug));

        Assert.Equal(HttpStatusCode.NotFound, read.StatusCode);
        Assert.Empty(await SavedBooks.ListAsync(client));
    }

    /// <summary>Spec clarification: a book whose audio is still coming can be saved.</summary>
    [Fact]
    public async Task A_book_without_a_recording_can_be_saved()
    {
        var book = await SavedBooks.OwnBookAsync(fixture, recorded: false);
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var save = await SavedBooks.PutAsync(client, book.Slug);
        var item = await SavedBooks.ReadAsync(client, book.Slug);

        Assert.Equal(HttpStatusCode.NoContent, save.StatusCode);
        Assert.NotNull(item);
        Assert.False(item.Book.HasRecording);
    }

    [Fact]
    public async Task An_unknown_book_cannot_be_saved()
    {
        var (client, email) = await Accounts.SignedInAsync(fixture);

        var save = await SavedBooks.PutAsync(client, "no-such-book");

        Assert.Equal(HttpStatusCode.NotFound, save.StatusCode);
        Assert.Equal(
            0,
            await SavedBooks.StoredForAccountAsync(fixture, await SavedBooks.AccountIdAsync(fixture, email)));
    }

    [Fact]
    public async Task A_draft_book_cannot_be_saved_or_read()
    {
        var book = await SavedBooks.OwnBookAsync(fixture);
        await SavedBooks.SetPublicationAsync(fixture, book.Id, PublicationState.Draft);
        var (client, email) = await Accounts.SignedInAsync(fixture);

        var save = await SavedBooks.PutAsync(client, book.Slug);
        var read = await client.GetAsync(SavedBooks.PathFor(book.Slug));

        Assert.Equal(HttpStatusCode.NotFound, save.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, read.StatusCode);
        Assert.Equal(
            0,
            await SavedBooks.StoredForAccountAsync(fixture, await SavedBooks.AccountIdAsync(fixture, email)));
    }

    /// <summary>FR-022 and SC-007: the account comes from the session, and nothing can name another.</summary>
    [Fact]
    public async Task One_account_never_sees_or_changes_another_accounts_saves()
    {
        var (mine, _) = await Accounts.SignedInAsync(fixture);
        var (theirs, _) = await Accounts.SignedInAsync(fixture);

        await SavedBooks.PutAsync(mine, Slug);

        Assert.Null(await SavedBooks.ReadAsync(theirs, Slug));
        Assert.Empty(await SavedBooks.ListAsync(theirs));

        // Their removal lands on their own account, where there is nothing.
        await SavedBooks.DeleteAsync(theirs, Slug);

        Assert.NotNull(await SavedBooks.ReadAsync(mine, Slug));
    }

    [Fact]
    public async Task A_write_without_the_antiforgery_header_is_refused()
    {
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var save = await SavedBooks.PutAsync(client, Slug, token: null);

        await AssertAntiforgeryRefusalAsync(save);
        Assert.Null(await SavedBooks.ReadAsync(client, Slug));

        await SavedBooks.PutAsync(client, Slug);
        var remove = await SavedBooks.DeleteAsync(client, Slug, token: null);

        await AssertAntiforgeryRefusalAsync(remove);
        Assert.NotNull(await SavedBooks.ReadAsync(client, Slug));
    }

    /// <summary>
    /// Research R5: a token is bound to the identity it was issued to, and the
    /// toggle is exactly the control a visitor meets anonymously, signs in
    /// from, and presses again. The client renews the token; the server must
    /// refuse the stale one, with the title the client recognises.
    /// </summary>
    [Fact]
    public async Task A_token_issued_to_another_identity_is_refused()
    {
        var email = await Accounts.ConfirmedAsync(fixture);
        var client = fixture.CreateSeparateBrowser();

        var anonymousToken = await AccountApiFixture.TokenAsync(client);

        var signIn = new HttpRequestMessage(HttpMethod.Post, "/api/account/session")
        {
            Content = JsonContent.Create(new { email, password = Accounts.Password }),
        };
        signIn.Headers.Add("X-XSRF-TOKEN", anonymousToken);
        (await client.SendAsync(signIn)).EnsureSuccessStatusCode();

        var save = await SavedBooks.PutAsync(client, Slug, anonymousToken);

        await AssertAntiforgeryRefusalAsync(save);
        Assert.Null(await SavedBooks.ReadAsync(client, Slug));

        await SavedBooks.PutAsync(client, Slug);
        var remove = await SavedBooks.DeleteAsync(client, Slug, anonymousToken);

        await AssertAntiforgeryRefusalAsync(remove);
        Assert.NotNull(await SavedBooks.ReadAsync(client, Slug));
    }

    /// <summary>
    /// Research R5: on a shared device a cached personal list is another
    /// person's library. Refusals included, since a 401 is personal too.
    /// </summary>
    [Fact]
    public async Task Saves_are_neither_cached_nor_indexed()
    {
        var anonymous = fixture.CreateSeparateBrowser();
        var (client, _) = await Accounts.SignedInAsync(fixture);

        var responses = new[]
        {
            await anonymous.GetAsync(SavedBooks.CollectionPath),
            await SavedBooks.PutAsync(client, Slug),
            await client.GetAsync(SavedBooks.PathFor(Slug)),
            await client.GetAsync(SavedBooks.CollectionPath),
            await SavedBooks.DeleteAsync(client, Slug),
            await client.GetAsync(SavedBooks.PathFor(Slug)),
        };

        foreach (var response in responses)
        {
            Assert.True(response.Headers.CacheControl?.NoStore, $"{response.RequestMessage?.RequestUri} {response.StatusCode}");
            Assert.Equal("noindex", Assert.Single(response.Headers.GetValues("X-Robots-Tag")));
        }
    }

    private async Task<HttpClient> SignInAsync(string email)
    {
        var client = fixture.CreateSeparateBrowser();

        (await AccountApiFixture.PostAsync(
            client,
            "/api/account/session",
            new { email, password = Accounts.Password })).EnsureSuccessStatusCode();

        return client;
    }

    private static async Task AssertAntiforgeryRefusalAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();

        Assert.Equal(
            VoxLib.Api.Account.AccountProblems.AntiforgeryFailed().Title,
            problem.GetProperty("title").GetString());
    }
}
