namespace VoxLib.Model.Feedback;

/// <summary>
/// One message a visitor sent, and where it has got to on its way to the
/// owner's inbox. Every change of state goes through the methods here, so the
/// schedule is written once and no caller can invent a transition
/// (Principle VII).
/// </summary>
public sealed class FeedbackMessage
{
    public required Guid Id { get; init; }

    public required FeedbackKind Kind { get; init; }

    public string? Message { get; init; }

    public string? BookTitle { get; init; }

    public string? BookAuthor { get; init; }

    public string? Page { get; init; }

    /// <summary>Personal data. Used only as the email's Reply-To.</summary>
    public string? ReplyEmail { get; init; }

    public required DateTimeOffset ReceivedAt { get; init; }

    public DeliveryState DeliveryState { get; private set; } = DeliveryState.Pending;

    /// <summary>Attempts made. A skipped attempt (no recipient) is not one.</summary>
    public int DeliveryAttempts { get; private set; }

    /// <summary>When the next attempt is due, or when the current lease ends. Null once not pending.</summary>
    public DateTimeOffset? NextAttemptAt { get; private set; }

    public DateTimeOffset? SentAt { get; private set; }

    /// <summary>
    /// Builds a message from a draft that passed <see cref="FeedbackRules.Check"/>
    /// and refuses one that did not, so a second caller cannot store a message
    /// the page would have turned away. Keeps only the fields that belong to the
    /// kind. Starts pending with a lease on its first attempt, which the request
    /// itself is about to make.
    /// </summary>
    public static FeedbackMessage Receive(FeedbackDraft draft, DateTimeOffset now)
    {
        if (FeedbackRules.Check(draft).Count > 0)
        {
            throw new ArgumentException("The draft does not satisfy FeedbackRules.", nameof(draft));
        }

        var clean = FeedbackRules.Normalise(draft);
        var kind = draft.Kind!.Value;

        return new FeedbackMessage
        {
            Id = Guid.NewGuid(),
            Kind = kind,
            Message = clean.Message,
            BookTitle = kind == FeedbackKind.BookRequest ? clean.BookTitle : null,
            BookAuthor = kind == FeedbackKind.BookRequest ? clean.BookAuthor : null,
            Page = kind == FeedbackKind.Bug ? clean.Page : null,
            ReplyEmail = clean.ReplyEmail,
            ReceivedAt = now,
            DeliveryState = DeliveryState.Pending,
            NextAttemptAt = now + DeliverySchedule.Lease,
        };
    }

    /// <summary>
    /// Records the outcome of one attempt: sent, or one more failure that
    /// schedules the next attempt, or the last failure that gives up.
    /// </summary>
    public void RecordAttempt(bool succeeded, DateTimeOffset now)
    {
        DeliveryAttempts++;

        if (succeeded)
        {
            DeliveryState = DeliveryState.Sent;
            SentAt = now;
            NextAttemptAt = null;
            return;
        }

        NextAttemptAt = DeliverySchedule.NextAttemptAfter(DeliveryAttempts, now);
        DeliveryState = NextAttemptAt is null ? DeliveryState.Undelivered : DeliveryState.Pending;
    }

    /// <summary>
    /// No recipient is configured, so there was nothing to attempt. Not an
    /// attempt: the count stays, the message stays pending, and the next look is
    /// one lease away so the worker does not spin on it.
    /// </summary>
    public void PostponeUnconfigured(DateTimeOffset now) =>
        NextAttemptAt = now + DeliverySchedule.Lease;

    public bool IsExpired(DateTimeOffset now) =>
        ReceivedAt <= now - DeliverySchedule.RetentionPeriod;

    /// <summary>
    /// Rebuilds a stored message. For the persistence layer only; it applies no
    /// rule, because what is stored already met them.
    /// </summary>
    public static FeedbackMessage Restore(
        Guid id,
        FeedbackKind kind,
        string? message,
        string? bookTitle,
        string? bookAuthor,
        string? page,
        string? replyEmail,
        DateTimeOffset receivedAt,
        DeliveryState deliveryState,
        int deliveryAttempts,
        DateTimeOffset? nextAttemptAt,
        DateTimeOffset? sentAt) =>
        new()
        {
            Id = id,
            Kind = kind,
            Message = message,
            BookTitle = bookTitle,
            BookAuthor = bookAuthor,
            Page = page,
            ReplyEmail = replyEmail,
            ReceivedAt = receivedAt,
            DeliveryState = deliveryState,
            DeliveryAttempts = deliveryAttempts,
            NextAttemptAt = nextAttemptAt,
            SentAt = sentAt,
        };
}
