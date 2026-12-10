namespace VoxLib.Api.Hosting;

/// <summary>
/// The application declines to run, and says why. <c>Program.cs</c> turns it
/// into the exit code, so the platform's release step and a person reading the
/// log both see the cause rather than a stack trace.
/// <para>
/// Codes: 2 for configuration, 3 for the database schema. They are the same
/// numbers the <c>release</c> verb uses (contracts/commands.md).
/// </para>
/// </summary>
public sealed class StartupRefused(int exitCode, string reason) : Exception(reason)
{
    public int ExitCode { get; } = exitCode;
}
