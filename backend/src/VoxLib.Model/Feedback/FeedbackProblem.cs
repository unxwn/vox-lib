namespace VoxLib.Model.Feedback;

public enum FeedbackField
{
    Kind,
    Message,
    BookTitle,
    BookAuthor,
    Page,
    ReplyEmail,
}

public enum FeedbackProblemReason
{
    Missing,
    TooLong,
    NotOneLine,
    InvalidCharacters,
    NotAnEmailAddress,
}

/// <summary>
/// One field that a draft got wrong. <see cref="Limit"/> and
/// <see cref="Length"/> are set for <see cref="FeedbackProblemReason.TooLong"/>,
/// so the wording can tell the person how far over they are.
/// </summary>
public sealed record FeedbackProblem(
    FeedbackField Field,
    FeedbackProblemReason Reason,
    int? Limit = null,
    int? Length = null);
