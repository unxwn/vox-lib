using System.Net;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Account;

/// <summary>
/// What the session endpoint says about who is signed in.
/// <para>
/// It answers 200 for an anonymous browser rather than 401, deliberately. This
/// is how every page decides whether to show a sign-in link or a sign-out one,
/// and how the interface detects a browser that is discarding the session, so a
/// challenge for the ordinary case would be noise.
/// </para>
/// </summary>
[Collection(AccountCollection.Name)]
public class SessionTests(AccountApiFixture fixture)
{
    [Fact]
    public async Task A_signed_in_session_carries_the_address_and_the_beneficiary_status()
    {
        var (client, email) = await Accounts.SignedInAsync(fixture);

        var session = await Accounts.ReadSessionAsync(client);

        Assert.True(session.SignedIn);
        Assert.Equal(email, session.Email);

        // FR-025: the field the audio feature will gate on exists and defaults
        // to false, because there is no organisation to verify against yet.
        Assert.False(session.IsVerifiedBeneficiary);
    }

    [Fact]
    public async Task An_anonymous_session_carries_no_address()
    {
        var client = fixture.CreateSeparateBrowser();

        var session = await Accounts.ReadSessionAsync(client);

        Assert.False(session.SignedIn);
        Assert.Null(session.Email);
    }

    /// <summary>
    /// FR-014: a session can be ended from the server and stops working on its
    /// next use, not at some later interval. This is what SC-006 measures, and
    /// it only holds because the stamp is revalidated on every request.
    /// </summary>
    [Fact]
    public async Task A_session_ended_from_the_server_stops_working_on_its_very_next_use()
    {
        var (client, email) = await Accounts.SignedInAsync(fixture);

        Assert.True((await Accounts.ReadSessionAsync(client)).SignedIn);

        await fixture.EndAllSessionsAsync(email);

        // The very next request, with no wait of any kind.
        Assert.False((await Accounts.ReadSessionAsync(client)).SignedIn);
    }

    /// <summary>
    /// Signing in on one device must not disturb another. This is what makes the
    /// eviction in FR-022 meaningful: it is a deliberate act, not a side effect
    /// of ordinary use.
    /// </summary>
    [Fact]
    public async Task Two_devices_can_be_signed_in_to_one_account_at_once()
    {
        var email = await Accounts.ConfirmedAsync(fixture);

        var phone = fixture.CreateSeparateBrowser();
        var laptop = fixture.CreateSeparateBrowser();

        foreach (var device in new[] { phone, laptop })
        {
            var response = await AccountApiFixture.PostAsync(
                device,
                "/api/account/session",
                new { email, password = Accounts.Password });

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }

        Assert.True((await Accounts.ReadSessionAsync(phone)).SignedIn);
        Assert.True((await Accounts.ReadSessionAsync(laptop)).SignedIn);
    }

    /// <summary>
    /// Session fixation. With sessions kept on the server, the cookie handler
    /// renews the session a request arrived with in place, so a sign-in over it
    /// would hand a cookie planted beforehand (or left by the last person) to
    /// whoever signed in. The API refuses instead, and leaves that session as it
    /// was.
    /// </summary>
    [Fact]
    public async Task Signing_in_over_a_session_is_refused_and_changes_nothing()
    {
        var first = await Accounts.ConfirmedAsync(fixture);
        var second = await Accounts.ConfirmedAsync(fixture);
        var (client, _) = fixture.CreateBrowserWithJar();

        (await AccountApiFixture.PostAsync(
            client,
            "/api/account/session",
            new { email = first, password = Accounts.Password })).EnsureSuccessStatusCode();

        var response = await AccountApiFixture.PostAsync(
            client,
            "/api/account/session",
            new { email = second, password = Accounts.Password });

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains(
            "https://vox-lib/problems/already-signed-in",
            await response.Content.ReadAsStringAsync(),
            StringComparison.Ordinal);
        Assert.Equal(first, (await Accounts.ReadSessionAsync(client)).Email);
    }

    /// <summary>
    /// What the site does on that refusal, signing out and then in, ends the
    /// session that was there and starts one under a new key: the cookie held
    /// before identifies nobody afterwards.
    /// </summary>
    [Fact]
    public async Task Signing_out_then_in_starts_a_new_session_and_the_old_cookie_is_dead()
    {
        var first = await Accounts.ConfirmedAsync(fixture);
        var second = await Accounts.ConfirmedAsync(fixture);
        var (client, jar) = fixture.CreateBrowserWithJar();

        (await AccountApiFixture.PostAsync(
            client,
            "/api/account/session",
            new { email = first, password = Accounts.Password })).EnsureSuccessStatusCode();

        // What was in the browser before the second sign-in.
        var planted = jar
            .GetCookies(new Uri("http://localhost"))
            .Cast<Cookie>()
            .Single(cookie => cookie.Name == "vox_lib_session");

        await AccountApiFixture.DeleteAsync(client, "/api/account/session");

        (await AccountApiFixture.PostAsync(
            client,
            "/api/account/session",
            new { email = second, password = Accounts.Password })).EnsureSuccessStatusCode();

        Assert.Equal(second, (await Accounts.ReadSessionAsync(client)).Email);

        var replay = fixture.CreateSeparateBrowser();
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/account/session");
        request.Headers.Add("Cookie", $"{planted.Name}={planted.Value}");
        var body = await (await replay.SendAsync(request)).Content.ReadAsStringAsync();

        Assert.Contains("\"signedIn\":false", body, StringComparison.Ordinal);
    }
}
