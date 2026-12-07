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
}
