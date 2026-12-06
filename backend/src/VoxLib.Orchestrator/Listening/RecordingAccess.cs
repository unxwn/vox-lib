using VoxLib.Model.Account;
using VoxLib.Model.Book;
using VoxLib.Model.Listening;
using VoxLib.Model.Storage;

namespace VoxLib.Orchestrator.Listening;

/// <summary>What asking for a chapter's recording came to.</summary>
public abstract record RecordingAccessOutcome
{
    private RecordingAccessOutcome()
    {
    }

    public sealed record Granted(RecordingGrant Grant) : RecordingAccessOutcome;

    /// <summary>Normally stopped earlier, by the endpoint's authorisation policy.</summary>
    public sealed record NotSignedIn : RecordingAccessOutcome;

    /// <summary>No listed book with that slug, or no chapter at that position.</summary>
    public sealed record NoSuchChapter : RecordingAccessOutcome;

    /// <summary>The book exists but is not recorded (all of it) yet.</summary>
    public sealed record NoRecording : RecordingAccessOutcome;

    /// <summary>Audio storage has no endpoint configured, so nothing can be signed.</summary>
    public sealed record Unavailable : RecordingAccessOutcome;
}

/// <summary>
/// Decides whether a listener may hear one chapter, and if so issues the short
/// address for exactly that chapter's recording (FR-014). Who may listen is the
/// book's rule, <see cref="Book.IsAudioAudibleBy"/>, asked rather than restated.
/// The address is never logged: its query string is the credential.
/// </summary>
public sealed class RecordingAccess(IBookRepository books, IAudioStorage storage)
{
    public async Task<RecordingAccessOutcome> GrantAsync(
        string slug,
        int chapterPosition,
        Listener listener,
        CancellationToken cancellationToken)
    {
        // Through the repository, which returns listed books only, so an
        // unpublished book is answered exactly as one that was never here.
        var book = await books.FindBySlugAsync(slug, cancellationToken);
        var chapter = book?.Chapters.FirstOrDefault(chapter => chapter.Position == chapterPosition);

        if (book is null || chapter is null)
        {
            return new RecordingAccessOutcome.NoSuchChapter();
        }

        if (!book.IsAudioAudibleBy(listener))
        {
            // The rule has said no; this only chooses which no to give.
            return book.HasRecording
                ? new RecordingAccessOutcome.NotSignedIn()
                : new RecordingAccessOutcome.NoRecording();
        }

        if (!storage.IsConfigured)
        {
            return new RecordingAccessOutcome.Unavailable();
        }

        // HasRecording, inside the rule above, guarantees every chapter a key.
        var url = storage.SignedUrl(chapter.RecordingKey!, RecordingGrant.Lifetime);

        return new RecordingAccessOutcome.Granted(new RecordingGrant(url, RecordingGrant.Lifetime));
    }
}
