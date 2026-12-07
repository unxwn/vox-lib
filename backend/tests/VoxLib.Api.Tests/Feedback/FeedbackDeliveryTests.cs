using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Feedback;
using VoxLib.Model.Feedback;

namespace VoxLib.Api.Tests.Feedback;

/// <summary>
/// US3: a message survives a mail outage. The visitor is answered the same
/// whatever the provider is doing, the owner gets exactly one email once it is
/// back, and a message that cannot be sent is flagged and kept.
/// </summary>
[Collection(FlakyMailFeedbackCollection.Name)]
public class FeedbackDeliveryTests(FlakyMailFeedbackFixture fixture) : IAsyncLifetime
{
    private const string Reply = "outage-reader@example.com";

    public Task InitializeAsync() => fixture.ResetAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    private static string Token() => Guid.NewGuid().ToString("N");

    private async Task<FeedbackMessageDao> SendOneAsync(string token)
    {
        var response = await AccountApiFixture.PostAsync(
            fixture.CreateSeparateBrowser(),
            "/api/feedback",
            new { kind = "idea", message = $"під час збою {token}", replyEmail = Reply });

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);

        return Assert.Single(await fixture.StoredAsync());
    }

    private Task<FeedbackMessageDao> ReloadAsync(Guid id) =>
        fixture.ReadAsync(database => database.FeedbackMessages
            .AsNoTracking()
            .SingleAsync(row => row.Id == id));

    [Fact]
    public async Task With_the_provider_down_the_visitor_is_answered_and_the_message_waits()
    {
        var row = await SendOneAsync(Token());

        Assert.Equal(DeliveryState.Pending, row.DeliveryState);
        Assert.Equal(1, row.DeliveryAttempts);
        Assert.Null(row.SentAt);
        Assert.Empty(fixture.Sender.Sent);

        var wait = row.NextAttemptAt!.Value - DateTimeOffset.UtcNow;
        Assert.InRange(wait, TimeSpan.FromMinutes(4), TimeSpan.FromMinutes(5.1));
    }

    [Fact]
    public async Task Once_the_provider_is_back_one_pass_sends_exactly_one_email()
    {
        var token = Token();
        var row = await SendOneAsync(token);

        fixture.Sender.Works = true;
        await fixture.MakeDueAsync(row.Id);
        await fixture.DeliverAsync(delivery => delivery.DeliverDueAsync(CancellationToken.None));

        var mail = Assert.Single(fixture.Sender.Sent);
        Assert.Contains(token, mail.PlainTextBody);

        var after = await ReloadAsync(row.Id);
        Assert.Equal(DeliveryState.Sent, after.DeliveryState);
        Assert.Equal(2, after.DeliveryAttempts);
        Assert.NotNull(after.SentAt);
        Assert.Null(after.NextAttemptAt);

        // FR-017: a sent message is not sent again.
        await fixture.DeliverAsync(delivery => delivery.DeliverDueAsync(CancellationToken.None));

        Assert.Single(fixture.Sender.Sent);
    }

    [Fact]
    public async Task A_message_whose_lease_has_not_ended_is_not_claimed()
    {
        var row = await SendOneAsync(Token());

        fixture.Sender.Works = true;
        await fixture.DeliverAsync(delivery => delivery.DeliverDueAsync(CancellationToken.None));

        Assert.Empty(fixture.Sender.Sent);
        Assert.Equal(DeliveryState.Pending, (await ReloadAsync(row.Id)).DeliveryState);
    }

    [Fact]
    public async Task Concurrent_passes_send_one_email_between_them()
    {
        var row = await SendOneAsync(Token());

        fixture.Sender.Works = true;
        await fixture.MakeDueAsync(row.Id);

        await Task.WhenAll(
            Enumerable.Range(0, 6).Select(_ =>
                fixture.DeliverAsync(delivery => delivery.DeliverDueAsync(CancellationToken.None))));

        Assert.Single(fixture.Sender.Sent);
        Assert.Equal(DeliveryState.Sent, (await ReloadAsync(row.Id)).DeliveryState);
    }

    /// <summary>
    /// A pass whose lease ran out while it was still sending: another instance
    /// claimed the message and sent it, and the first one's late failure must
    /// not turn it back into a pending one.
    /// </summary>
    [Fact]
    public async Task A_late_write_from_a_lost_claim_changes_nothing()
    {
        var row = await SendOneAsync(Token());
        await fixture.MakeDueAsync(row.Id);

        await using var first = fixture.Services.CreateAsyncScope();
        await using var second = fixture.Services.CreateAsyncScope();
        var firstStore = first.ServiceProvider.GetRequiredService<IFeedbackStore>();
        var secondStore = second.ServiceProvider.GetRequiredService<IFeedbackStore>();

        var slow = Assert.Single(await firstStore.ClaimDueAsync(
            DateTimeOffset.UtcNow, DeliverySchedule.Lease, DeliverySchedule.BatchSize, CancellationToken.None));
        var slowClaim = slow.NextAttemptAt;

        // The lease ran out, and somebody else took the message and sent it.
        await fixture.MakeDueAsync(row.Id);
        var quick = Assert.Single(await secondStore.ClaimDueAsync(
            DateTimeOffset.UtcNow, DeliverySchedule.Lease, DeliverySchedule.BatchSize, CancellationToken.None));
        var quickClaim = quick.NextAttemptAt;
        quick.RecordAttempt(true, DateTimeOffset.UtcNow);
        Assert.True(await secondStore.SaveDeliveryAsync(quick, quickClaim, CancellationToken.None));

        slow.RecordAttempt(false, DateTimeOffset.UtcNow);
        Assert.False(await firstStore.SaveDeliveryAsync(slow, slowClaim, CancellationToken.None));

        var after = await ReloadAsync(row.Id);
        Assert.Equal(DeliveryState.Sent, after.DeliveryState);
        Assert.Null(after.NextAttemptAt);
    }

    [Fact]
    public async Task Six_failures_leave_the_message_undelivered_with_an_error_and_no_visitor_text_in_the_logs()
    {
        var token = Token();
        var row = await SendOneAsync(token);

        // The request made the first attempt.
        for (var pass = 1; pass < DeliverySchedule.MaxAttempts; pass++)
        {
            await fixture.MakeDueAsync(row.Id);
            await fixture.DeliverAsync(delivery => delivery.DeliverDueAsync(CancellationToken.None));
        }

        var after = await ReloadAsync(row.Id);
        Assert.Equal(DeliveryState.Undelivered, after.DeliveryState);
        Assert.Equal(DeliverySchedule.MaxAttempts, after.DeliveryAttempts);
        Assert.Null(after.NextAttemptAt);
        Assert.Equal($"під час збою {token}", after.Message);

        var errors = fixture.Logs.Entries
            .Where(entry => entry.Level == LogLevel.Error
                && entry.Message.Contains(row.Id.ToString(), StringComparison.Ordinal))
            .ToList();
        Assert.Single(errors);

        // An undelivered message is not claimed again.
        fixture.Sender.Works = true;
        await fixture.DeliverAsync(delivery => delivery.DeliverDueAsync(CancellationToken.None));
        Assert.Empty(fixture.Sender.Sent);

        // FR-018: nothing the visitor wrote, and no address, in any line the
        // application logged about this message, including an exception's text.
        foreach (var entry in fixture.Logs.Entries.Where(entry =>
            entry.Message.Contains(row.Id.ToString(), StringComparison.Ordinal)))
        {
            Assert.DoesNotContain(token, entry.Message);
            Assert.DoesNotContain(Reply, entry.Message);
            Assert.DoesNotContain(FeedbackApiFixture.Recipient, entry.Message);
            Assert.Null(entry.Exception);
        }
    }
}

