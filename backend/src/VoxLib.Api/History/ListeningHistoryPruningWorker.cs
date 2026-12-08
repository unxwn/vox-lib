using VoxLib.Orchestrator.History;

namespace VoxLib.Api.History;

/// <summary>
/// Once an hour: deletes the history that has outlived the retention period
/// (012 FR-015, research R8). Reads already hide it, so the pass is housekeeping
/// and an hour's lateness changes nothing anyone sees.
/// <para>
/// A pass that throws is logged and the loop carries on, as the feedback
/// worker's does, so one bad hour never stops pruning for good.
/// </para>
/// </summary>
public sealed class ListeningHistoryPruningWorker(
    IServiceScopeFactory scopes,
    TimeProvider clock,
    ILogger<ListeningHistoryPruningWorker> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromHours(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval, clock);

        try
        {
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
            var history = scope.ServiceProvider.GetRequiredService<ListeningHistory>();

            await history.ForgetExpiredAsync(cancellationToken);
        }
        catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogError(
                "A listening history pruning pass failed ({FailureType}); it is tried again on the next tick.",
                exception.GetType().Name);
        }
    }
}
