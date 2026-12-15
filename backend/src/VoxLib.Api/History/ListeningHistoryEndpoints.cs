using VoxLib.Api.Account;
using VoxLib.Api.Book;
using VoxLib.Api.History.Contracts.Requests;
using VoxLib.Api.Listening;
using VoxLib.Model.Account;
using VoxLib.Model.History;
using VoxLib.Model.Storage;
using VoxLib.Orchestrator.History;
using ListeningEventResponse = VoxLib.Api.History.Contracts.Responses.ListeningEvent;
using ListeningHistoryAcrossBooksItem = VoxLib.Api.History.Contracts.Responses.ListeningHistoryAcrossBooksItem;
using ListeningHistoryAcrossBooksResponse = VoxLib.Api.History.Contracts.Responses.ListeningHistoryAcrossBooks;
using ListeningHistoryResponse = VoxLib.Api.History.Contracts.Responses.ListeningHistory;
using PlaceResponse = VoxLib.Api.History.Contracts.Responses.Place;
using RecordEventsResult = VoxLib.Api.History.Contracts.Responses.RecordEventsResult;

namespace VoxLib.Api.History;

/// <summary>
/// Listening history's HTTP surface (012 contracts/listening-history.md). The
/// handlers parse, ask the orchestrator and shape the answer; what an event may
/// hold is decided in the model.
/// <para>
/// Signed-in only, only ever the caller's own (the account comes from the
/// session, and nothing in the address or the body can name another), never
/// cached or indexed, and outside the account rate limit for the reason notes
/// and listening positions are: it exists to slow down guessing credentials,
/// which nothing here accepts, and the browser suite shares one address.
/// </para>
/// </summary>
public static class ListeningHistoryEndpoints
{
    public static IEndpointRouteBuilder MapListeningHistoryEndpoints(this IEndpointRouteBuilder routes)
    {
        // The caller's history across books (021 R8): the same rules as the
        // per-book group, without a book in the address.
        routes
            .MapGroup("/api/account/listening-history")
            .RequireAuthorization(AccountDefaults.SignedInPolicy)
            .AddEndpointFilter<NoStoreFilter>()
            .MapGet(
                "",
                async (
                    string? cursor,
                    ListeningHistory listening,
                    IAccountSession session,
                    ICoverStorage covers,
                    CancellationToken cancellationToken) =>
                {
                    HistoryCursor? after = null;

                    if (cursor is not null && !HistoryCursorText.TryParse(cursor, out after))
                    {
                        return Results.Problem(
                            type: "invalid-cursor",
                            title: "Invalid cursor",
                            detail: "The cursor is not one this API issued.",
                            statusCode: StatusCodes.Status400BadRequest);
                    }

                    var outcome = await listening.ListAcrossBooksAsync(session.Current, after, cancellationToken);

                    if (outcome is not ListHistoryAcrossBooksOutcome.Listed listed)
                    {
                        return Results.Unauthorized();
                    }

                    var slugs = listed.Books.ToDictionary(book => book.Id, book => book.Slug);

                    return Results.Ok(
                        new ListeningHistoryAcrossBooksResponse(
                            [
                                .. listed.Events.Select(item => new ListeningHistoryAcrossBooksItem(
                                    slugs[item.BookId],
                                    ToResponse(item))),
                            ],
                            [.. listed.Books.Select(book => BookEndpoints.ToDetail(book, covers))],
                            listed.Next is { } next ? HistoryCursorText.Encode(next) : null));
                })
            .WithName("ListListeningHistoryAcrossBooks")
            .WithSummary("List the caller's listening history across books, newest first, a page at a time")
            .Produces<ListeningHistoryAcrossBooksResponse>()
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status400BadRequest);

        var history = routes
            .MapGroup("/api/account/listening-history/{bookSlug}")
            .RequireAuthorization(AccountDefaults.SignedInPolicy)
            .AddEndpointFilter<NoStoreFilter>();

