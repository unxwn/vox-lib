using VoxLib.Model.Feedback;

namespace VoxLib.Api.Tests.Feedback;

/// <summary>
/// The rules of data-model.md section 2, which are pure and have enough branches
/// to be tested without a server: what a draft must satisfy, and how a message
/// moves through delivery.
/// </summary>
public class FeedbackRulesTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 7, 12, 0, 0, TimeSpan.Zero);

    private static FeedbackDraft Idea(string? message = "Додайте таймер.", string? replyEmail = null) =>
        new(FeedbackKind.Idea, Message: message, ReplyEmail: replyEmail);

    private static FeedbackDraft Book(
        string? title = "Чорна рада",
        string? author = null,
        string? message = null) =>
        new(FeedbackKind.BookRequest, Message: message, BookTitle: title, BookAuthor: author);

    private static FeedbackDraft Bug(string? message = "Звук пропав.", string? page = null) =>
        new(FeedbackKind.Bug, Message: message, Page: page);

    private static FeedbackProblem? Only(FeedbackDraft draft, FeedbackField field) =>
        FeedbackRules.Check(draft).SingleOrDefault(problem => problem.Field == field);

    [Fact]
    public void A_valid_draft_of_each_kind_has_no_problem()
    {
        Assert.Empty(FeedbackRules.Check(Idea()));
        Assert.Empty(FeedbackRules.Check(Book()));
        Assert.Empty(FeedbackRules.Check(Bug()));
    }

    [Fact]
    public void A_missing_kind_is_the_only_problem_reported()
    {
        var problems = FeedbackRules.Check(new FeedbackDraft(null, Message: ""));

        var problem = Assert.Single(problems);
        Assert.Equal(FeedbackField.Kind, problem.Field);
        Assert.Equal(FeedbackProblemReason.Missing, problem.Reason);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   \n\t ")]
    public void An_idea_or_a_bug_without_a_message_is_missing_one(string? message)
    {
        Assert.Equal(FeedbackProblemReason.Missing, Only(Idea(message), FeedbackField.Message)!.Reason);
        Assert.Equal(FeedbackProblemReason.Missing, Only(Bug(message), FeedbackField.Message)!.Reason);
    }

    [Fact]
    public void A_book_request_needs_no_message_but_needs_a_title()
    {
        Assert.Null(Only(Book(message: null), FeedbackField.Message));
        Assert.Equal(
            FeedbackProblemReason.Missing,
            Only(Book(title: "  "), FeedbackField.BookTitle)!.Reason);
    }

    [Fact]
    public void A_message_is_allowed_up_to_its_limit_and_refused_over_it_with_the_length_found()
    {
        Assert.Null(Only(Idea(new string('а', FeedbackRules.MessageLimit - 1)), FeedbackField.Message));
        Assert.Null(Only(Idea(new string('а', FeedbackRules.MessageLimit)), FeedbackField.Message));

        var over = Only(Idea(new string('а', FeedbackRules.MessageLimit + 1)), FeedbackField.Message)!;

        Assert.Equal(FeedbackProblemReason.TooLong, over.Reason);
        Assert.Equal(FeedbackRules.MessageLimit, over.Limit);
        Assert.Equal(FeedbackRules.MessageLimit + 1, over.Length);
    }

    [Fact]
    public void A_line_break_is_counted_as_one_character_however_it_was_typed()
    {
        // 3999 characters once normalised, and nearly 6000 if the pairs were
        // counted raw.
        Assert.Null(Only(Idea(string.Concat(Enumerable.Repeat("а\r\n", 1999)) + "а"), FeedbackField.Message));

        var over = Only(Idea(string.Concat(Enumerable.Repeat("а\r\n", 2000)) + "а"), FeedbackField.Message)!;
        Assert.Equal(FeedbackProblemReason.TooLong, over.Reason);
        Assert.Equal(4001, over.Length);
    }

    [Fact]
    public void Surrounding_whitespace_is_not_counted()
    {
        var padded = "  " + new string('а', FeedbackRules.MessageLimit) + "\n\n";

        Assert.Null(Only(Idea(padded), FeedbackField.Message));
    }

    [Fact]
    public void A_message_may_hold_line_breaks_and_tabs_but_no_other_control_character()
    {
        Assert.Null(Only(Idea("перший\n\tдругий"), FeedbackField.Message));
        Assert.Equal(
            FeedbackProblemReason.InvalidCharacters,
            Only(Idea("a\u0007b"), FeedbackField.Message)!.Reason);
        Assert.Equal(
            FeedbackProblemReason.InvalidCharacters,
            Only(Idea("a\u0000b"), FeedbackField.Message)!.Reason);
    }

    [Theory]
    [InlineData(FeedbackField.BookTitle, FeedbackRules.TitleLimit)]
    [InlineData(FeedbackField.BookAuthor, FeedbackRules.AuthorLimit)]
    [InlineData(FeedbackField.Page, FeedbackRules.PageLimit)]
    [InlineData(FeedbackField.ReplyEmail, FeedbackRules.ReplyEmailLimit)]
    public void A_one_line_field_is_refused_one_character_over_its_limit(
        FeedbackField field,
        int limit)
    {
        Assert.NotEqual(
            FeedbackProblemReason.TooLong,
            Only(WithLine(field, new string('а', limit)), field)?.Reason);

        var over = Only(WithLine(field, new string('а', limit + 1)), field)!;

        Assert.Equal(FeedbackProblemReason.TooLong, over.Reason);
        Assert.Equal(limit, over.Limit);
        Assert.Equal(limit + 1, over.Length);
    }

    [Theory]
    [InlineData(FeedbackField.BookTitle)]
    [InlineData(FeedbackField.BookAuthor)]
    [InlineData(FeedbackField.Page)]
    [InlineData(FeedbackField.ReplyEmail)]
    public void A_line_break_or_any_control_character_in_a_one_line_field_is_refused(
        FeedbackField field)
    {
        Assert.Equal(
            FeedbackProblemReason.NotOneLine,
            Only(WithLine(field, "перший\nдругий"), field)!.Reason);
        Assert.Equal(
            FeedbackProblemReason.NotOneLine,
            Only(WithLine(field, "перший\u0009другий"), field)!.Reason);
    }

    [Theory]
    [InlineData("reader@example.com", true)]
    [InlineData("Читач <reader@example.com>", true)]
    [InlineData("не адреса", false)]
    [InlineData("reader@", false)]
    public void The_reply_address_is_judged_as_the_account_forms_judge_one(
        string address,
        bool valid)
    {
        var problem = Only(Idea(replyEmail: address), FeedbackField.ReplyEmail);

        if (valid)
        {
            Assert.Null(problem);
        }
        else
        {
            Assert.Equal(FeedbackProblemReason.NotAnEmailAddress, problem!.Reason);
        }
    }

    [Fact]
    public void A_reply_address_is_never_required_and_whitespace_counts_as_none()
    {
        Assert.Null(Only(Idea(replyEmail: null), FeedbackField.ReplyEmail));
        Assert.Null(Only(Idea(replyEmail: "   "), FeedbackField.ReplyEmail));
    }

    [Fact]
    public void Fields_that_belong_to_another_kind_are_not_judged()
    {
        var draft = new FeedbackDraft(
            FeedbackKind.Idea,
            Message: "Ідея",
            BookTitle: new string('а', 1000),
            BookAuthor: "a\nb",
            Page: new string('б', 1000));

        Assert.Empty(FeedbackRules.Check(draft));
    }

    [Fact]
    public void Receiving_a_valid_draft_keeps_only_its_kinds_fields_and_normalises_them()
    {
        var draft = new FeedbackDraft(
            FeedbackKind.BookRequest,
            Message: "  коментар\r\nдругий рядок  ",
            BookTitle: "  Чорна рада ",
            BookAuthor: " ",
            Page: "/books/x",
            ReplyEmail: " reader@example.com ");

        var message = FeedbackMessage.Receive(draft, Now);

        Assert.Equal("коментар\nдругий рядок", message.Message);
        Assert.Equal("Чорна рада", message.BookTitle);
        Assert.Null(message.BookAuthor);
        Assert.Null(message.Page);
        Assert.Equal("reader@example.com", message.ReplyEmail);
        Assert.Equal(DeliveryState.Pending, message.DeliveryState);
        Assert.Equal(0, message.DeliveryAttempts);
        Assert.Equal(Now + DeliverySchedule.Lease, message.NextAttemptAt);
        Assert.Equal(Now, message.ReceivedAt);
    }

    [Fact]
    public void Receiving_an_invalid_draft_is_refused()
    {
        Assert.Throws<ArgumentException>(() => FeedbackMessage.Receive(Idea(message: ""), Now));
    }

    [Fact]
    public void Each_failure_schedules_the_next_attempt_by_the_schedule()
    {
        var message = FeedbackMessage.Receive(Idea(), Now);
        var expected = new[]
        {
            TimeSpan.FromMinutes(5),
            TimeSpan.FromMinutes(30),
            TimeSpan.FromHours(2),
            TimeSpan.FromHours(6),
            TimeSpan.FromHours(24),
        };

        for (var failure = 0; failure < expected.Length; failure++)
        {
            message.RecordAttempt(succeeded: false, Now);

            Assert.Equal(DeliveryState.Pending, message.DeliveryState);
            Assert.Equal(failure + 1, message.DeliveryAttempts);
            Assert.Equal(Now + expected[failure], message.NextAttemptAt);
        }
    }

    [Fact]
    public void The_sixth_failure_leaves_the_message_undelivered_with_nothing_scheduled()
    {
        var message = FeedbackMessage.Receive(Idea(), Now);

        for (var failure = 0; failure < DeliverySchedule.MaxAttempts; failure++)
        {
            message.RecordAttempt(succeeded: false, Now);
        }

        Assert.Equal(DeliveryState.Undelivered, message.DeliveryState);
        Assert.Equal(DeliverySchedule.MaxAttempts, message.DeliveryAttempts);
        Assert.Null(message.NextAttemptAt);
    }

    [Fact]
    public void A_success_is_final_and_clears_the_schedule()
    {
        var message = FeedbackMessage.Receive(Idea(), Now);
        message.RecordAttempt(succeeded: false, Now);

        message.RecordAttempt(succeeded: true, Now.AddMinutes(5));

        Assert.Equal(DeliveryState.Sent, message.DeliveryState);
        Assert.Equal(Now.AddMinutes(5), message.SentAt);
        Assert.Null(message.NextAttemptAt);
        Assert.Equal(2, message.DeliveryAttempts);
    }

    [Fact]
    public void Postponing_for_want_of_a_recipient_counts_no_attempt()
    {
        var message = FeedbackMessage.Receive(Idea(), Now);
        var later = Now.AddMinutes(10);

        message.PostponeUnconfigured(later);

        Assert.Equal(0, message.DeliveryAttempts);
        Assert.Equal(DeliveryState.Pending, message.DeliveryState);
        Assert.Equal(later + DeliverySchedule.Lease, message.NextAttemptAt);
    }

    [Fact]
    public void A_message_expires_ninety_days_after_it_arrived()
    {
        var message = FeedbackMessage.Receive(Idea(), Now);

        Assert.False(message.IsExpired(Now.AddDays(90).AddMinutes(-1)));
        Assert.True(message.IsExpired(Now.AddDays(90)));
    }

    private static FeedbackDraft WithLine(FeedbackField field, string value) =>
        field switch
        {
            FeedbackField.BookTitle => Book(title: value),
            FeedbackField.BookAuthor => Book(author: value),
            FeedbackField.Page => Bug(page: value),
            FeedbackField.ReplyEmail => Idea(replyEmail: value),
            _ => throw new ArgumentOutOfRangeException(nameof(field)),
        };
}
