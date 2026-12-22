using System.Security.Claims;

namespace VoxLib.Model.Account;

/// <summary>
/// Builds the principal a signed-in account is known by: its identity, its
/// security stamp and its claims such as beneficiary status. Declared here so the
/// host can start a session without naming the identity user type, which belongs
/// to VoxLib.Dal. <see cref="ClaimsPrincipal"/> is part of the base library, so
/// this project still references nothing.
/// </summary>
public interface IAccountPrincipals
{
    /// <summary>
    /// The principal for the account, built the same way on every request that
    /// revalidates the session. Throws <see cref="InvalidOperationException"/>
    /// when no account has this id, because a caller holding an id it did not
    /// just verify has a bug rather than a case to handle.
    /// </summary>
    Task<ClaimsPrincipal> CreateAsync(Guid accountId, CancellationToken cancellationToken);
}
