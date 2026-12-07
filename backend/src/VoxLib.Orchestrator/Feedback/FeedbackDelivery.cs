using Microsoft.Extensions.Logging;
using VoxLib.Model.Feedback;
using VoxLib.Model.Messaging;

namespace VoxLib.Orchestrator.Feedback;

/// <summary>
/// Getting a stored message to the owner's inbox. Every attempt ends with the
/// outcome written back, so nothing a visitor sent is ever in doubt.
/// <para>
/// No log line carries visitor text or a reply address (FR-018, research R9):
/// logs carry the message id and the outcome. For the same reason a failure is
/// logged by the type of the exception and not by its message, which a mail
/// library may build out of the very address that failed.
/// </para>
/// </summary>
public sealed class FeedbackDelivery(
    IFeedbackStore store,
    FeedbackMail mail,
    IEmailSender sender,
    FeedbackRecipient recipient,
    TimeProvider clock,
    ILogger<FeedbackDelivery> logger)
{
    /// <summary>
    /// What one attempt may take. MailKit's own default is two minutes, which
    /// would hold a visitor's confirmation for that long whenever the provider
    /// hangs, and that is exactly the outage this feature is built for
    /// (research R1).
    /// </summary>
    private static readonly TimeSpan AttemptBudget = TimeSpan.FromSeconds(10);

    /// <summary>
    /// Makes one attempt to email this message and records what happened.
    /// Without a configured recipient there is nothing to attempt: the message
    /// waits, and the attempt is not counted (FR-019).
    /// </summary>
    public async Task AttemptAsync(FeedbackMessage message, CancellationToken cancellationToken)
    {
        if (!recipient.IsConfigured)
        {
            message.PostponeUnconfigured(clock.GetUtcNow());
            await store.SaveDeliveryAsync(message, cancellationToken);

            logger.LogWarning(
                "Feedback message {MessageId} was not emailed because no recipient is configured.",
                message.Id);

            return;
        }

        using var budget = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        budget.CancelAfter(AttemptBudget);

        var succeeded = false;

        try
        {
            await sender.SendAsync(mail.Build(message, recipient.Address!), budget.Token);
            succeeded = true;
        }
        catch (Exception exception)
        {
            logger.LogWarning(
                "Emailing feedback message {MessageId} failed on attempt {Attempt} ({FailureType}).",
                message.Id,
                message.DeliveryAttempts + 1,
                exception.GetType().Name);
        }

        message.RecordAttempt(succeeded, clock.GetUtcNow());
        await store.SaveDeliveryAsync(message, cancellationToken);

        if (message.DeliveryState == DeliveryState.Undelivered)
        {
            logger.LogError(
                "Feedback message {MessageId} could not be emailed after {Attempts} attempts "
                    + "and is now undelivered. It is still stored.",
                message.Id,
                message.DeliveryAttempts);
        }
    }
}
