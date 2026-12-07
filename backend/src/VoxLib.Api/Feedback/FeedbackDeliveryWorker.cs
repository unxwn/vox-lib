using VoxLib.Orchestrator.Feedback;

namespace VoxLib.Api.Feedback;

/// <summary>
/// At start and then once a minute: makes the attempts that have come due, then deletes what has
/// outlived the retention period. A timer over the table rather than a queue,
/// because the table already is the queue and survives a restart (research R1).
/// <para>
/// A tick that throws is logged and the loop carries on, so one bad minute
/// never stops delivery for good.
/// </para>
/// </summary>
public sealed class FeedbackDeliveryWorker(
    IServiceScopeFactory scopes,
    TimeProvider clock,
    ILogger<FeedbackDeliveryWorker> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval, clock);

        try
        {
            // One pass before the first wait, so a machine that wakes for a few
            // minutes does its work in them rather than after the first minute.
            await RunOnceAsync(stoppingToken);

            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                await RunOnceAsync(stoppingToken);
            }
        }
        catch (Exception) when (stoppingToken.IsCancellationRequested)
        {
            // The host is stopping. Not only an OperationCanceledException: a
            // database driver reports a cancelled command in its own type, and
            // that must not be logged as the service having failed.
        }
    }

    private async Task RunOnceAsync(CancellationToken cancellationToken)
    {
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            var delivery = scope.ServiceProvider.GetRequiredService<FeedbackDelivery>();

            await delivery.DeliverDueAsync(cancellationToken);
            await delivery.ForgetExpiredAsync(cancellationToken);
        }
        catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogError(
                "A feedback delivery pass failed ({FailureType}); it is tried again on the next tick.",
                exception.GetType().Name);
        }
    }
}
