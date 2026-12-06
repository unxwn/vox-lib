using VoxLib.Model.Account;
using VoxLib.Model.Book;
using VoxLib.Model.Listening;

namespace VoxLib.Orchestrator.Listening;

/// <summary>
/// A listening position as the wire names it: the chapter by its one-based
/// position in the book, not by its identity.
/// </summary>
public sealed record PositionInBook(
    int ChapterPosition,
    TimeSpan Offset,
    bool IsFinished,
    DateTimeOffset UpdatedAt);

/// <summary>What reporting a position came to.</summary>
public abstract record PositionReportOutcome
{
    private PositionReportOutcome()
    {
    }

    /// <summary>Stored, or superseded by a more recent one. The caller cannot act on the difference.</summary>
    public sealed record Accepted : PositionReportOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : PositionReportOutcome;

    /// <summary>No listed book with that slug, or none with a recording to listen to.</summary>
    public sealed record NoSuchBook : PositionReportOutcome;

    /// <summary>The book has no chapter at that position.</summary>
    public sealed record NoSuchChapter : PositionReportOutcome;

    /// <summary>
    /// Finished at a chapter that is not the book's last. Only the last chapter
    /// ending finishes a book (FR-026).
    /// </summary>
    public sealed record FinishedBeforeLastChapter : PositionReportOutcome;
}

/// <summary>
/// Reads and records where a listener has got to in a book. The rules around the
/// store live here: only a listed book with a recording has a position, the
/// chapter must be one of that book's, only its last chapter can finish it, and
/// the reported time is capped by
/// <see cref="ListeningPosition.Record"/>. The account is always the listener's
/// own, taken from the session (FR-027).
/// </summary>
public sealed class ListeningProgress(
    IBookRepository books,
    IListeningPositionStore positions,
    TimeProvider clock)
{
    /// <summary>
    /// The listener's position in the book, or null when there is none to offer:
    /// nobody signed in, no listed book with that slug, a book with no recording,
    /// nothing saved, or a saved chapter the book no longer lists.
    /// </summary>
    public async Task<PositionInBook?> ReadAsync(
        Listener listener,
        string slug,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return null;
        }

        // Through the repository, which returns listed books only, so a
        // position in an unpublished book is hidden rather than offered. So is
        // one in a book that has lost its recording: there is nothing to continue.
        var book = await books.FindBySlugAsync(slug, cancellationToken);

        if (book is null || !book.HasRecording)
        {
            return null;
        }

        var position = await positions.FindAsync(accountId, book.Id, cancellationToken);
        var chapter = position is null
            ? null
            : book.Chapters.FirstOrDefault(chapter => chapter.Id == position.ChapterId);

        return position is null || chapter is null
            ? null
            : new PositionInBook(
                chapter.Position,
                position.Offset,
                position.IsFinished,
                position.UpdatedAt);
    }

    public async Task<PositionReportOutcome> RecordAsync(
        Listener listener,
        string slug,
        int chapterPosition,
        TimeSpan offset,
        bool isFinished,
        DateTimeOffset reportedAt,
        CancellationToken cancellationToken)
    {
        if (listener.AccountId is not { } accountId)
        {
            return new PositionReportOutcome.NotSignedIn();
        }

        var book = await books.FindBySlugAsync(slug, cancellationToken);

        // Nobody can have listened to a book with no recording, so a position
        // in one is not stored.
        if (book is null || !book.HasRecording)
        {
            return new PositionReportOutcome.NoSuchBook();
        }

        var chapter = book.Chapters.FirstOrDefault(chapter => chapter.Position == chapterPosition);

        if (chapter is null)
        {
            return new PositionReportOutcome.NoSuchChapter();
        }

        if (isFinished && chapter.Position != book.Chapters.Max(static chapter => chapter.Position))
        {
            return new PositionReportOutcome.FinishedBeforeLastChapter();
        }

        var position = ListeningPosition.Record(
            accountId,
            book.Id,
            chapter.Id,
            offset,
            isFinished,
            reportedAt,
            clock.GetUtcNow());

        await positions.SaveIfNewerAsync(position, cancellationToken);

        return new PositionReportOutcome.Accepted();
    }
}
