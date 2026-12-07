using System.Collections.Concurrent;
using VoxLib.Model.Messaging;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// A mail provider that fails until a test says it is back, and records what it
/// then sent. Its failure message carries the addresses on purpose: a log line
/// that repeated it would leak them, which is what the delivery tests look for.
/// </summary>
public sealed class SwitchableEmailSender : IEmailSender
{
    private readonly ConcurrentQueue<EmailMessage> _sent = new();

    public volatile bool Works;

    public IReadOnlyCollection<EmailMessage> Sent => _sent;

    public void Clear() => _sent.Clear();

    public Task SendAsync(EmailMessage message, CancellationToken cancellationToken)
    {
        if (!Works)
        {
            throw new InvalidOperationException(
                $"The mail provider is unavailable (to {message.To}, reply {message.ReplyTo}).");
        }

        _sent.Enqueue(message);
        return Task.CompletedTask;
    }
}