        history
            .MapGet(
                "",
                async (
                    string bookSlug,
                    ListeningHistory listening,
                    IAccountSession session,
                    CancellationToken cancellationToken) =>
                {
                    var outcome = await listening.ListAsync(session.Current, bookSlug, cancellationToken);

                    return outcome switch
                    {
                        ListHistoryOutcome.Listed listed => Results.Ok(
                            new ListeningHistoryResponse([.. listed.Events.Select(ToResponse)])),
                        ListHistoryOutcome.NotSignedIn => Results.Unauthorized(),
                        _ => NoSuchBook(bookSlug),
                    };
                })
            .WithName("ListListeningHistory")
            .WithSummary("List the caller's listening history on one book, newest first")
            .Produces<ListeningHistoryResponse>()
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);

        history
            .MapPost(
                "/events",
                async (
                    string bookSlug,
                    RecordEventsRequest request,
                    ListeningHistory listening,
                    IAccountSession session,
                    CancellationToken cancellationToken) =>
                {
                    var errors = Validate(request, out var deviceId);

                    if (errors.Count > 0)
                    {
                        return Results.ValidationProblem(
                            errors,
                            title: "Invalid delivery",
                            detail: "The delivery does not fit what can be recorded.");
                    }

                    var incoming = request.Events!
                        .Select(ToIncoming)
                        .OfType<IncomingEvent>()
                        .ToList();

                    var outcome = await listening.RecordAsync(
                        session.Current,
                        bookSlug,
                        deviceId,
                        incoming,
                        cancellationToken);

                    return outcome switch
                    {
                        RecordEventsOutcome.Recorded recorded => Results.Ok(new RecordEventsResult(recorded.RejectedIds)),
                        RecordEventsOutcome.NotSignedIn => Results.Unauthorized(),
                        _ => NoSuchBook(bookSlug),
                    };
                })
            .AddEndpointFilter<AntiforgeryGuard>()
            .WithName("RecordListeningEvents")
            .WithSummary("Deliver events of the caller's listening to one book; safe to repeat")
            .Produces<RecordEventsResult>()
            .ProducesValidationProblem()
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);

        history
            .MapDelete(
                "",
                async (
                    string bookSlug,
                    ListeningHistory listening,
                    IAccountSession session,
                    CancellationToken cancellationToken) =>
                {
                    var outcome = await listening.ClearAsync(session.Current, bookSlug, cancellationToken);

                    return outcome switch
                    {
                        ClearHistoryOutcome.Cleared => Results.NoContent(),
                        ClearHistoryOutcome.NotSignedIn => Results.Unauthorized(),
                        _ => NoSuchBook(bookSlug),
                    };
                })
            .AddEndpointFilter<AntiforgeryGuard>()
            .WithName("ClearListeningHistory")
            .WithSummary("Clear the caller's listening history on one book, on every device")
            .Produces(StatusCodes.Status204NoContent)
            .Produces(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound);

        return routes;
    }

    private static Dictionary<string, string[]> Validate(RecordEventsRequest request, out Guid deviceId)
    {
        var errors = new Dictionary<string, string[]>();

        deviceId = Guid.Empty;

        if (!Guid.TryParse(request.DeviceId, out deviceId))
        {
            errors["deviceId"] = ["A device id that is a uuid is required."];
        }

        if (request.Events is not { Count: >= 1 and <= HistoryLimits.MaxPerBatch })
        {
            errors["events"] = [$"Between 1 and {HistoryLimits.MaxPerBatch} events are required."];
        }

        return errors;
    }

    /// <summary>
    /// The event in domain terms, or null when it cannot even be named: an event
    /// without a parseable id has nothing to report it rejected by.
    /// </summary>
    private static IncomingEvent? ToIncoming(ListeningEventRequest? sent)
    {
        if (!Guid.TryParse(sent?.Id, out var id) || id == Guid.Empty)
        {
            return null;
        }

        var kind = Parse<ListeningEventKind>(sent.Kind);
        var cause = Parse<JumpCause>(sent.Cause);
        var from = ToPlace(sent.From);
        var to = ToPlace(sent.To);

        var malformed = kind is null
            || (sent.Cause is not null && cause is null)
            || (sent.From is not null && from is null)
            || to is null
            || sent.OccurredAt is null;

        return new IncomingEvent(
            id,
            malformed,
            kind,
            cause,
            from,
            to,
            sent.OccurredAt,
            sent.EndedAt,
            sent.DurationSeconds,
            sent.Revision ?? 0);
    }

    private static Place? ToPlace(PlaceRequest? sent) =>
        sent is { ChapterPosition: { } chapter, OffsetSeconds: { } offset } ? new Place(chapter, offset) : null;

    /// <summary>The enum member the camel-case wire name stands for, or null for any other text.</summary>
    private static TEnum? Parse<TEnum>(string? name)
        where TEnum : struct, Enum =>
        Enum.GetValues<TEnum>()
            .Select(value => (TEnum?)value)
            .FirstOrDefault(value => char.ToLowerInvariant(value.ToString()![0]) + value.ToString()![1..] == name);

    private static ListeningEventResponse ToResponse(ListeningEvent item) =>
        new(
            item.Id,
            item.Kind,
            item.Cause,
            item.From is { } from ? new PlaceResponse(from.ChapterPosition, from.OffsetSeconds) : null,
            new PlaceResponse(item.To.ChapterPosition, item.To.OffsetSeconds),
            item.OccurredAt,
            item.EndedAt,
            item.DurationSeconds,
            item.Revision,
            item.DeviceId);

    private static IResult NoSuchBook(string bookSlug) =>
        Results.Problem(
            title: "No such book",
            detail: $"The catalogue has no book '{bookSlug}'.",
            statusCode: StatusCodes.Status404NotFound);
}
