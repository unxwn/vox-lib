using VoxLib.Api.Account;
using VoxLib.Api.Book;
using VoxLib.Api.Listening.Contracts.Requests;
using VoxLib.Model.Account;
using VoxLib.Model.Storage;
using VoxLib.Orchestrator.Listening;
using ListeningPositionEntryResponse = VoxLib.Api.Listening.Contracts.Responses.ListeningPositionEntry;
using ListeningPositionListResponse = VoxLib.Api.Listening.Contracts.Responses.ListeningPositionList;
using ListeningPositionResponse = VoxLib.Api.Listening.Contracts.Responses.ListeningPosition;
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

        routes
            .MapGet(
                "/api/account/listening-positions",
                async (
                    ListeningProgress progress,
                    IAccountSession session,
                    ICoverStorage covers,
                    CancellationToken cancellationToken,
                    bool? finished = null,
                    bool? hidden = null,
                    int? limit = null) =>
                {
                    // A value that does not parse never gets here: the framework
                    // answers 400 for it. What is left is the range.
                    if (limit is not (null or (>= 1 and <= MaxListLimit)))
                    {
                        return Results.ValidationProblem(
                            new Dictionary<string, string[]>
                            {
                                ["limit"] = [$"A limit from 1 to {MaxListLimit} is required."],
                            },
                            title: "Invalid listening position query",
                            detail: "The limit does not fit this collection.");
                    }

                    var started = await progress.ListAsync(
                        session.Current,
                        finished,
                        hidden,
                        limit,
                        cancellationToken);

                    return Results.Ok(
                        new ListeningPositionListResponse(
                            [
                                .. started.Select(entry => new ListeningPositionEntryResponse(
                                    BookEndpoints.ToDetail(entry.Book, covers),
                                    ToResponse(entry.Position))),
                            ]));
                })
            .RequireAuthorization(AccountDefaults.SignedInPolicy)
            .AddEndpointFilter<NoStoreFilter>()
            .WithName("ListListeningPositions")
            .WithSummary("List the caller's listening positions, with their books")
            .Produces<ListeningPositionListResponse>()
            .ProducesValidationProblem()
            .Produces(StatusCodes.Status401Unauthorized);

        // The caller's own position, and only ever the caller's: the account is
        // taken from the session, and nothing in the address or the body can
        // name another (FR-027).
        var position = routes.MapGroup("/api/account/listening-positions/{bookSlug}");

        position
            .MapGet(
                "",
                async (
                    string bookSlug,
                    ListeningProgress progress,
                    IAccountSession session,
                    CancellationToken cancellationToken) =>
                {
                    var saved = await progress.ReadAsync(
                        session.Current,
                        bookSlug,
                        cancellationToken);

                    // One answer for no position and no listed book: the client
                    // treats both as nothing to continue.
                    return saved is null
                        ? Results.Problem(
                            title: "No listening position",
                            detail: $"Nothing has been saved for '{bookSlug}'.",
                            statusCode: StatusCodes.Status404NotFound)
                        : Results.Ok(ToResponse(saved));
                })
            .RequireAuthorization(AccountDefaults.SignedInPolicy)
            .AddEndpointFilter<NoStoreFilter>()
            .WithName("GetListeningPosition")
            .WithSummary("Read the caller's listening position in one book")
            .Produces<ListeningPositionResponse>()
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);

        position
            .MapPut(
                "",
                async (
                    string bookSlug,
                    ListeningPositionRequest request,
                    ListeningProgress progress,
                    IAccountSession session,
                    CancellationToken cancellationToken) =>
                {
                    var errors = Validate(request, out var deviceId);

                    if (errors.Count > 0)
                    {
                        return InvalidPosition(errors);
                    }

                    var outcome = await progress.RecordAsync(
                        session.Current,
                        bookSlug,
                        request.ChapterPosition!.Value,
                        TimeSpan.FromSeconds(request.OffsetSeconds!.Value),
                        request.Finished!.Value,
                        request.UpdatedAt!.Value,
                        deviceId,
                        cancellationToken);

                    return outcome switch
                    {
                        // Applied or superseded alike: the caller cannot act on
                        // the difference, and a report sent from pagehide never
                        // reads the answer.
                        PositionReportOutcome.Accepted => Results.NoContent(),

                        PositionReportOutcome.NotSignedIn => Results.Unauthorized(),

                        PositionReportOutcome.NoSuchChapter => InvalidPosition(
                            new Dictionary<string, string[]>
                            {
                                [ChapterPositionField] =
                                [
                                    $"'{bookSlug}' has no chapter at position {request.ChapterPosition}.",
                                ],
                            }),

                        PositionReportOutcome.FinishedBeforeLastChapter => InvalidPosition(
                            new Dictionary<string, string[]>
                            {
                                [FinishedField] =
                                [
                                    $"Only the last chapter of '{bookSlug}' can finish it.",
                                ],
                            }),

                        _ => Results.Problem(
                            title: "No such book",
                            detail: $"The catalogue has no book '{bookSlug}' to listen to.",
                            statusCode: StatusCodes.Status404NotFound),
                    };
                })
            .RequireAuthorization(AccountDefaults.SignedInPolicy)
            .AddEndpointFilter<NoStoreFilter>()
            .AddEndpointFilter<AntiforgeryGuard>()
            .WithName("PutListeningPosition")
            .WithSummary("Report the caller's listening position in one book")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesValidationProblem()
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);

        // Off «Продовжити слухати» and back (023). The position is never
        // touched: the book page still resumes from it.
        position
            .MapPut("/hidden", (string bookSlug, ListeningProgress progress, IAccountSession session, CancellationToken cancellationToken) =>
                SetHidden(progress.HideAsync(session.Current, bookSlug, cancellationToken), bookSlug))
            .RequireAuthorization(AccountDefaults.SignedInPolicy)
            .AddEndpointFilter<NoStoreFilter>()
            .AddEndpointFilter<AntiforgeryGuard>()
            .WithName("HideListeningPosition")
            .WithSummary("Take one book off the caller's «Продовжити слухати»")
            .Produces(StatusCodes.Status204NoContent)
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);

        position
            .MapDelete("/hidden", (string bookSlug, ListeningProgress progress, IAccountSession session, CancellationToken cancellationToken) =>
                SetHidden(progress.ShowAsync(session.Current, bookSlug, cancellationToken), bookSlug))
            .RequireAuthorization(AccountDefaults.SignedInPolicy)
            .AddEndpointFilter<NoStoreFilter>()
            .AddEndpointFilter<AntiforgeryGuard>()
            .WithName("ShowListeningPosition")
            .WithSummary("Put one book back on the caller's «Продовжити слухати»")
            .Produces(StatusCodes.Status204NoContent)
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);

        return routes;
    }

    private static async Task<IResult> SetHidden(Task<HideOutcome> pending, string bookSlug) =>
        await pending switch
        {
            HideOutcome.Done => Results.NoContent(),
            HideOutcome.NotSignedIn => Results.Unauthorized(),

            // Two titles, so the client can tell "not a book to listen to" from
            // "never listened to it" (023 contracts/api.md).
            HideOutcome.NoPosition => Results.Problem(
                title: "no-position",
                detail: $"Nothing has been saved for '{bookSlug}'.",
                statusCode: StatusCodes.Status404NotFound),

            _ => Results.Problem(
                title: "no-book",
                detail: $"The catalogue has no book '{bookSlug}' to listen to.",
                statusCode: StatusCodes.Status404NotFound),
        };

    private static ListeningPositionResponse ToResponse(PositionInBook position) =>
        new(
            position.ChapterPosition,
            (int)position.Offset.TotalSeconds,
            position.IsFinished,
            position.UpdatedAt,
            position.DeviceId,
            position.IsHidden);

    private const int MaxListLimit = 100;

    private const string ChapterPositionField = "chapterPosition";

    private const string FinishedField = "finished";

    /// <summary>
    /// The shape every field has to have before the book is looked at. Whether
    /// the chapter exists is the book's question, answered in the orchestrator.
    /// </summary>
    private static Dictionary<string, string[]> Validate(
        ListeningPositionRequest request,
        out Guid? deviceId)
    {
        var errors = new Dictionary<string, string[]>();

        deviceId = null;

        if (request.DeviceId is not null)
        {
            if (Guid.TryParse(request.DeviceId, out var parsed))
            {
                deviceId = parsed;
            }
            else
            {
                errors["deviceId"] = ["A device id that is a uuid is required when one is given."];
            }
        }

        if (request.ChapterPosition is not >= 1)
        {
            errors[ChapterPositionField] = ["A chapter position of 1 or more is required."];
        }

        if (request.OffsetSeconds is not >= 0)
        {
            errors["offsetSeconds"] = ["An offset of 0 seconds or more is required."];
        }

        if (request.Finished is null)
        {
            errors[FinishedField] = ["Whether the book is finished is required."];
        }

        if (request.UpdatedAt is null)
        {
            errors["updatedAt"] = ["The time the position was reached is required."];
        }

        return errors;
    }

    private static IResult InvalidPosition(Dictionary<string, string[]> errors) =>
        Results.ValidationProblem(
            errors,
            title: "Invalid listening position",
            detail: "The reported position does not fit this book.");
}
