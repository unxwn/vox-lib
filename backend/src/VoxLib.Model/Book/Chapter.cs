namespace VoxLib.Model.Book;

/// <summary>
/// One part of a book, and one recording.
/// <para>
/// <see cref="RecordingKey"/> is where that recording is kept, and it never
/// leaves the server: no catalogue response carries it, and a listener only ever
/// receives a short-lived signed address built from it (FR-011).
/// </para>
/// </summary>
public sealed class Chapter
{
    public required Guid Id { get; init; }

    /// <summary>The owning book. A chapter belongs to exactly one.</summary>
    public required Guid BookId { get; init; }

    public required string Title { get; init; }

    /// <summary>Starts at 1 and is unique within a book.</summary>
    public required int Position { get; init; }

    public required TimeSpan RunningTime { get; init; }

    /// <summary>
    /// The recording's object key in audio storage: opaque, never parsed, and
    /// unique across chapters. Null until the chapter has been recorded.
    /// </summary>
    public string? RecordingKey { get; init; }
}
