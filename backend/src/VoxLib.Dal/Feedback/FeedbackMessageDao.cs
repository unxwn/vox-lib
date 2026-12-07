using VoxLib.Model.Feedback;

namespace VoxLib.Dal.Feedback;

/// <summary>
/// One row of <c>feedback_messages</c>. Deliberately has no account, address or
/// browser column (FR-021), and no foreign key: the table depends on nothing and
/// nothing depends on it.
/// </summary>
public sealed class FeedbackMessageDao
{
    public Guid Id { get; set; }

    public FeedbackKind Kind { get; set; }

    public string? Message { get; set; }

    public string? BookTitle { get; set; }

    public string? BookAuthor { get; set; }

    public string? Page { get; set; }

    public string? ReplyEmail { get; set; }

    public DateTimeOffset ReceivedAt { get; set; }

    public DeliveryState DeliveryState { get; set; }

    public int DeliveryAttempts { get; set; }

    public DateTimeOffset? NextAttemptAt { get; set; }

    public DateTimeOffset? SentAt { get; set; }

    public static FeedbackMessageDao FromDomain(FeedbackMessage message) =>
        new()
        {
            Id = message.Id,
            Kind = message.Kind,
            Message = message.Message,
            BookTitle = message.BookTitle,
            BookAuthor = message.BookAuthor,
            Page = message.Page,
            ReplyEmail = message.ReplyEmail,
            ReceivedAt = message.ReceivedAt,
            DeliveryState = message.DeliveryState,
            DeliveryAttempts = message.DeliveryAttempts,
            NextAttemptAt = message.NextAttemptAt,
            SentAt = message.SentAt,
        };

    public FeedbackMessage ToDomain() =>
        FeedbackMessage.Restore(
            Id,
            Kind,
            Message,
            BookTitle,
            BookAuthor,
            Page,
            ReplyEmail,
            ReceivedAt,
            DeliveryState,
            DeliveryAttempts,
            NextAttemptAt,
            SentAt);
}