/// <summary>FR-019: with nowhere to send, messages are kept and nothing is lost or spun on.</summary>
[Collection(UnconfiguredRecipientCollection.Name)]
public class FeedbackUnconfiguredRecipientTests(UnconfiguredRecipientFixture fixture)
{
    [Fact]
    public async Task Messages_are_accepted_and_stay_pending_with_no_attempt_counted()
    {
        var response = await AccountApiFixture.PostAsync(
            fixture.CreateSeparateBrowser(),
            "/api/feedback",
            new { kind = "idea", message = "ніхто не отримає" });

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);

        var row = Assert.Single(await fixture.StoredAsync());
        Assert.Equal(DeliveryState.Pending, row.DeliveryState);
        Assert.Equal(0, row.DeliveryAttempts);
        Assert.Empty(fixture.Email.Sent);

        // A pass makes no attempt either, and the message waits for the next one.
        await fixture.MakeDueAsync(row.Id);
        await fixture.DeliverAsync(delivery => delivery.DeliverDueAsync(CancellationToken.None));

        var after = Assert.Single(await fixture.StoredAsync());
        Assert.Equal(0, after.DeliveryAttempts);
        Assert.Equal(DeliveryState.Pending, after.DeliveryState);
        Assert.Empty(fixture.Email.Sent);

        // One warning about the message, when it was taken in, and none from
        // the passes after: the worker does not repeat it every few minutes.
        Assert.Single(
            fixture.Logs.Entries,
            entry => entry.Level == LogLevel.Warning
                && entry.Message.Contains(row.Id.ToString(), StringComparison.Ordinal));
        Assert.Contains(
            fixture.Logs.Entries,
            entry => entry.Level == LogLevel.Warning
                && entry.Message.Contains("Feedback:Recipient is not configured", StringComparison.Ordinal));
    }
}
