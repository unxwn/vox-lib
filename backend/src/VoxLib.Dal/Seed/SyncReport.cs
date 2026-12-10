namespace VoxLib.Dal.Seed;

/// <summary>What one synchronisation did, counted by book and by person.</summary>
public sealed record SyncReport(
    int BooksAdded,
    int BooksUpdated,
    int BooksWithdrawn,
    int BooksUnchanged,
    int PeopleAdded,
    int PeopleUpdated,
    int PeopleUnchanged)
{
    /// <summary>True when the run wrote anything. A second identical run is false (SC-005).</summary>
    public bool ChangedAnything =>
        BooksAdded + BooksUpdated + BooksWithdrawn + PeopleAdded + PeopleUpdated > 0;

    /// <summary>The one line logged for the run, and printed by the release.</summary>
    public string Line =>
        $"Catalogue synchronised: books {BooksAdded} added, {BooksUpdated} updated, "
        + $"{BooksWithdrawn} withdrawn, {BooksUnchanged} unchanged; "
        + $"people {PeopleAdded} added, {PeopleUpdated} updated, {PeopleUnchanged} unchanged.";
}
