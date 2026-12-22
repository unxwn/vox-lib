using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using VoxLib.Dal.Book;
using VoxLib.Dal.Persistence;
using VoxLib.Model.Book;

namespace VoxLib.Dal.Seed;

/// <summary>
/// Makes the database's catalogue say what the repository's files say, in one
/// transaction, and changes nothing that already agrees. The repository is the
/// catalogue until the administrative feature exists, so a merged edit has to
/// reach a database that already holds accounts and listening positions without
/// touching them (data-model.md section 1, research R11).
/// <para>
/// Identity is the slug for people and books and the position for a chapter.
/// A chapter is updated in place so its id, and with it every saved listening
/// position, survives a retitle or a new recording. Nothing is ever deleted
/// except a chapter the source no longer has, whose positions go by the existing
/// cascade; a book the source no longer lists is withdrawn to
/// <see cref="PublicationState.Draft"/>, and returns under the same id.
/// </para>
/// <para>
/// People come from <c>authors.json</c> rather than from the distinct names in
/// <c>books.json</c>, because a person carries a slug and a sort name that cannot
/// be derived from a credit. A book naming someone that file does not hold is an
/// error rather than a new row: silently inventing the person is how a misspelt
/// credit becomes a second author page nobody notices.
/// </para>
/// </summary>
public sealed class CatalogueSync(VoxLibDbContext database, ILogger<CatalogueSync> logger)
{
    public async Task<SyncReport> SyncAsync(
        CatalogueSource source,
        CancellationToken cancellationToken = default)
    {
        Validate(source);

        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        var now = DateTimeOffset.UtcNow;

        // People, by slug. Nobody is deleted: a person no published book credits
        // simply has no public page.
        var authors = await database.Authors.ToDictionaryAsync(
            author => author.Slug,
            StringComparer.Ordinal,
            cancellationToken);
        int peopleAdded = 0, peopleUpdated = 0;

        foreach (var person in source.People)
        {
            if (authors.TryGetValue(person.Slug, out var existing))
            {
                if (existing.Name != person.Name || existing.SortName != person.SortName)
                {
                    existing.Name = person.Name;
                    existing.SortName = person.SortName;
                    peopleUpdated++;
                }

                continue;
            }

            var added = new AuthorDao
            {
                Id = Guid.CreateVersion7(),
                Name = person.Name,
                Slug = person.Slug,
                SortName = person.SortName,
            };
            database.Authors.Add(added);
            authors[person.Slug] = added;
            peopleAdded++;
        }

        var peopleUnchanged = authors.Count - peopleAdded - peopleUpdated;
        var authorByName = source.People.ToDictionary(
            person => person.Name,
            person => authors[person.Slug],
            StringComparer.Ordinal);

        var books = await database.Books
            .Include(book => book.Credits)
            .Include(book => book.Chapters)
            .ToDictionaryAsync(book => book.Slug, StringComparer.Ordinal, cancellationToken);
        var seeds = source.Books.ToDictionary(seed => seed.Slug, StringComparer.Ordinal);

        // Decided before anything is written, because the next step changes the
        // chapters this compares.
        var differing = seeds
            .Where(pair => books.TryGetValue(pair.Key, out var book) && Differs(book, pair.Value, authorByName))
            .Select(pair => pair.Key)
            .ToHashSet(StringComparer.Ordinal);

        await ClearContestedKeysAsync(source, books, seeds, cancellationToken);

        int booksAdded = 0, booksUpdated = 0, booksWithdrawn = 0, booksUnchanged = 0;

        foreach (var seed in source.Books)
        {
            if (!books.TryGetValue(seed.Slug, out var book))
            {
                database.Books.Add(NewBook(seed, authorByName, now));
                booksAdded++;
            }
            else if (differing.Contains(seed.Slug))
            {
                Update(book, seed, authorByName);
                booksUpdated++;
            }
            else
            {
                booksUnchanged++;
            }
        }

        foreach (var book in books.Values.Where(book => !seeds.ContainsKey(book.Slug)))
        {
            if (book.PublicationState == PublicationState.Draft)
            {
                booksUnchanged++;
                continue;
            }

            book.PublicationState = PublicationState.Draft;
            booksWithdrawn++;
        }

        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var report = new SyncReport(
            booksAdded,
            booksUpdated,
            booksWithdrawn,
            booksUnchanged,
            peopleAdded,
            peopleUpdated,
            peopleUnchanged);
        logger.LogInformation("{Report}", report.Line);

        return report;
    }

