using System.Net;
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Feedback;

/// <summary>
/// FR-027 and SC-005: ten messages an hour from one address, counted apart from
/// the account limit, with the real wait told. The fixture is built per test
/// because a fixed window is spent for good (see
/// <see cref="TightFeedbackLimitFixture"/>); the limits are 3 and 5 here.
/// </summary>
public sealed partial class FeedbackRateLimitTests : IAsyncLifetime
{
    private readonly TightFeedbackLimitFixture _fixture = new();

    public Task InitializeAsync() => _fixture.InitializeAsync();

    public Task DisposeAsync() => _fixture.DisposeAsync();

    private Task<HttpResponseMessage> SendAsync(HttpClient client, object? payload = null) =>
        AccountApiFixture.PostAsync(
            client,
            "/api/feedback",
            payload ?? new { kind = "idea", message = "Ідея" });

    private async Task SpendFeedbackBudgetAsync(HttpClient client)
    {
        for (var message = 0; message < TightFeedbackLimitFixture.MessagesPerWindow; message++)
        {
            Assert.Equal(HttpStatusCode.Accepted, (await SendAsync(client)).StatusCode);
        }
    }

    [Fact]
    public async Task The_message_after_the_limit_is_refused_and_the_real_wait_is_told()
    {
        var client = _fixture.CreateSeparateBrowser();
        await SpendFeedbackBudgetAsync(client);

        var refused = await SendAsync(client);

        Assert.Equal(HttpStatusCode.TooManyRequests, refused.StatusCode);
        Assert.Equal("application/problem+json", refused.Content.Headers.ContentType?.MediaType);

        var seconds = int.Parse(Assert.Single(refused.Headers.GetValues("Retry-After")));
        Assert.InRange(seconds, 1, 3600);

        var problem = await refused.Content.ReadFromJsonAsync<Problem>();
        Assert.Equal("Забагато повідомлень", problem!.Title);
        Assert.Matches(Minutes(), problem.Detail);
        Assert.True(refused.Headers.CacheControl?.NoStore);
        Assert.Equal("noindex", Assert.Single(refused.Headers.GetValues("X-Robots-Tag")));

        // The wait is told in whole minutes, rounded up, and so matches the header.
        var minutes = int.Parse(Minutes().Match(problem.Detail).Groups["minutes"].Value);
        Assert.Equal((int)Math.Ceiling(seconds / 60.0), minutes);
    }

    [Fact]
    public async Task Junk_counts_toward_the_limit()
    {
        var client = _fixture.CreateSeparateBrowser();

        for (var junk = 0; junk < TightFeedbackLimitFixture.MessagesPerWindow; junk++)
        {
            var response = await SendAsync(client, new { kind = "idea", message = "x", extra = "bot" });
            Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, (await SendAsync(client)).StatusCode);
    }

    [Fact]
    public async Task Once_the_feedback_limit_is_reached_signing_in_still_answers_as_it_would()
    {
        var client = _fixture.CreateSeparateBrowser();
        await SpendFeedbackBudgetAsync(client);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await SendAsync(client)).StatusCode);

        var signIn = await AccountApiFixture.PostAsync(
            client,
            "/api/account/session",
            new { email = Addresses.Fresh(), password = Accounts.Password });

        // The account answer for an address with no account, not a refusal.
        Assert.Equal(HttpStatusCode.Unauthorized, signIn.StatusCode);
    }

    [Fact]
    public async Task Once_the_account_limit_is_reached_a_message_is_still_accepted()
    {
        var client = _fixture.CreateSeparateBrowser();
        HttpResponseMessage? refused = null;

        for (var attempt = 0; attempt < TightFeedbackLimitFixture.AccountRequestsPerWindow * 2; attempt++)
        {
            var response = await AccountApiFixture.PostAsync(
                client,
                "/api/account/session",
                new { email = Addresses.Fresh(), password = Accounts.Password });

            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                refused = response;
                break;
            }
        }

        Assert.NotNull(refused);

        // The account wording, unchanged by the feedback branch of the handler.
        Assert.Equal("Забагато спроб", (await refused.Content.ReadFromJsonAsync<Problem>())!.Title);

        Assert.Equal(HttpStatusCode.Accepted, (await SendAsync(client)).StatusCode);
    }

    private sealed record Problem(string Title, string Detail);

    [GeneratedRegex(@"через (?<minutes>\d+) хв\.$")]
    private static partial Regex Minutes();
}
