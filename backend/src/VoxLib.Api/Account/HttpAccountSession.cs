using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using VoxLib.Model.Account;

namespace VoxLib.Api.Account;

/// <summary>
/// This browser's session, written as a cookie on the request being handled.
/// <para>
/// It lives in VoxLib.Api rather than beside the rest of the account
/// infrastructure because issuing a cookie needs the request it belongs to, and
/// the type that does it is part of the web framework. Putting it anywhere else
/// would mean giving a class library a framework reference in order to carry a
/// transport concern. The interface stays in VoxLib.Model, so the rules name the
/// intent and never the mechanism.
/// </para>
/// </summary>
public sealed class HttpAccountSession(
    IAccountPrincipals principals,
    IAuthenticationSchemeProvider schemes,
    IHttpContextAccessor context) : IAccountSession
{
    public async Task StartAsync(Guid accountId, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var http = Http;
        var principal = await principals.CreateAsync(accountId, cancellationToken);

        // Persistent, so closing the browser does not sign the person out. For
        // someone navigating by screen reader, retyping an address and a
        // password is an expensive interruption, and a session that does not
        // survive a restart turns every visit into one. FR-012.
        await http.SignInAsync(
            IdentityConstants.ApplicationScheme,
            principal,
            new AuthenticationProperties { IsPersistent = true });

        // So the rest of this request already sees the new account, as the
        // identity component's own sign-in does.
        http.User = principal;
    }

    public async Task EndAsync(CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var http = Http;

        await http.SignOutAsync(IdentityConstants.ApplicationScheme);

        // The two schemes the identity component also clears on sign-out, when
        // they are registered, so no half-finished external or two-factor
        // sign-in outlives the session.
        foreach (var scheme in new[] { IdentityConstants.ExternalScheme, IdentityConstants.TwoFactorUserIdScheme })
        {
            if (await schemes.GetSchemeAsync(scheme) is not null)
            {
                await http.SignOutAsync(scheme);
            }
        }
    }

    private HttpContext Http => context.HttpContext
        ?? throw new InvalidOperationException("There is no request to write a session on.");

    public Listener Current
    {
        get
        {
            var user = context.HttpContext?.User;

            if (user?.Identity?.IsAuthenticated != true)
            {
                return Listener.Anonymous;
            }

            var id = user.FindFirstValue(ClaimTypes.NameIdentifier);

            if (!Guid.TryParse(id, out var accountId))
            {
                return Listener.Anonymous;
            }

            // The user name is the address, so either claim carries it. Reading
            // both means a principal built before the email claim was added
            // still answers correctly.
            var email = user.FindFirstValue(ClaimTypes.Email)
                ?? user.FindFirstValue(ClaimTypes.Name)
                ?? string.Empty;

            return Listener.SignedIn(
                accountId,
                email,
                user.HasClaim(claim => claim.Type == ListenerClaims.Beneficiary));
        }
    }
}