    /// <summary>
    /// <c>ix_chapters_recording_key</c> is unique and not deferrable, and a run may
    /// move a key from one chapter to another, or swap two. So every stored chapter
    /// the source no longer has, and every one holding a key the source gives to a
    /// different chapter, is removed or has its key nulled and flushed first. The
    /// index then never sees two owners of one key.
    /// </summary>
    private async Task ClearContestedKeysAsync(
        CatalogueSource source,
        Dictionary<string, BookDao> books,
        Dictionary<string, SeedBook> seeds,
        CancellationToken cancellationToken)
    {
        var claimed = source.Books
            .SelectMany(seed => seed.Chapters
                .Where(chapter => chapter.RecordingKey is not null)
                .Select(chapter => (Key: chapter.RecordingKey!, seed.Slug, chapter.Position)))
            .ToDictionary(claim => claim.Key, StringComparer.Ordinal);

        foreach (var book in books.Values)
        {
            foreach (var chapter in book.Chapters.ToList())
            {
                if (seeds.TryGetValue(book.Slug, out var seed)
                    && seed.Chapters.All(candidate => candidate.Position != chapter.Position))
                {
                    database.Chapters.Remove(chapter);
                }
                else if (chapter.RecordingKey is { } key
                    && claimed.TryGetValue(key, out var claim)
                    && (claim.Slug != book.Slug || claim.Position != chapter.Position))
                {
                    chapter.RecordingKey = null;
                }
            }
        }

        await database.SaveChangesAsync(cancellationToken);
    }

    private static bool Differs(
        BookDao book,
        SeedBook seed,
        Dictionary<string, AuthorDao> authorByName)
    {
        if (book.Title != seed.Title
            || book.Description != seed.Description
            || book.CoverKey != seed.CoverKey
            || book.Narrator != seed.Narrator
            || book.Language != seed.Language
            || book.PublicationState != seed.PublicationState
            || book.RecommendedPlace != seed.RecommendedPlace)
        {
            return true;
        }

        var credits = book.Credits.Select(credit => (credit.AuthorId, credit.Role)).ToHashSet();

        if (!credits.SetEquals(seed.Authors.Select(credit => (authorByName[credit.Name].Id, credit.Role))))
        {
            return true;
        }

        return book.Chapters.Count != seed.Chapters.Count
            || seed.Chapters.Any(chapter =>
                book.Chapters.FirstOrDefault(stored => stored.Position == chapter.Position) is not { } stored
                || stored.Title != chapter.Title
                || stored.RunningTime != TimeSpan.FromSeconds(chapter.RunningTimeSeconds)
                || stored.RecordingKey != chapter.RecordingKey);
    }

    private static BookDao NewBook(
        SeedBook seed,
        Dictionary<string, AuthorDao> authorByName,
        DateTimeOffset now)
    {
        var bookId = Guid.CreateVersion7();

        return new BookDao
        {
            Id = bookId,
            Slug = seed.Slug,
            Title = seed.Title,
            Description = seed.Description,
            CoverKey = seed.CoverKey,
            Narrator = seed.Narrator,
            Language = seed.Language,
            PublicationState = seed.PublicationState,
            AddedToCatalogue = now,
            RecommendedPlace = seed.RecommendedPlace,
            Credits =
            [
                .. seed.Authors.Select(credit => new BookAuthorDao
                {
                    BookId = bookId,
                    Author = authorByName[credit.Name],
                    Role = credit.Role,
                }),
            ],
            Chapters = [.. seed.Chapters.Select(chapter => NewChapter(bookId, chapter))],
        };
    }

    private static ChapterDao NewChapter(Guid bookId, SeedChapter chapter) =>
        new()
        {
            Id = Guid.CreateVersion7(),
            BookId = bookId,
            Title = chapter.Title,
            Position = chapter.Position,
            RunningTime = TimeSpan.FromSeconds(chapter.RunningTimeSeconds),
            RecordingKey = chapter.RecordingKey,
        };

    private void Update(BookDao book, SeedBook seed, Dictionary<string, AuthorDao> authorByName)
    {
        book.Title = seed.Title;
        book.Description = seed.Description;
        book.CoverKey = seed.CoverKey;
        book.Narrator = seed.Narrator;
        book.Language = seed.Language;
        book.PublicationState = seed.PublicationState;

        // Cleared when the source drops the mark, so unrecommending is one edit
        // (024 FR-003). AddedToCatalogue is deliberately not touched here: it is
        // when the book first joined, kept across a withdrawal (024 FR-007).
        book.RecommendedPlace = seed.RecommendedPlace;

        // Credits are keyed by (book, person), so a changed role is an update
        // and only a person no longer credited is removed.
        var wanted = seed.Authors.ToDictionary(
            credit => authorByName[credit.Name].Id,
            credit => credit.Role);

        foreach (var credit in book.Credits)
        {
            if (wanted.TryGetValue(credit.AuthorId, out var role))
            {
                credit.Role = role;
            }
            else
            {
                database.Set<BookAuthorDao>().Remove(credit);
            }
        }

        foreach (var (authorId, role) in wanted.Where(pair =>
            book.Credits.All(credit => credit.AuthorId != pair.Key)))
        {
            database.Set<BookAuthorDao>().Add(
                new BookAuthorDao { BookId = book.Id, AuthorId = authorId, Role = role });
        }

        // Chapters the source dropped were removed before this.
        foreach (var chapter in seed.Chapters)
        {
            if (book.Chapters.FirstOrDefault(stored => stored.Position == chapter.Position) is { } stored)
            {
                stored.Title = chapter.Title;
                stored.RunningTime = TimeSpan.FromSeconds(chapter.RunningTimeSeconds);
                stored.RecordingKey = chapter.RecordingKey;
            }
            else
            {
                database.Chapters.Add(NewChapter(book.Id, chapter));
            }
        }
    }

