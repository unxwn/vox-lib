using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using VoxLib.Dal.Feedback;
using VoxLib.Orchestrator.Feedback;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// The application with a feedback recipient, no background worker, and the
/// feedback limit out of the way.
/// <para>
/// The worker is off so that no timer runs during a test: a test that asserts a
/// message is still pending would otherwise race a tick. A test of delivery
/// drives one pass itself.
/// </para>
/// </summary>
public class FeedbackApiFixture : AccountApiFixture
{
    public const string Recipient = "owner@feedback.test";

    public CapturingLoggerProvider Logs { get; } = new();

    protected override void ConfigureHost(IWebHostBuilder builder)
    {
        base.ConfigureHost(builder);

        builder.UseSetting("Feedback:Recipient", Recipient);
        builder.UseSetting("Feedback:DeliveryWorker:Enabled", "false");
        builder.UseSetting("RateLimit:FeedbackPerClientWindow", "100000");

        builder.ConfigureLogging(logging => logging.AddProvider(Logs));
    }

    /// <summary>
    /// Runs something against <see cref="FeedbackDelivery"/> in a scope of its
    /// own, as one pass of the worker would, without the timer.
    /// </summary>
    public async Task DeliverAsync(Func<FeedbackDelivery, Task> pass)
    {
        await using var scope = Services.CreateAsyncScope();

        await pass(scope.ServiceProvider.GetRequiredService<FeedbackDelivery>());
    }

    /// <summary>Makes one stored message due now, as if its wait had passed.</summary>
    public Task MakeDueAsync(Guid id) =>
        ReadAsync(database => database.FeedbackMessages
            .Where(row => row.Id == id)
            .ExecuteUpdateAsync(set => set.SetProperty(
                row => row.NextAttemptAt,
                DateTimeOffset.UtcNow.AddMinutes(-1))));

    /// <summary>Every stored message, oldest first.</summary>
    public Task<List<FeedbackMessageDao>> StoredAsync() =>
        ReadAsync(database => database.FeedbackMessages
            .AsNoTracking()
            .OrderBy(message => message.ReceivedAt)
            .ToListAsync());
}

[CollectionDefinition(Name)]
public sealed class FeedbackCollection : ICollectionFixture<FeedbackApiFixture>
{
    public const string Name = "feedback";
}
