using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Account;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Feedback;
using VoxLib.Model.Common;
using VoxLib.Model.Feedback;
using VoxLib.Model.Messaging;

namespace VoxLib.Api.Tests.Feedback;

/// <summary>
/// US1: a message is accepted, stored, and emailed to the owner with the visitor
/// as the reply address. Also what is never true of it: no email to the visitor,
/// no markup that survives, no way to read it back, nothing identifying the
/// sender on the row.
/// </summary>
[Collection(FeedbackCollection.Name)]
public class FeedbackSubmissionTests(FeedbackApiFixture fixture)
{
    private static string Token() => Guid.NewGuid().ToString("N");

    private async Task<HttpResponseMessage> SendAsync(object payload) =>
        await AccountApiFixture.PostAsync(fixture.CreateSeparateBrowser(), "/api/feedback", payload);

    private EmailMessage MailWith(string token) =>
        Assert.Single(
            fixture.Email.Sent,
            message => message.PlainTextBody.Contains(token, StringComparison.Ordinal));

    private async Task<FeedbackMessageDao> StoredWith(string token) =>
        Assert.Single(
            await fixture.StoredAsync(),
            row => $"{row.Message}{row.BookTitle}".Contains(token, StringComparison.Ordinal));

    /// <summary>SC-004: an idea is stored, emailed once, and answered with 202 and no body.</summary>
    [Fact]
    public async Task An_idea_is_accepted_stored_and_emailed_with_the_reply_address()
    {
        var token = Token();

        var response = await SendAsync(
            new { kind = "idea", message = $"Додайте таймер {token}", replyEmail = "reader@example.com" });

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        Assert.Equal(string.Empty, await response.Content.ReadAsStringAsync());

        var row = await StoredWith(token);
        Assert.Equal(FeedbackKind.Idea, row.Kind);
        Assert.Equal(DeliveryState.Sent, row.DeliveryState);
        Assert.Equal(1, row.DeliveryAttempts);
        Assert.NotNull(row.SentAt);
        Assert.Null(row.NextAttemptAt);
        Assert.Equal("reader@example.com", row.ReplyEmail);

        var mail = MailWith(token);
        Assert.Equal(FeedbackApiFixture.Recipient, mail.To);
        Assert.Equal($"{Brand.SiteName} · Ідея чи пропозиція", mail.Subject);
        Assert.Equal("reader@example.com", mail.ReplyTo);
        Assert.Contains("Адреса для відповіді: reader@example.com", mail.PlainTextBody);
        Assert.Contains($"Номер: {row.Id}", mail.PlainTextBody);
    }

    [Fact]
    public async Task A_book_request_is_stored_with_its_fields_and_titles_the_subject()
    {
        var token = Token();

        var response = await SendAsync(
            new
            {
                kind = "bookRequest",
                bookTitle = $"Чорна рада {token}",
                bookAuthor = "Пантелеймон Куліш",
                message = "Бажано в повному виданні.",
                // Not part of a book request, and so not kept.
                page = "/books/x",
            });

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);

        var row = await StoredWith(token);
        Assert.Equal(FeedbackKind.BookRequest, row.Kind);
        Assert.Equal("Пантелеймон Куліш", row.BookAuthor);
        Assert.Equal("Бажано в повному виданні.", row.Message);
        Assert.Null(row.Page);
        Assert.Null(row.ReplyEmail);