    /// <summary>
    /// Every rule, over the whole source, collecting every failure. Nothing is
    /// written until this passes.
    /// </summary>
    /// <summary>
    /// Throws <see cref="CatalogueInvalid"/> listing every rule the source breaks, and
    /// writes nothing. Public so the release can refuse before anything else is touched.
    /// </summary>
    public static void Validate(CatalogueSource source)
    {
        var problems = new List<string>();
        var slugOwners = new Dictionary<string, string>(StringComparer.Ordinal);
        var names = new HashSet<string>(StringComparer.Ordinal);

        foreach (var person in source.People)
        {
            var slug = AuthorSlug.From(person.Name);
            names.Add(person.Name);

            // The file records the slug as well, and is checked against the rule
            // rather than trusted: the value is what the address will be, so a
            // hand-edited one that no longer matches the name is worth failing
            // on here rather than discovering as a dead link.
            if (!string.Equals(slug, person.Slug, StringComparison.Ordinal))
            {
                problems.Add(
                    $"authors.json records the slug '{person.Slug}' for '{person.Name}', "
                        + $"but the name transliterates to '{slug}'.");
            }

            // A collision is an error, not something to resolve with a number.
            // An automatic suffix turns two rows for one person into two
            // addresses and buries the defect, which is what FR-038 forbids.
            if (slugOwners.TryGetValue(slug, out var owner))
            {
                problems.Add(
                    $"The authors '{owner}' and '{person.Name}' both slugify to '{slug}'. "
                        + "Author slugs must be unique; resolve the collision in authors.json.");
            }
            else
            {
                slugOwners[slug] = person.Name;
            }
        }

        var bookSlugs = new HashSet<string>(StringComparer.Ordinal);
        var placeOwners = new Dictionary<int, string>();
        var keyOwners = new Dictionary<string, string>(StringComparer.Ordinal);

        foreach (var book in source.Books)
        {
            if (!bookSlugs.Add(book.Slug))
            {
                problems.Add(
                    $"books.json gives the slug '{book.Slug}' to more than one book. "
                        + "Book slugs must be unique.");
            }

            // A mark on a draft is allowed: a book can be marked before it is
            // published, and nothing shows it until then (024 FR-004, FR-005).
            if (book.RecommendedPlace is { } place)
            {
                if (place < 1)
                {
                    problems.Add(
                        $"The book '{book.Slug}' has the recommended place {place}; "
                            + "a place is a whole number from 1.");
                }
                else if (placeOwners.TryGetValue(place, out var placeOwner))
                {
                    problems.Add(
                        $"The books '{placeOwner}' and '{book.Slug}' share the recommended place {place}.");
                }
                else
                {
                    placeOwners[place] = book.Slug;
                }
            }

            foreach (var credit in book.Authors.Where(credit => !names.Contains(credit.Name)))
            {
                problems.Add(
                    $"The book '{book.Slug}' credits '{credit.Name}', who is not in authors.json. "
                        + "Add the person there, with a sort name, before crediting them.");
            }

            var positions = new HashSet<int>();

            foreach (var chapter in book.Chapters)
            {
                if (chapter.Position < 1)
                {
                    problems.Add(
                        $"The book '{book.Slug}' has a chapter at position {chapter.Position}. "
                            + "Positions start at 1.");
                }

                if (!positions.Add(chapter.Position))
                {
                    problems.Add(
                        $"The book '{book.Slug}' has more than one chapter at position "
                            + $"{chapter.Position}. A position can belong to one chapter.");
                }

                if (chapter.RecordingKey is not { } key)
                {
                    continue;
                }

                // One recording serves one chapter. The unique index would refuse a
                // shared key too, but as a database exception that names neither the
                // key nor the chapters.
                var chapterName = $"'{book.Slug}' chapter {chapter.Position}";

                if (keyOwners.TryGetValue(key, out var owner))
                {
                    problems.Add(
                        $"books.json gives the recording key '{key}' to both {owner} and "
                            + $"{chapterName}. Each chapter needs its own recording.");
                }
                else
                {
                    keyOwners[key] = chapterName;
                }
            }
        }

        if (problems.Count > 0)
        {
            throw new CatalogueInvalid(problems);
        }
    }
}
