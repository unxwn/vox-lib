using Microsoft.Extensions.Logging;
using VoxLib.Model.Feedback;

namespace VoxLib.Orchestrator.Feedback;

/// <summary>What sending a message came to.</summary>
public abstract record FeedbackOutcome
{
    private FeedbackOutcome()
    {
    }

    /// <summary>Stored. Whether the email went is not part of the answer (FR-013).</summary>
    public sealed record Accepted : FeedbackOutcome;

    /// <summary>One problem per failing field. Nothing was stored.</summary>
    public sealed record Invalid(IReadOnlyList<FeedbackProblem> Problems) : FeedbackOutcome;

    /// <summary>
    /// The hidden field was filled, so a script sent this. Nothing was stored or
    /// sent. The caller answers exactly as it does for <see cref="Accepted"/>,
    /// because a different answer would tell the script what to change
    /// (FR-026).
    /// </summary>
    public sealed record Dropped : FeedbackOutcome;
}

/// <summary>
/// Taking in a message: check it, store it, then make the one attempt to email
/// it. In that order, because once the row is committed nothing mail does can
/// lose the message, so the confirmation can be shown before mail is known to
/// have worked (research R1).
/// </summary>
public sealed class FeedbackIntake(
    IFeedbackStore store,
    FeedbackDelivery delivery,
    TimeProvider clock,
    ILogger<FeedbackIntake> logger)
{
    /// <param name="extra">
    /// The hidden field's value. Judged before anything else, so that a junk
    /// submission that is also malformed still gets the answer a good one gets:
    /// otherwise a script could tell the two apart by sending an invalid form
    /// (research R5).
    /// </param>
    public async Task<FeedbackOutcome> SubmitAsync(
        FeedbackDraft draft,
        string? extra,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(extra))
        {
            logger.LogInformation("Dropped a feedback submission that filled the hidden field.");

            return new FeedbackOutcome.Dropped();
        }

        var problems = FeedbackRules.Check(draft);

        if (problems.Count > 0)
        {
            return new FeedbackOutcome.Invalid(problems);
        }

        var message = FeedbackMessage.Receive(draft, clock.GetUtcNow());

        await store.AddAsync(message, cancellationToken);

        // Not the request's token: a visitor closing the tab must not cancel a
        // send that is half done, and the lease covers a process that dies
        // mid-send. Nothing the attempt does changes the answer, not even
        // failing to record it.
        try
        {
            await delivery.AttemptAsync(message, CancellationToken.None);
        }
        catch (Exception exception)
        {
            logger.LogError(
                "Feedback message {MessageId} is stored, but its first delivery attempt "
                    + "could not be recorded ({FailureType}). The worker will retry it.",
                message.Id,
                exception.GetType().Name);
        }

        return new FeedbackOutcome.Accepted();
    }
}
