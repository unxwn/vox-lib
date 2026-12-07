using System.Net.Mail;

namespace VoxLib.Model.Feedback;

/// <summary>
/// What a message must satisfy, written once. The page mirrors these rules to
/// check before sending, and the API's wording is mapped from the problems
/// returned here, so neither restates a number.
/// <para>
/// Lengths are UTF-16 code units after normalisation, which is also what the
/// page counts, so the two always agree (research R8).
/// </para>
/// </summary>
public static class FeedbackRules
{
    public const int MessageLimit = 4000;

    public const int TitleLimit = 300;

    public const int AuthorLimit = 300;

    public const int PageLimit = 500;

    public const int ReplyEmailLimit = 254;

    /// <summary>
    /// Every problem with this draft, at most one per field, in field order. A
    /// field that does not belong to the draft's kind is not looked at. Without
    /// a kind nothing else can be judged, so that is the only problem reported.
    /// </summary>
    public static IReadOnlyList<FeedbackProblem> Check(FeedbackDraft draft)
    {
        if (draft.Kind is not { } kind || !Enum.IsDefined(kind))
        {
            return [new FeedbackProblem(FeedbackField.Kind, FeedbackProblemReason.Missing)];
        }

        var normalised = Normalise(draft);
        var problems = new List<FeedbackProblem>();

        var messageRequired = kind is FeedbackKind.Idea or FeedbackKind.Bug;
        if (messageRequired || normalised.Message is not null)
        {
            Add(problems, CheckMessage(normalised.Message, messageRequired));
        }

        if (kind == FeedbackKind.BookRequest)
        {
            Add(problems, CheckLine(
                FeedbackField.BookTitle, normalised.BookTitle, TitleLimit, required: true));
            Add(problems, CheckLine(
                FeedbackField.BookAuthor, normalised.BookAuthor, AuthorLimit, required: false));
        }

        if (kind == FeedbackKind.Bug)
        {
            Add(problems, CheckLine(
                FeedbackField.Page, normalised.Page, PageLimit, required: false));
        }

        Add(problems, CheckReplyEmail(normalised.ReplyEmail));

        return problems;
    }

    /// <summary>
    /// Trimmed, with line breaks in the message reduced to <c>\n</c>, and every
    /// whitespace-only value reduced to null. Applied before any rule and again
    /// by <see cref="FeedbackMessage.Receive"/>, so what is judged is what is
    /// stored.
    /// </summary>
    internal static FeedbackDraft Normalise(FeedbackDraft draft) =>
        draft with
        {
            Message = Clean(draft.Message?.Replace("\r\n", "\n").Replace('\r', '\n')),
            BookTitle = Clean(draft.BookTitle),
            BookAuthor = Clean(draft.BookAuthor),
            Page = Clean(draft.Page),
            ReplyEmail = Clean(draft.ReplyEmail),
        };

    private static string? Clean(string? value)
    {
        var trimmed = value?.Trim();
        return string.IsNullOrEmpty(trimmed) ? null : trimmed;
    }

    private static void Add(List<FeedbackProblem> problems, FeedbackProblem? problem)
    {
        if (problem is not null)
        {
            problems.Add(problem);
        }
    }

    private static FeedbackProblem? CheckMessage(string? message, bool required)
    {
        if (message is null)
        {
            return required
                ? new FeedbackProblem(FeedbackField.Message, FeedbackProblemReason.Missing)
                : null;
        }

        if (message.Length > MessageLimit)
        {
            return TooLong(FeedbackField.Message, MessageLimit, message.Length);
        }

        return message.Any(character => char.IsControl(character) && character is not ('\n' or '\t'))
            ? new FeedbackProblem(FeedbackField.Message, FeedbackProblemReason.InvalidCharacters)
            : null;
    }

    private static FeedbackProblem? CheckLine(
        FeedbackField field,
        string? value,
        int limit,
        bool required)
    {
        if (value is null)
        {
            return required ? new FeedbackProblem(field, FeedbackProblemReason.Missing) : null;
        }

        if (value.Length > limit)
        {
            return TooLong(field, limit, value.Length);
        }

        return value.Any(char.IsControl)
            ? new FeedbackProblem(field, FeedbackProblemReason.NotOneLine)
            : null;
    }

    private static FeedbackProblem? CheckReplyEmail(string? value)
    {
        var line = CheckLine(FeedbackField.ReplyEmail, value, ReplyEmailLimit, required: false);

        if (line is not null || value is null)
        {
            return line;
        }

        return MailAddress.TryCreate(value, out _)
            ? null
            : new FeedbackProblem(
                FeedbackField.ReplyEmail,
                FeedbackProblemReason.NotAnEmailAddress);
    }

    private static FeedbackProblem TooLong(FeedbackField field, int limit, int length) =>
        new(field, FeedbackProblemReason.TooLong, limit, length);
}
