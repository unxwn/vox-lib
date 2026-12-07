using Microsoft.Extensions.DependencyInjection;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Feedback;
using VoxLib.Model.Feedback;

namespace VoxLib.Api.Tests.Feedback;

/// <summary>FR-022, SC-007: nothing a visitor wrote outlives the retention period, whatever its state.</summary>
[Collection(FeedbackCollection.Name)]
public class FeedbackRetentionTests(FeedbackApiFixture fixture)
{
    private static FeedbackMessageDao Row(DeliveryState state, DateTimeOffset receivedAt) =>
        new()
        {
            Id = Guid.NewGuid(),
            Kind = FeedbackKind.Idea,
            Message = "стара думка",
            ReceivedAt = receivedAt,
            DeliveryState = state,
            DeliveryAttempts = state == DeliveryState.Pending ? 1 : 2,
            NextAttemptAt = state == DeliveryState.Pending ? receivedAt.AddMinutes(5) : null,
            SentAt = state == DeliveryState.Sent ? receivedAt : null,
        };

    [Fact]
    public async Task Messages_past_ninety_days_are_deleted_in_every_state_and_younger_ones_kept()
    {
        var now = DateTimeOffset.UtcNow;
        var expired = new[]
        {
            Row(DeliveryState.Pending, now - DeliverySchedule.RetentionPeriod - TimeSpan.FromMinutes(1)),
            Row(DeliveryState.Sent, now - DeliverySchedule.RetentionPeriod - TimeSpan.FromMinutes(1)),
            Row(DeliveryState.Undelivered, now - DeliverySchedule.RetentionPeriod - TimeSpan.FromMinutes(1)),
        };
        var kept = Row(DeliveryState.Sent, now.AddDays(-89));

        await fixture.ReadAsync(async database =>
        {
            database.FeedbackMessages.AddRange(expired);
            database.FeedbackMessages.Add(kept);
            return await database.SaveChangesAsync();
        });

        await fixture.DeliverAsync(delivery => delivery.ForgetExpiredAsync(CancellationToken.None));

        var left = (await fixture.StoredAsync()).Select(row => row.Id).ToList();

        Assert.Contains(kept.Id, left);
        Assert.All(expired, row => Assert.DoesNotContain(row.Id, left));
    }

    [Fact]
    public async Task A_message_exactly_as_old_as_the_cutoff_is_kept()
    {
        var cutoff = DateTimeOffset.FromUnixTimeMilliseconds(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
        var edge = Row(DeliveryState.Sent, cutoff);

        await fixture.ReadAsync(async database =>
        {
            database.FeedbackMessages.Add(edge);
            return await database.SaveChangesAsync();
        });

        await using var scope = fixture.Services.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<IFeedbackStore>();

        await store.DeleteReceivedBeforeAsync(cutoff, CancellationToken.None);

        Assert.Contains(edge.Id, (await fixture.StoredAsync()).Select(row => row.Id));
    }
}