        var mail = MailWith(token);
        Assert.Equal($"{Brand.SiteName} · Хочу цю книжку: Чорна рада {token}", mail.Subject);
        Assert.Null(mail.ReplyTo);
        Assert.Contains("Адреса для відповіді: не вказано", mail.PlainTextBody);
        Assert.DoesNotContain("Щоб відповісти", mail.PlainTextBody);
    }

    [Fact]
    public async Task A_bug_report_is_stored_with_the_page_it_names()
    {
        var token = Token();

        var response = await SendAsync(
            new { kind = "bug", message = $"Звук пропав {token}", page = "/books/stratehiia-i-taktyka-liderstva" });

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);

        var row = await StoredWith(token);
        Assert.Equal(FeedbackKind.Bug, row.Kind);
        Assert.Equal("/books/stratehiia-i-taktyka-liderstva", row.Page);
        Assert.Null(row.BookTitle);

        var mail = MailWith(token);
        Assert.Equal($"{Brand.SiteName} · Повідомлення про помилку", mail.Subject);
        Assert.Contains("Сторінка: /books/stratehiia-i-taktyka-liderstva", mail.PlainTextBody);
    }

    [Fact]
    public async Task A_long_title_is_cut_in_the_subject_only()
    {
        var token = Token();
        var title = token + new string('а', 200);

        await SendAsync(new { kind = "bookRequest", bookTitle = title });

        var mail = MailWith(token);
        var cut = mail.Subject[(mail.Subject.IndexOf(": ", StringComparison.Ordinal) + 2)..];

        Assert.Equal(120, cut.Length);
        Assert.EndsWith("…", cut);
        Assert.Contains(title, mail.PlainTextBody);
    }

    /// <summary>FR-020: the site never writes to the visitor.</summary>
    [Fact]
    public async Task No_email_is_ever_sent_to_the_reply_address()
    {
        var address = $"visitor-{Token()}@example.com";

        await SendAsync(new { kind = "idea", message = "Ідея", replyEmail = address });

        Assert.Equal(0, fixture.Email.CountTo(address));
        Assert.DoesNotContain(
            fixture.Email.Sent,
            message => message.PlainTextBody.Contains(address, StringComparison.Ordinal)
                && !string.Equals(message.To, FeedbackApiFixture.Recipient, StringComparison.Ordinal));
    }

    /// <summary>FR-016: markup, links and header lines typed into the form arrive as text.</summary>
    [Fact]
    public async Task Markup_and_header_lines_in_a_message_arrive_as_text()
    {
        var token = Token();
        var hostile = $"{token} <script>alert(1)</script> <a href=\"https://evil.example\">click</a>\nBcc: x@y.example";

        await SendAsync(new { kind = "idea", message = hostile });

        var mail = MailWith(token);

        Assert.DoesNotContain("<script>", mail.HtmlBody);
        Assert.DoesNotContain("<a href=\"https://evil.example\"", mail.HtmlBody);
        Assert.Contains("&lt;script&gt;alert(1)&lt;/script&gt;", mail.HtmlBody);
        Assert.Contains("&lt;a href=&quot;https://evil.example&quot;&gt;", mail.HtmlBody);
        Assert.Contains("<br>Bcc: x@y.example", mail.HtmlBody);
        Assert.Equal(FeedbackApiFixture.Recipient, mail.To);
        Assert.Equal(0, fixture.Email.CountTo("x@y.example"));
    }

    [Fact]
    public async Task Markup_in_the_reply_address_and_title_cannot_leave_the_text_either()
    {
        var token = Token();

        await SendAsync(
            new { kind = "bookRequest", bookTitle = $"{token} <b>x</b>", replyEmail = "reader@example.com" });

        var mail = MailWith(token);

        Assert.DoesNotContain("<b>x</b>", mail.HtmlBody);
        Assert.Contains("&lt;b&gt;x&lt;/b&gt;", mail.HtmlBody);
        Assert.Contains("<a href=\"mailto:reader@example.com\">reader@example.com</a>", mail.HtmlBody);
    }

    /// <summary>SC-009: neither cached nor indexed, on an acceptance or a refusal.</summary>
    [Fact]
    public async Task Answers_are_neither_cached_nor_indexed()
    {
        var accepted = await SendAsync(new { kind = "idea", message = "Ідея" });
        var refused = await SendAsync(new { kind = "idea", message = "" });
        var forged = await fixture.CreateSeparateBrowser().PostAsJsonAsync("/api/feedback", new { kind = "idea", message = "x" });

        Assert.Equal(HttpStatusCode.Accepted, accepted.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, forged.StatusCode);

        foreach (var response in new[] { accepted, refused, forged })
        {
            Assert.True(response.Headers.CacheControl?.NoStore, response.StatusCode.ToString());
            Assert.Equal("noindex", Assert.Single(response.Headers.GetValues("X-Robots-Tag")));
        }
    }

    /// <summary>FR-024: there is no way to read a message back.</summary>
    [Fact]
    public async Task A_message_cannot_be_read_back()
    {
        var response = await fixture.CreateClient().GetAsync("/api/feedback");

        Assert.Equal(HttpStatusCode.MethodNotAllowed, response.StatusCode);
    }

    /// <summary>
    /// US4 scenario 6, FR-021: being signed in adds nothing. The row and the email
    /// carry the reply address the request gave, or none, and never the account's.
    /// </summary>
    [Fact]
    public async Task A_signed_in_sender_is_identified_only_by_the_reply_address_the_request_gave()
    {
        var (client, account) = await Accounts.SignedInAsync(fixture);
        var withoutReply = Token();
        var withReply = Token();

        Assert.Equal(
            HttpStatusCode.Accepted,
            (await AccountApiFixture.PostAsync(
                client,
                "/api/feedback",
                new { kind = "idea", message = $"без адреси {withoutReply}" })).StatusCode);
        Assert.Equal(
            HttpStatusCode.Accepted,
            (await AccountApiFixture.PostAsync(
                client,
                "/api/feedback",
                new { kind = "idea", message = $"з адресою {withReply}", replyEmail = "other@example.com" })).StatusCode);

        var bare = await StoredWith(withoutReply);
        Assert.Null(bare.ReplyEmail);
        Assert.Null(MailWith(withoutReply).ReplyTo);

        var addressed = await StoredWith(withReply);
        Assert.Equal("other@example.com", addressed.ReplyEmail);
        Assert.Equal("other@example.com", MailWith(withReply).ReplyTo);

        foreach (var mail in new[] { MailWith(withoutReply), MailWith(withReply) })
        {
            Assert.Equal(FeedbackApiFixture.Recipient, mail.To);
            Assert.DoesNotContain(account, mail.PlainTextBody, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain(account, mail.HtmlBody, StringComparison.OrdinalIgnoreCase);
        }
    }

    /// <summary>FR-021: nothing on the row says who sent it.</summary>
    [Fact]
    public async Task The_row_has_no_column_for_an_account_an_address_or_a_browser()
    {
        var columns = await fixture.ReadAsync(database => Task.FromResult(
            database.Model.FindEntityType(typeof(FeedbackMessageDao))!
                .GetProperties()
                .Select(property => property.GetColumnName())
                .Order()
                .ToList()));

        Assert.Equal(
            new[]
            {
                "book_author", "book_title", "delivery_attempts", "delivery_state", "id", "kind",
                "message", "next_attempt_at", "page", "received_at", "reply_email", "sent_at",
            },
            columns);
    }
}
