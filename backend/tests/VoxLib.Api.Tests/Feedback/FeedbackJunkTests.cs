using System.Net;
using Microsoft.Extensions.Logging;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Feedback;

/// <summary>
/// FR-026: a submission that fills the hidden field is answered exactly as a real
/// one is and is neither stored nor sent, so a script learns nothing from the
/// answer and the owner never hears of it.
/// </summary>
[Collection(FeedbackCollection.Name)]
public class FeedbackJunkTests(FeedbackApiFixture fixture)
{
    private const string Dropped = "Dropped a feedback submission that filled the hidden field.";

    private static string Token() => Guid.NewGuid().ToString("N");

    private async Task<HttpResponseMessage> SendAsync(object payload) =>
        await AccountApiFixture.PostAsync(fixture.CreateSeparateBrowser(), "/api/feedback", payload);

    private int DroppedCount() =>
        fixture.Logs.Entries.Count(entry => entry.Message == Dropped);

    [Fact]
    public async Task A_valid_message_with_the_hidden_field_filled_is_answered_as_if_accepted_and_dropped()
    {
        var token = Token();
        var real = await SendAsync(new { kind = "idea", message = $"настоящее {token}" });
        var before = DroppedCount();

        var junk = await SendAsync(
            new { kind = "idea", message = $"спам {token}", extra = "http://spam.example" });

        Assert.Equal(HttpStatusCode.Accepted, junk.StatusCode);
        Assert.Equal(await real.Content.ReadAsStringAsync(), await junk.Content.ReadAsStringAsync());
        Assert.Equal(string.Empty, await junk.Content.ReadAsStringAsync());
        AssertSameHeaders(real, junk);

        Assert.Single(await fixture.StoredAsync(), row => $"{row.Message}".Contains(token));
        Assert.Single(fixture.Email.Sent, mail => mail.PlainTextBody.Contains(token));
        Assert.Equal(before + 1, DroppedCount());
    }

    /// <summary>
    /// Judged before validation. Otherwise a script could tell a junk submission
    /// from a good one by sending an invalid form and watching for the 400.
    /// </summary>
    [Fact]
    public async Task An_invalid_message_with_the_hidden_field_filled_is_answered_with_202_too()
    {
        var stored = (await fixture.StoredAsync()).Count;
        var sent = fixture.Email.Sent.Count;

        var junk = await SendAsync(new { kind = "nonsense", message = "", extra = "x" });

        Assert.Equal(HttpStatusCode.Accepted, junk.StatusCode);
        Assert.Equal(string.Empty, await junk.Content.ReadAsStringAsync());
        Assert.Equal(stored, (await fixture.StoredAsync()).Count);
        Assert.Equal(sent, fixture.Email.Sent.Count);
    }

    [Fact]
    public async Task The_log_line_says_a_submission_was_dropped_and_carries_none_of_it()
    {
        var token = Token();
        var before = DroppedCount();

        await SendAsync(
            new
            {
                kind = "idea",
                message = $"приватне {token}",
                replyEmail = $"{token}@example.com",
                extra = $"bot-{token}",
            });

        Assert.Equal(before + 1, DroppedCount());

        var entry = fixture.Logs.Entries.Last(entry => entry.Message == Dropped);
        Assert.Equal(LogLevel.Information, entry.Level);
        Assert.DoesNotContain(
            fixture.Logs.Entries,
            logged => logged.Message.Contains(token, StringComparison.Ordinal));
    }

    [Fact]
    public async Task A_hidden_field_of_only_spaces_is_empty_and_the_message_is_accepted()
    {
        var token = Token();

        var response = await SendAsync(new { kind = "idea", message = token, extra = "   " });

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        Assert.Single(await fixture.StoredAsync(), row => row.Message == token);
        Assert.Single(fixture.Email.Sent, mail => mail.PlainTextBody.Contains(token));
    }

    private static void AssertSameHeaders(HttpResponseMessage expected, HttpResponseMessage actual)
    {
        static Dictionary<string, string> Of(HttpResponseMessage response) =>
            response.Headers
                .Concat(response.Content.Headers)
                .Where(header => header.Key is "Cache-Control" or "X-Robots-Tag" or "Content-Length" or "Content-Type")
                .ToDictionary(header => header.Key, header => string.Join(",", header.Value));

        Assert.Equal(Of(expected), Of(actual));
    }
}
