using Microsoft.Extensions.Logging;
using VoxLib.Model.Account;

namespace VoxLib.Dal.Seed;

/// <summary>
/// Makes the development sign-in exist: an account whose address is already
/// confirmed, so the site of a fresh worktree, with its own empty database, can
/// be signed in to without registering.
/// <para>
/// Development only. <c>Program.cs</c> calls this inside its Development branch,
/// and the address and password are in <c>appsettings.Development.json</c> and
/// nowhere else; <c>ProductionStartupTests</c> holds production to it.
/// </para>
/// </summary>
public sealed class DevAccountSeeder(IAccountStore accounts, ILogger<DevAccountSeeder> logger)
{
    /// <summary>
    /// Creates the account when it is missing and confirms it when it is not.
    /// An account that already exists keeps its password, so changing the
    /// setting changes only databases made afterwards. No address or password
    /// configured does nothing.
    /// </summary>
    public async Task SeedAsync(
        string? email,
        string? password,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
        {
            return;
        }

        if (!PasswordPolicy.IsLongEnough(password))
        {
            logger.LogWarning(
                "The development account was not created: its password is shorter than {Minimum} characters.",
                PasswordPolicy.MinimumLength);
            return;
        }

        // Null from creating means another start created it first.
        var account = await accounts.FindAsync(email, cancellationToken)
            ?? await accounts.CreateAsync(email, password, cancellationToken)
            ?? await accounts.FindAsync(email, cancellationToken);

        if (account is { EmailConfirmed: false })
        {
            await accounts.ConfirmEmailAsync(account.Id, cancellationToken);
        }
    }
}
