namespace VoxLib.Api.Commands;

/// <summary>
/// Reads what the first command-line word asks for: a verb, or to serve.
/// <para>
/// Only the known verbs are verbs. Anything shaped like configuration
/// (<c>--key value</c>, <c>/key=value</c>, <c>key=value</c>) is left to the
/// configuration system and the server starts. A bare word that is neither is
/// a typo in the platform's release command, and starting a server for it would
/// hold the release until its timeout; it is refused instead.
/// </para>
/// </summary>
public static class CommandLine
{
    public enum Kind
    {
        Serve,
        Release,
        UploadRecordings,
        Unknown,
    }

    public const string Verbs = "release, upload-recordings";

    public static Kind Classify(string[] args) =>
        args is not [{ } first, ..] ? Kind.Serve
        : first == "release" ? Kind.Release
        : first == "upload-recordings" ? Kind.UploadRecordings
        : first.StartsWith('-') || first.StartsWith('/') || first.Contains('=') ? Kind.Serve
        : Kind.Unknown;
}
