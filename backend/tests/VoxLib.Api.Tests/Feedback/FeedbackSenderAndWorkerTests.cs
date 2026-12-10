using System.Net;
using System.Net.Sockets;
using System.Text;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using VoxLib.Api.Feedback;
using VoxLib.Model.Feedback;
using VoxLib.Model.Messaging;
using VoxLib.Orchestrator.Feedback;
using VoxLib.Platform.Email;

namespace VoxLib.Api.Tests.Feedback;

/// <summary>
/// The two edges of delivery that no endpoint test reaches: what the SMTP
/// sender reports once the server has taken the message, and what the worker
/// does when the host stops it.
/// </summary>
public class FeedbackSenderAndWorkerTests
{
    /// <summary>
    /// A server that takes a message, answers 250 to the end of DATA, and never
    /// answers QUIT, as a provider that is slow to say goodbye would.
    /// </summary>
    private static async Task ServeAsync(TcpListener listener, CancellationToken stop)
    {
        using var client = await listener.AcceptTcpClientAsync(stop);
        using var stream = client.GetStream();
        using var reader = new StreamReader(stream, Encoding.ASCII);
        using var writer = new StreamWriter(stream, Encoding.ASCII) { NewLine = "\r\n", AutoFlush = true };

        await writer.WriteLineAsync("220 test ESMTP");
        var inData = false;

        while (await reader.ReadLineAsync(stop) is { } line)
        {
            if (inData)
            {
                if (line == ".")
                {
                    inData = false;
                    await writer.WriteLineAsync("250 queued");
                }
            }
            else if (line.StartsWith("DATA", StringComparison.OrdinalIgnoreCase))
            {
                inData = true;
                await writer.WriteLineAsync("354 go on");
            }
            else if (line.StartsWith("QUIT", StringComparison.OrdinalIgnoreCase))
            {
                await Task.Delay(Timeout.Infinite, stop);
            }
            else
            {
                await writer.WriteLineAsync("250 ok");
            }
        }
    }

    [Fact]
    public async Task A_slow_goodbye_after_the_server_took_the_message_is_not_a_failure()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        using var stop = new CancellationTokenSource();
        var server = ServeAsync(listener, stop.Token);

        try
        {
            var sender = new SmtpEmailSender(Options.Create(new SmtpOptions
            {
                Host = "127.0.0.1",
                Port = ((IPEndPoint)listener.LocalEndpoint).Port,
                UseStartTls = false,
                FromAddress = "from@vox.test",
            }));

            // The attempt's budget runs out while the QUIT is still unanswered.
            using var budget = new CancellationTokenSource(TimeSpan.FromSeconds(1));

            await sender.SendAsync(
                new EmailMessage("owner@vox.test", "Тема", "текст", "<p>текст</p>"),
                budget.Token);
        }
        finally
        {
            await stop.CancelAsync();
            listener.Stop();
            await server.ContinueWith(_ => { });
        }
    }

    [Fact]
    public async Task A_failure_that_is_not_a_cancellation_does_not_fault_the_worker_on_shutdown()
    {
        var store = new CancelledCommandStore();
        var services = new ServiceCollection()
            .AddSingleton<IFeedbackStore>(store)
            .AddSingleton<FeedbackMail>()
            .AddSingleton<IEmailSender>(new SwitchableEmailSenderStub())
            .AddSingleton(new FeedbackRecipient("owner@feedback.test"))
            .AddSingleton(TimeProvider.System)
            .AddLogging()
            .AddScoped<FeedbackDelivery>()
            .BuildServiceProvider();

        var worker = new FeedbackDeliveryWorker(
            services.GetRequiredService<IServiceScopeFactory>(),
            new ImmediateTimeProvider(),
            NullLogger<FeedbackDeliveryWorker>.Instance);

        await worker.StartAsync(CancellationToken.None);
        await store.Claiming.Task.WaitAsync(TimeSpan.FromSeconds(10));
        await worker.StopAsync(CancellationToken.None);

        Assert.False(worker.ExecuteTask!.IsFaulted);
    }

    [Fact]
    public async Task A_pass_happens_at_start_without_the_clock_advancing()
    {
        var store = new CancelledCommandStore();
        var services = new ServiceCollection()
            .AddSingleton<IFeedbackStore>(store)
            .AddSingleton<FeedbackMail>()
            .AddSingleton<IEmailSender>(new SwitchableEmailSenderStub())
            .AddSingleton(new FeedbackRecipient("owner@feedback.test"))
            .AddSingleton(TimeProvider.System)
            .AddLogging()
            .AddScoped<FeedbackDelivery>()
            .BuildServiceProvider();

        var worker = new FeedbackDeliveryWorker(
            services.GetRequiredService<IServiceScopeFactory>(),
            new StoppedTimeProvider(),
            NullLogger<FeedbackDeliveryWorker>.Instance);

        await worker.StartAsync(CancellationToken.None);

        try
        {
            // The timer never fires, so only a pass ahead of the first wait can claim.
            await store.Claiming.Task.WaitAsync(TimeSpan.FromSeconds(10));
        }
        finally
        {
            await worker.StopAsync(CancellationToken.None);
        }
    }

    /// <summary>Fails the way Npgsql does when its command is cancelled: with something else.</summary>
    private sealed class CancelledCommandStore : IFeedbackStore
    {
        public TaskCompletionSource Claiming { get; } = new();

        public async Task<IReadOnlyList<FeedbackMessage>> ClaimDueAsync(
            DateTimeOffset now,
            TimeSpan lease,
            int batchSize,
            CancellationToken cancellationToken)
        {
            Claiming.TrySetResult();

            try
            {
                await Task.Delay(Timeout.Infinite, cancellationToken);
            }
            catch (OperationCanceledException)
            {
                throw new InvalidOperationException("The command was cancelled.");
            }

            return [];
        }

        public Task AddAsync(FeedbackMessage message, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<bool> SaveDeliveryAsync(
            FeedbackMessage message,
            DateTimeOffset? claimedUntil,
            CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<int> DeleteReceivedBeforeAsync(
            DateTimeOffset cutoff,
            CancellationToken cancellationToken) =>
            throw new NotSupportedException();
    }

    private sealed class SwitchableEmailSenderStub : IEmailSender
    {
        public Task SendAsync(EmailMessage message, CancellationToken cancellationToken) =>
            throw new NotSupportedException();
    }

    /// <summary>A clock whose timers fire once, at once, so the worker's first tick needs no minute.</summary>
    private sealed class ImmediateTimeProvider : TimeProvider
    {
        public override ITimer CreateTimer(
            TimerCallback callback,
            object? state,
            TimeSpan dueTime,
            TimeSpan period)
        {
            var timer = new ImmediateTimer();
            ThreadPool.QueueUserWorkItem(_ => callback(state));
            return timer;
        }

        private sealed class ImmediateTimer : ITimer
        {
            public bool Change(TimeSpan dueTime, TimeSpan period) => true;

            public void Dispose()
            {
            }

            public ValueTask DisposeAsync() => ValueTask.CompletedTask;
        }
    }

    /// <summary>A clock that never moves: its timers are created and never fire.</summary>
    private sealed class StoppedTimeProvider : TimeProvider
    {
        public override ITimer CreateTimer(
            TimerCallback callback,
            object? state,
            TimeSpan dueTime,
            TimeSpan period) => new StoppedTimer();

        private sealed class StoppedTimer : ITimer
        {
            public bool Change(TimeSpan dueTime, TimeSpan period) => true;

            public void Dispose()
            {
            }

            public ValueTask DisposeAsync() => ValueTask.CompletedTask;
        }
    }
}
