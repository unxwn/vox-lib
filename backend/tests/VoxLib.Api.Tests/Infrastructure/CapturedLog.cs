using System.Collections.Concurrent;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// Keeps every line the application logs, as text, so a test can say what was
/// and was not written. Nothing here formats like the console does; the message
/// is what a person would read, and the exception is appended.
/// </summary>
public sealed partial class CapturedLog : ILoggerProvider
{
    private readonly ConcurrentQueue<string> _lines = new();

    public IReadOnlyCollection<string> Lines => _lines;

    public string Text => string.Join(Environment.NewLine, _lines);

    /// <summary>The exit code a refusal to start logged, or null when none was.</summary>
    public int? ExitCode =>
        ExitCodePattern().Match(Text) is { Success: true } match
            ? int.Parse(match.Groups[1].Value)
            : null;

    public ILogger CreateLogger(string categoryName) => new Capture(this, categoryName);

    public void Dispose()
    {
    }

    [GeneratedRegex(@"Refusing to start, exit code (\d+)")]
    private static partial Regex ExitCodePattern();

    private sealed class Capture(CapturedLog owner, string category) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            var line = $"{logLevel} {category}: {formatter(state, exception)}";

            owner._lines.Enqueue(exception is null ? line : $"{line} {exception.Message}");
        }
    }
}
