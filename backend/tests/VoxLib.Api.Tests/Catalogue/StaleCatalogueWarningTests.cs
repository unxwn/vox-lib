using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Persistence;
using VoxLib.Dal.Seed;

namespace VoxLib.Api.Tests.Catalogue;

/// <summary>
/// Research R12: a development database seeded before recordings existed keeps
/// the recorded book without them. The seeder leaves it alone but says so, and
/// names the step that fixes it.
/// <para>
/// Each test works inside a transaction it rolls back, so the shared catalogue
/// the rest of the collection reads is never changed.
/// </para>
/// </summary>
[Collection(CatalogueCollection.Name)]
public class StaleCatalogueWarningTests(CatalogueApiFixture fixture)
{
    [Fact]
    public async Task A_recorded_book_seeded_without_its_recordings_is_named_with_the_reseed_step()
    {
        var warnings = await SeedAgainAsync(removeRecordings: true);

        var warning = Assert.Single(warnings);
        Assert.Contains(SeededCatalogue.RecordedSlug, warning, StringComparison.Ordinal);
        Assert.Contains("specs/005-audio-playback/quickstart.md", warning, StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_current_catalogue_gives_no_warning()
    {
        Assert.Empty(await SeedAgainAsync(removeRecordings: false));
    }

    private async Task<List<string>> SeedAgainAsync(bool removeRecordings)
    {
        await using var scope = fixture.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<VoxLibDbContext>();
        await using var transaction = await database.Database.BeginTransactionAsync();

        if (removeRecordings)
        {
            await database.Chapters
                .Where(chapter => chapter.Book!.Slug == SeededCatalogue.RecordedSlug)
                .ExecuteUpdateAsync(chapter => chapter.SetProperty(c => c.RecordingKey, (string?)null));
        }

        var logger = new WarningLog();
        await new CatalogueSeeder(database, logger).SeedAsync();

        await transaction.RollbackAsync();
        return logger.Warnings;
    }

    private sealed class WarningLog : ILogger<CatalogueSeeder>
    {
        public List<string> Warnings { get; } = [];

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
            if (logLevel == LogLevel.Warning)
            {
                Warnings.Add(formatter(state, exception));
            }
        }
    }
}
