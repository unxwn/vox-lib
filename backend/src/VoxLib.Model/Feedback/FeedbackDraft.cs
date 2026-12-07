namespace VoxLib.Model.Feedback;

/// <summary>
/// What arrived, before any rule has looked at it. Built by the endpoint from
/// the request; <see cref="FeedbackRules.Check"/> judges it and
/// <see cref="FeedbackMessage.Receive"/> turns a valid one into a message.
/// </summary>
public sealed record FeedbackDraft(
    FeedbackKind? Kind,
    string? Message = null,
    string? BookTitle = null,
    string? BookAuthor = null,
    string? Page = null,
    string? ReplyEmail = null);
