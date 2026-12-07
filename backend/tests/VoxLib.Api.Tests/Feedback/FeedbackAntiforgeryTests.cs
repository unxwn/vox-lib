using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Feedback;

/// <summary>
/// FR-029 and research R7: the page sends through the account client's
/// <c>send()</c>, which renews a token the API has refused. These prove the API
/// side of that: it refuses with the title the client recognises, for anonymous
/// senders too, and a fresh token then succeeds.
/// </summary>
[Collection(FeedbackCollection.Name)]
public class FeedbackAntiforgeryTests(FeedbackApiFixture fixture)
{
    private static readonly object Idea = new { kind = "idea", message = "Ідея" };

    [Fact]
    public async Task A_message_with_no_token_is_refused_with_the_antiforgery_problem()
    {
        var response = await fixture.CreateSeparateBrowser().PostAsJsonAsync("/api/feedback", Idea);

        await AssertAntiforgeryRefusalAsync(response);
    }

    [Fact]
    public async Task An_anonymous_sender_with_an_anonymous_token_succeeds()
    {
        var response = await AccountApiFixture.PostAsync(
            fixture.CreateSeparateBrowser(),
            "/api/feedback",
            Idea);

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
    }

    /// <summary>
    /// A token is bound to the identity it was issued to, so one fetched before
    /// signing in is refused afterwards, and a fresh one is accepted.
    /// </summary>
    [Fact]
    public async Task A_token_fetched_before_signing_in_is_refused_and_a_fresh_one_succeeds()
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

        var stale = new HttpRequestMessage(HttpMethod.Post, "/api/feedback")
        {
            Content = JsonContent.Create(Idea),
        };
        stale.Headers.Add("X-XSRF-TOKEN", anonymousToken);

        await AssertAntiforgeryRefusalAsync(await client.SendAsync(stale));

        var fresh = await AccountApiFixture.PostAsync(client, "/api/feedback", Idea);

        Assert.Equal(HttpStatusCode.Accepted, fresh.StatusCode);
    }

    private static async Task AssertAntiforgeryRefusalAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var problem = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
        Assert.Equal("Запит відхилено", problem.GetProperty("title").GetString());
    }
}
