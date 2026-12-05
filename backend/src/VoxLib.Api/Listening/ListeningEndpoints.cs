using VoxLib.Api.Account;
using VoxLib.Model.Account;
using VoxLib.Orchestrator.Listening;
using RecordingAccessResponse = VoxLib.Api.Listening.Contracts.Responses.RecordingAccess;

namespace VoxLib.Api.Listening;

/// <summary>
/// Listening's HTTP surface. The handlers parse, ask the orchestrator and shape
/// the answer; who may listen to what is decided there.
/// <para>
/// Signed-in only, and deliberately outside the account rate limit: a listener
/// asks for an address per chapter and every few minutes for hours, and that
/// limit exists to slow down guessing credentials, which nothing here accepts
/// (research R9).
/// </para>
/// </summary>
public static class ListeningEndpoints
{
    public static IEndpointRouteBuilder MapListeningEndpoints(this IEndpointRouteBuilder routes)
    {
        routes
            .MapGet(
                "/api/books/{slug}/chapters/{position:int}/recording",
                async (
                    string slug,
                    int position,
                    RecordingAccess access,
                    IAccountSession session,
                    CancellationToken cancellationToken) =>
                {
                    var outcome = await access.GrantAsync(
                        slug,
                        position,
                        session.Current,
                        cancellationToken);

                    return outcome switch
                    {
                        RecordingAccessOutcome.Granted granted => Results.Ok(
                            new RecordingAccessResponse(
                                granted.Grant.Url.ToString(),
                                (int)granted.Grant.ValidFor.TotalSeconds)),

                        RecordingAccessOutcome.NotSignedIn => Results.Unauthorized(),

                        RecordingAccessOutcome.Unavailable => Results.Problem(
                            title: "Audio unavailable",
                            detail: "Recordings cannot be reached on this server.",
                            statusCode: StatusCodes.Status503ServiceUnavailable),

                        // One answer for no such book, no such chapter and no
                        // recording, as for the book resource itself.
                        _ => Results.Problem(
                            title: "No such recording",
                            detail: $"There is nothing to listen to at chapter {position} of '{slug}'.",
                            statusCode: StatusCodes.Status404NotFound),
                    };
                })
            .RequireAuthorization(AccountDefaults.SignedInPolicy)
            .AddEndpointFilter<NoStoreFilter>()
            .WithName("GetRecordingAccess")
            .WithSummary("Issue a short-lived address for one chapter's recording")
            .Produces<RecordingAccessResponse>()
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status503ServiceUnavailable);

        return routes;
    }
}
