using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using VoxLib.Model.Account;

namespace VoxLib.Dal.Account;

/// <summary>
/// The principal for an account, built by the registered claims factory
/// (<see cref="ListenerClaimsFactory"/>), so a session started here and a session
/// revalidated on a later request carry exactly the same claims.
/// </summary>
public sealed class AccountPrincipals(
    UserManager<AccountDao> users,
    IUserClaimsPrincipalFactory<AccountDao> factory) : IAccountPrincipals
{
    public async Task<ClaimsPrincipal> CreateAsync(Guid accountId, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var account = await users.FindByIdAsync(accountId.ToString())
            ?? throw new InvalidOperationException($"No account with id {accountId}.");

        return await factory.CreateAsync(account);
    }
}
