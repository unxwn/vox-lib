using System.Collections.Concurrent;
using Microsoft.Extensions.Logging;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>One log line as the application wrote it.</summary>
public sealed record LogEntry(
    string Category,
    LogLevel Level,
    string Message,
    Exception? Exception);

/// <summary>
/// Keeps every log entry, so a test can assert what was logged and, as often,
/// what was not: no visitor text may reach a log line (FR-018, research R9).
/// </summary>
public sealed class CapturingLoggerProvider : ILoggerProvider
{
    private readonly ConcurrentQueue<LogEntry> _entries = new();

    public IReadOnlyCollection<LogEntry> Entries => _entries;

    public ILogger CreateLogger(string categoryName) => new Capture(categoryName, _entries);

    public void Dispose()
    {
    }

    private sealed class Capture(string category, ConcurrentQueue<LogEntry> entries) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter) =>
            entries.Enqueue(new LogEntry(category, logLevel, formatter(state, exception), exception));
    }
}
