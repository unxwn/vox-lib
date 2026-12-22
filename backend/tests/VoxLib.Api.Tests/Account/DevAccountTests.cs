using System.Net;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Seed;
using VoxLib.Model.Account;

namespace VoxLib.Api.Tests.Account;

/// <summary>
/// The development sign-in: a fresh database already has a confirmed account
/// to sign in to, made by the start itself. Production is held to never making
/// it in <c>ProductionStartupTests</c>.
/// </summary>
[Collection(AccountCollection.Name)]
public class DevAccountTests(AccountApiFixture fixture)
{
    private string Email => Setting("DevAccount:Email");

    private string Password => Setting("DevAccount:Password");

    private string Setting(string key) =>
        fixture.Services.GetRequiredService<IConfiguration>()[key]
            ?? throw new InvalidOperationException($"{key} is not set for Development.");

    [Fact]
    public async Task A_fresh_database_can_be_signed_in_to_with_the_development_account()
    {
        var client = fixture.CreateSeparateBrowser();

        var response = await AccountApiFixture.PostAsync(
            client,
            "/api/account/session",
            new { email = Email, password = Password });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var session = await Accounts.ReadSessionAsync(client);

        Assert.True(session.SignedIn);
        Assert.Equal(Email, session.Email);
    }

    [Fact]
    public async Task Seeding_again_keeps_the_one_confirmed_account()
    {
        await using var scope = fixture.Services.CreateAsyncScope();
        var accounts = scope.ServiceProvider.GetRequiredService<IAccountStore>();
        var before = await accounts.FindAsync(Email, CancellationToken.None);

        await scope.ServiceProvider.GetRequiredService<DevAccountSeeder>().SeedAsync(Email, Password);

        var after = await accounts.FindAsync(Email, CancellationToken.None);

        Assert.NotNull(before);
        Assert.Equal(before.Id, after?.Id);
        Assert.True(after?.EmailConfirmed);
    }
}
