using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Api.Tests.Listening;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.Library;

/// <summary>
/// Saving, removing and reading saved books as a browser does, and the few
/// reads and changes that go to the database itself.
/// </summary>
internal static class SavedBooks
{
    public const string CollectionPath = "/api/account/saved-books";

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static string PathFor(string slug) => $"{CollectionPath}/{slug}";

    /// <summary>A save as the client sends it: no body, with the antiforgery header.</summary>
    public static async Task<HttpResponseMessage> PutAsync(HttpClient client, string slug) =>
        await PutAsync(client, slug, await AccountApiFixture.TokenAsync(client));

    /// <summary>
    /// A save carrying exactly this token, or no header at all when it is null,
    /// for the cases about the guard rather than about saving.
    /// </summary>
    public static Task<HttpResponseMessage> PutAsync(HttpClient client, string slug, string? token) =>
        SendAsync(client, HttpMethod.Put, slug, token);

    public static async Task<HttpResponseMessage> DeleteAsync(HttpClient client, string slug) =>
        await DeleteAsync(client, slug, await AccountApiFixture.TokenAsync(client));

    public static Task<HttpResponseMessage> DeleteAsync(HttpClient client, string slug, string? token) =>
        SendAsync(client, HttpMethod.Delete, slug, token);

    /// <summary>The save of one book, or null when the server answers 404.</summary>
    public static async Task<Saved?> ReadAsync(HttpClient client, string slug)
    {
        var response = await client.GetAsync(PathFor(slug));

        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }

        response.EnsureSuccessStatusCode();

        return await response.Content.ReadFromJsonAsync<Saved>(Json);
    }

    /// <summary>The collection's items, in the order the server gave them.</summary>
    public static async Task<Saved[]> ListAsync(HttpClient client)
    {
        var response = await client.GetAsync(CollectionPath);

        response.EnsureSuccessStatusCode();

        var body = await response.Content.ReadFromJsonAsync<Collection>(Json);

        return body?.Items ?? throw new InvalidOperationException("The collection had no body.");
    }

    /// <summary>
    /// How many saves an account has, read from the table itself, so a hidden
    /// save can be told apart from a removed one.
    /// </summary>
    public static Task<int> StoredForAccountAsync(AccountApiFixture fixture, Guid accountId) =>
        fixture.ReadAsync(database => database.SavedBooks
            .CountAsync(saved => saved.AccountId == accountId));

    public static Task<Guid> AccountIdAsync(AccountApiFixture fixture, string email) =>
        fixture.ReadAsync(database => database.Users
            .Where(account => account.NormalizedEmail == email.ToUpperInvariant())
            .Select(account => account.Id)
            .SingleAsync());

    public static Task<int> SetPublicationAsync(
        AccountApiFixture fixture,
        Guid bookId,
        PublicationState state) =>
        fixture.ReadAsync(database => database.Books
            .Where(book => book.Id == bookId)
            .ExecuteUpdateAsync(set => set.SetProperty(book => book.PublicationState, state)));

    /// <summary>
    /// A published book only this test knows, so unpublishing or deleting it
    /// disturbs no other test. The same builder the position tests use.
    /// </summary>
    public static Task<Positions.OwnBook> OwnBookAsync(AccountApiFixture fixture, bool recorded = true) =>
        Positions.CreateBookAsync(fixture, recorded);

    private static async Task<HttpResponseMessage> SendAsync(
        HttpClient client,
        HttpMethod method,
        string slug,
        string? token)
    {
        var request = new HttpRequestMessage(method, PathFor(slug));

        if (token is not null)
        {
            request.Headers.Add("X-XSRF-TOKEN", token);
        }

        return await client.SendAsync(request);
    }

    internal sealed record Book(string Slug, string Title, bool HasRecording);

    internal sealed record Saved(Book Book, DateTimeOffset SavedAt);

    private sealed record Collection(Saved[] Items);
}
