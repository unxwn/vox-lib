using VoxLib.Model.Feedback;

namespace VoxLib.Api.Feedback;

/// <summary>
/// The sentences of contracts/ui.md section 5, keyed by the request's property
/// name so the page can put each one on its field. The limits are read from
/// <see cref="FeedbackRules"/> and never restated.
/// <para>
/// The two reply address sentences are copies of the account forms' own, and a
/// test asserts they stay equal (FR-006); sharing the code would mean
/// refactoring another feature's validation.
/// </para>
/// </summary>
public static class FeedbackValidation
{
    public static IResult Problem(FeedbackKind? kind, IReadOnlyList<FeedbackProblem> problems) =>
        Results.ValidationProblem(
            problems.ToDictionary(
                problem => FieldName(problem.Field),
                problem => new[] { Sentence(kind, problem) }),
            title: "Перевірте введені дані",
            detail: "Деякі поля заповнено неправильно.");

    public static string FieldName(FeedbackField field) =>
        field switch
        {
            FeedbackField.Kind => "kind",
            FeedbackField.Message => "message",
            FeedbackField.BookTitle => "bookTitle",
            FeedbackField.BookAuthor => "bookAuthor",
            FeedbackField.Page => "page",
            FeedbackField.ReplyEmail => "replyEmail",
            _ => throw new ArgumentOutOfRangeException(nameof(field)),
        };

    public static string Sentence(FeedbackKind? kind, FeedbackProblem problem) =>
        (problem.Field, problem.Reason) switch
        {
            (FeedbackField.Kind, _) => "Оберіть, про що ви пишете.",

            (FeedbackField.Message, FeedbackProblemReason.Missing) when kind == FeedbackKind.Bug =>
                "Опишіть, що сталося.",
            (FeedbackField.Message, FeedbackProblemReason.Missing) =>
                "Напишіть вашу ідею чи пропозицію.",
            (FeedbackField.Message, FeedbackProblemReason.TooLong) =>
                $"Повідомлення задовге: не більше {problem.Limit} символів, зараз {problem.Length}.",
            (FeedbackField.Message, _) => "Повідомлення містить недопустимі символи.",

            (FeedbackField.BookTitle, FeedbackProblemReason.Missing) => "Вкажіть назву книжки.",
            (FeedbackField.BookTitle, FeedbackProblemReason.TooLong) =>
                $"Назва задовга: не більше {problem.Limit} символів, зараз {problem.Length}.",

            (FeedbackField.BookAuthor, FeedbackProblemReason.TooLong) =>
                $"Ім’я автора задовге: не більше {problem.Limit} символів, зараз {problem.Length}.",

            (FeedbackField.Page, FeedbackProblemReason.TooLong) =>
                $"Адреса сторінки задовга: не більше {problem.Limit} символів, зараз {problem.Length}.",

            (FeedbackField.ReplyEmail, FeedbackProblemReason.TooLong) =>
                $"Адреса задовга: не більше {problem.Limit} символів.",
            (FeedbackField.ReplyEmail, FeedbackProblemReason.NotAnEmailAddress) =>
                "Це не схоже на адресу електронної пошти.",

            _ => "Це поле має бути одним рядком.",
        };

    /// <summary>
    /// The wire's name for a kind. Anything else, including a name the enum
    /// converter would accept in another case, is no kind: the contract names
    /// exactly these three.
    /// </summary>
    public static FeedbackKind? ParseKind(string? kind) =>
        kind switch
        {
            "idea" => FeedbackKind.Idea,
            "bookRequest" => FeedbackKind.BookRequest,
            "bug" => FeedbackKind.Bug,
            _ => null,
        };
}
