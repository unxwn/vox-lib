using VoxLib.Model.Account;

namespace VoxLib.Model.Book;

/// <summary>
/// An audiobook in the catalogue. The rules that decide what a reader may see
/// live here rather than in a service, so no caller can leak an unpublished book
/// by forgetting a filter.
/// </summary>
public sealed class Book
{
    /// <summary>
    /// The language a book's own metadata is written in, when nothing else says
    /// otherwise. FR-018 needs this so a screen reader picks the right voice.
    /// </summary>
    public const string DefaultLanguage = "uk";

    /// <summary>Identity. Never appears in an address.</summary>
    public required Guid Id { get; init; }

    /// <summary>
    /// Unique, lowercase and address-safe. This is what carries the title into
    /// search results, and it is stored rather than derived so that correcting a
    /// title later does not break every existing link.
    /// </summary>
    public required string Slug { get; init; }

    /// <summary>Sorted under Ukrainian collation, per FR-015.</summary>
    public required string Title { get; init; }

    /// <summary>Optional. A published book may have none.</summary>
    public string? Description { get; init; }

    /// <summary>
    /// The stem a set of prepared cover objects share, not a URL and not a path:
    /// storing an address would bake one provider into the database and make
    /// changing provider a data migration, which FR-043 forbids. The full
    /// addresses are composed at the edge from configuration.
    /// <para>Optional. Absent means the placeholder is shown, per FR-046.</para>
    /// </summary>
    public string? CoverKey { get; init; }

    /// <summary>
    /// The озвучувач, a name rather than a file reference. Optional: a book with
    /// none shows none. It is the field that tells an audiobook from a book, and
    /// what a listener chooses between two recordings by (FR-040).
    /// </summary>
    public string? Narrator { get; init; }

    /// <summary>Language tag for this book's metadata, so its page can declare it.</summary>
    public string Language { get; init; } = DefaultLanguage;

    public required PublicationState PublicationState { get; init; }

    /// <summary>At least one for a published book.</summary>
    public required IReadOnlyList<AuthorCredit> Authors { get; init; }

    /// <summary>Ordered by <see cref="Chapter.Position"/>. May be empty.</summary>
    public required IReadOnlyList<Chapter> Chapters { get; init; }

    /// <summary>
    /// When this book joined the catalogue (FR-041). Required, and recorded now
    /// rather than later because it cannot be backfilled honestly once the
    /// moment has passed. Surfaced nowhere in this feature.
    /// </summary>
    public required DateTimeOffset AddedToCatalogue { get; init; }

    /// <summary>
    /// Whether this book may appear anywhere a reader can see. Every read path
    /// goes through it.
    /// </summary>
    public bool IsListed => PublicationState == PublicationState.Published;

    public int ChapterCount => Chapters.Count;

    /// <summary>
    /// Whether the book can be listened to at all: at least one chapter, and
    /// every chapter recorded. All or nothing by decision (research R6), so a
    /// partly recorded book reads as not available yet and the player never meets
    /// a chapter it cannot play.
    /// </summary>
    public bool HasRecording =>
        Chapters.Count > 0 && Chapters.All(static chapter => chapter.RecordingKey is not null);

    /// <summary>
    /// The access rule for audio, and the only place it is written. When
    /// beneficiary verification arrives, it changes here and nowhere else.
    /// </summary>
    public bool IsAudioAudibleBy(Listener listener) =>
        IsListed && HasRecording && listener.IsSignedIn;

    /// <summary>
    /// The rule for keeping a book in a personal library, beside the rule for
    /// listening to it so the two are read together. Unlike listening it asks
    /// for no recording: a person may save a book whose audio is still coming
    /// and find it in their library when it arrives (008 spec clarification).
    /// When an eligibility rule ever applies to saving, it changes here.
    /// </summary>
    public bool CanBeSavedBy(Listener listener) => IsListed && listener.IsSignedIn;

    /// <summary>Zero when the book has no chapters yet, rather than undefined.</summary>
    public TimeSpan TotalRunningTime =>
        Chapters.Aggregate(TimeSpan.Zero, static (total, chapter) => total + chapter.RunningTime);
}
