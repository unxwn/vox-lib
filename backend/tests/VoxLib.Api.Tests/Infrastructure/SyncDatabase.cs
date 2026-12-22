using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using VoxLib.Dal.Account;
using VoxLib.Dal.Listening;
using VoxLib.Dal.Persistence;
using VoxLib.Dal.Seed;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// A migrated database of its own, with nothing in it, for the tests of the
/// catalogue synchronisation: those need to say exactly what is there before a
/// run, which a database the application has already seeded cannot offer. Each
/// context it hands out is new, so no test reads state its own writes left in a
/// change tracker.
/// </summary>
public sealed class SyncDatabase : IAsyncDisposable
{
    private readonly string _connectionString = new NpgsqlConnectionStringBuilder(
        DatabaseConnection.Resolve())
    {
        Database = $"voxlib_test_{Guid.NewGuid():N}",
    }.ConnectionString;

    public static async Task<SyncDatabase> CreateAsync()
    {
        var created = new SyncDatabase();
        await using var database = created.Open();
        await database.Database.MigrateAsync();

        return created;
    }

    public VoxLibDbContext Open() =>
        new(new DbContextOptionsBuilder<VoxLibDbContext>().UseNpgsql(_connectionString).Options);

    public async Task<SyncReport> SyncAsync(CatalogueSource source)
    {
        await using var database = Open();

        return await new CatalogueSync(database, NullLogger<CatalogueSync>.Instance).SyncAsync(source);
    }

    /// <summary>An account with a session and, per chapter given, a listening position.</summary>
    public async Task<Guid> AddListenerAsync(string email, params (string BookSlug, int Position)[] listening)
    {
        await using var database = Open();
        var accountId = Guid.NewGuid();

        database.Add(new AccountDao
        {
            Id = accountId,
            UserName = email,
            NormalizedUserName = email.ToUpperInvariant(),
            Email = email,
            NormalizedEmail = email.ToUpperInvariant(),
            SecurityStamp = Guid.NewGuid().ToString(),
            CreatedAt = DateTimeOffset.UtcNow,
        });
        database.Sessions.Add(new SessionDao
        {
            Id = Guid.NewGuid().ToString(),
            Payload = [1],
            ExpiresAt = DateTimeOffset.UtcNow.AddDays(1),
        });

        foreach (var (slug, position) in listening)
        {
            var chapter = await database.Chapters.SingleAsync(chapter =>
                chapter.Book!.Slug == slug && chapter.Position == position);

            database.ListeningPositions.Add(new ListeningPositionDao
            {
                AccountId = accountId,
                BookId = chapter.BookId,
                ChapterId = chapter.Id,
                Offset = TimeSpan.FromSeconds(30),
                UpdatedAt = DateTimeOffset.UtcNow,
                ReceivedAt = DateTimeOffset.UtcNow,
            });
        }

        await database.SaveChangesAsync();

        return accountId;
    }

    /// <summary>What a run must never change.</summary>
    public async Task<(int Accounts, int Sessions, int Positions)> CountsAsync()
    {
        await using var database = Open();

        return (
            await database.Set<AccountDao>().CountAsync(),
            await database.Sessions.CountAsync(),
            await database.ListeningPositions.CountAsync());
    }

    public async ValueTask DisposeAsync()
    {
        // Npgsql pools connections per connection string, and PostgreSQL refuses
        // to drop a database that still has one open.
        NpgsqlConnection.ClearAllPools();

        await using var database = Open();
        await database.Database.EnsureDeletedAsync();
    }
}

/// <summary>Small catalogues for the synchronisation tests, built through the source's constructor.</summary>
public static class Sources
{
    public static SeedAuthor Person(string name, string? sortName = null) =>
        new(name, AuthorSlug.From(name), sortName ?? name);

    public static SeedChapter Chapter(int position, string? key = null, string? title = null, int seconds = 600) =>
        new(position, title ?? $"Chapter {position}", seconds, key);

    public static SeedBook Entry(
        string slug,
        string[] authors,
        SeedChapter[] chapters,
        string? title = null,
        PublicationState state = PublicationState.Published,
        CreditRole role = CreditRole.Author,
        int? recommendedPlace = null) =>
        new(
            slug,
            title ?? $"Book {slug}",
            $"About {slug}",
            slug,
            null,
            "uk",
            state,
            [.. authors.Select(name => new SeedCredit(name, role))],
            chapters,
            recommendedPlace);

    public static CatalogueSource Of(SeedAuthor[] people, params SeedBook[] books) => new(books, people);
}
