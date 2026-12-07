using System.Globalization;
using System.Net;
using System.Net.Mail;
using System.Text;
using VoxLib.Model.Common;
using VoxLib.Model.Feedback;
using VoxLib.Model.Messaging;

namespace VoxLib.Orchestrator.Feedback;

/// <summary>
/// What the owner receives, in Ukrainian: one email per accepted message
/// (contracts/email.md). The owner reads it in an ordinary mail client, quite
/// possibly with a screen reader, so the plain part is complete on its own and
/// the HTML part adds nothing it lacks.
/// <para>
/// This is the one place visitor text is rendered, so it is the one place it is
/// encoded: every value goes through <see cref="WebUtility.HtmlEncode(string?)"/>
/// before line breaks become <c>&lt;br&gt;</c>, and a script, a link or a header
/// line typed into the form arrives as text (FR-016).
/// </para>
/// </summary>
public sealed class FeedbackMail
{
    /// <summary>The longest title that reaches the subject line.</summary>
    public const int SubjectTitleLimit = 120;

    public EmailMessage Build(FeedbackMessage message, string recipient)
    {
        var label = Label(message.Kind);
        var reply = message.ReplyEmail;

        var fields = new List<(string Label, string Value)>
        {
            ("Тип", label),
            (
                "Отримано",
                $"{message.ReceivedAt.UtcDateTime.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture)} UTC"
            ),
        };

        AddIfGiven(fields, "Назва книжки", message.BookTitle);
        AddIfGiven(fields, "Автор", message.BookAuthor);
        AddIfGiven(fields, "Сторінка", message.Page);
        fields.Add(("Адреса для відповіді", reply ?? "не вказано"));
        fields.Add(("Номер", message.Id.ToString()));

        const string ReplyHint =
            "Щоб відповісти, просто натисніть «Відповісти»: лист піде на адресу відправника.";

        var plain = new StringBuilder()
            .Append("Нове повідомлення з ").Append(Brand.SiteName).Append("\n\n");

        foreach (var (name, value) in fields)
        {
            plain.Append(name).Append(": ").Append(value).Append('\n');
        }

        if (message.Message is not null)
        {
            plain.Append('\n').Append(message.Message).Append('\n');
        }

        if (reply is not null)
        {
            plain.Append('\n').Append(ReplyHint).Append('\n');
        }

        var html = new StringBuilder()
            .Append("<p>Нове повідомлення з ").Append(WebUtility.HtmlEncode(Brand.SiteName)).Append("</p>\n<dl>\n");

        foreach (var (name, value) in fields)
        {
            html.Append("<dt>").Append(name).Append("</dt><dd>");

            if (name == "Адреса для відповіді" && reply is not null)
            {
                html.Append(ReplyLink(reply));
            }
            else
            {
                html.Append(WebUtility.HtmlEncode(value));
            }

            html.Append("</dd>\n");
        }

        html.Append("</dl>\n");

        if (message.Message is not null)
        {
            html.Append("<p>")
                .Append(WebUtility.HtmlEncode(message.Message).Replace("\n", "<br>"))
                .Append("</p>\n");
        }

        if (reply is not null)
        {
            html.Append("<p>").Append(ReplyHint).Append("</p>\n");
        }

        return new EmailMessage(
            recipient,
            Subject(message, label),
            plain.ToString(),
            html.ToString(),
            reply);
    }

    private static string Label(FeedbackKind kind) =>
        kind switch
        {
            FeedbackKind.Idea => "Ідея чи пропозиція",
            FeedbackKind.BookRequest => "Хочу цю книжку",
            FeedbackKind.Bug => "Повідомлення про помилку",
            _ => throw new ArgumentOutOfRangeException(nameof(kind)),
        };

    private static string Subject(FeedbackMessage message, string label)
    {
        var subject = $"{Brand.SiteName} · {label}";

        return message.Kind == FeedbackKind.BookRequest && message.BookTitle is { } title
            ? $"{subject}: {CutForSubject(title)}"
            : subject;
    }

    /// <summary>
    /// The one place visitor text is shortened, and only in the subject: the
    /// full title is in the body.
    /// </summary>
    private static string CutForSubject(string title)
    {
        if (title.Length <= SubjectTitleLimit)
        {
            return title;
        }

        var keep = SubjectTitleLimit - 1;

        // Never cut between the two halves of a surrogate pair.
        if (char.IsHighSurrogate(title[keep - 1]))
        {
            keep--;
        }

        return title[..keep] + "…";
    }

    private static void AddIfGiven(List<(string Label, string Value)> fields, string label, string? value)
    {
        if (value is not null)
        {
            fields.Add((label, value));
        }
    }

    /// <summary>The only link in the email: the reply address as a mailto.</summary>
    private static string ReplyLink(string reply)
    {
        var text = WebUtility.HtmlEncode(reply);

        return MailAddress.TryCreate(reply, out var address)
            ? $"<a href=\"mailto:{WebUtility.HtmlEncode(address.Address)}\">{text}</a>"
            : text;
    }
}
