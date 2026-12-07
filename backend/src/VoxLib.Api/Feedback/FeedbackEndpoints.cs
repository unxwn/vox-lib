using Microsoft.AspNetCore.Mvc;
using VoxLib.Api.Account;
using VoxLib.Api.Feedback.Contracts.Requests;
using VoxLib.Api.Listening;
using VoxLib.Model.Feedback;
using VoxLib.Orchestrator.Feedback;

namespace VoxLib.Api.Feedback;

/// <summary>
/// Feedback's HTTP surface: one operation that accepts a message from anyone,
/// signed in or not. The handler parses, asks <see cref="FeedbackIntake"/> and
/// shapes the answer.
/// <para>
/// There is deliberately no way to read a message back, and no GET is mapped, so
/// one answers 405 (FR-024): nothing a visitor sends is ever served to anyone.
/// </para>
/// </summary>
public static class FeedbackEndpoints
{
    public static IEndpointRouteBuilder MapFeedbackEndpoints(this IEndpointRouteBuilder routes)
    {
        routes
            .MapPost(
                "/api/feedback",
                async (
                    FeedbackRequest request,
                    FeedbackIntake intake,
                    CancellationToken cancellationToken) =>
                {
                    var kind = FeedbackValidation.ParseKind(request.Kind);

                    var outcome = await intake.SubmitAsync(
                        new FeedbackDraft(
                            kind,
                            request.Message,
                            request.BookTitle,
                            request.BookAuthor,
                            request.Page,
                            request.ReplyEmail),
                        request.Extra,
                        cancellationToken);

                    return outcome switch
                    {
                        FeedbackOutcome.Invalid invalid =>
                            FeedbackValidation.Problem(kind, invalid.Problems),

                        // Accepted and Dropped alike, with the same headers and no body.
                        _ => Results.Accepted(),
                    };
                })
            .AllowAnonymous()
            // First, so that its headers are on the antiforgery refusal as well.
            .AddEndpointFilter<NoStoreFilter>()
            .AddEndpointFilter<AntiforgeryGuard>()
            .WithMetadata(new RequestSizeLimitAttribute(FeedbackDefaults.MaxRequestBodyBytes))
            // The endpoint only: the antiforgery token request it depends on
            // stays unlimited, as it is for every other caller.
            .RequireRateLimiting(FeedbackDefaults.ByClientPolicy)
            .WithName("SendFeedback")
            .WithSummary("Send a message to the library's owner")
            .Produces(StatusCodes.Status202Accepted)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status429TooManyRequests);

        return routes;
    }
}
