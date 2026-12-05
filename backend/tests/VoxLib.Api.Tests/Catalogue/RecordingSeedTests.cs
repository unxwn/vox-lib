using Amazon.S3;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Book;
using VoxLib.Dal.Persistence;
using VoxLib.Dal.Seed;
using VoxLib.Model.Storage;

namespace VoxLib.Api.Tests.Catalogue;

/// <summary>
/// FR-035 and FR-038: exactly one book has recordings, every one of its chapters
/// has one, and its chapters are the real recording's. FR-011: the keys stay on
/// the server.
/// </summary>
[Collection(CatalogueCollection.Name)]
public class RecordingSeedTests(CatalogueApiFixture fixture)
{
    [Fact]
    public async Task Only_the_development_book_has_recordings()
    {
        var recorded = await ReadAsync(chapters => chapters.Where(chapter => chapter.RecordingKey != null));

        Assert.NotEmpty(recorded);
        Assert.All(recorded, chapter => Assert.Equal(SeededCatalogue.RecordedSlug, chapter.Book!.Slug));
    }

    [Fact]
    public async Task Every_chapter_of_it_is_recorded_at_its_real_duration()
    {
        var chapters = await RecordedBookChaptersAsync();

        Assert.Equal(SeededCatalogue.RecordedChapterCount, chapters.Count);
        Assert.All(chapters, chapter => Assert.False(string.IsNullOrEmpty(chapter.RecordingKey)));
        Assert.Equal(
            SeededCatalogue.RecordedRunningTimeSeconds,
            chapters.Sum(chapter => (int)chapter.RunningTime.TotalSeconds));
    }

    [Fact]
    public async Task No_recording_key_reaches_the_book_response()
    {
        var body = await fixture.CreateClient()
            .GetStringAsync($"/api/books/{SeededCatalogue.RecordedSlug}");

        Assert.Contains("Частина 1, розділ 1", body, StringComparison.Ordinal);

        foreach (var chapter in await RecordedBookChaptersAsync())
        {
            Assert.DoesNotContain(chapter.RecordingKey!, body, StringComparison.OrdinalIgnoreCase);
        }

        Assert.DoesNotContain("recordings/", body, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Storage refusing one object says nothing about the next, so the rest are
    /// still stored and the refused one waits for the next start.
    /// </summary>
    [Fact]
    public async Task One_refused_recording_does_not_stop_the_others()
    {
        var storage = new ScriptedAudioStorage(
            key => key == "b.mp3" ? new AmazonS3Exception("Access Denied") : null);

        await SeedAsync(storage, "a.mp3", "b.mp3", "c.mp3");

        Assert.Equal(["a.mp3", "c.mp3"], storage.Stored.Order());
    }

    /// <summary>No answer at all means every remaining object would fail the same way.</summary>
    [Fact]
    public async Task Unreachable_storage_stops_at_the_first_recording()
    {
        var storage = new ScriptedAudioStorage(_ => new HttpRequestException("Connection refused"));

        await SeedAsync(storage, "a.mp3", "b.mp3", "c.mp3");

        Assert.Single(storage.Attempted);
        Assert.Empty(storage.Stored);
    }

    private static async Task SeedAsync(IAudioStorage storage, params string[] files)
    {
        var directory = Directory.CreateTempSubdirectory("vox-lib-recordings-");

        try
        {
            foreach (var file in files)
            {
                await File.WriteAllBytesAsync(Path.Combine(directory.FullName, file), [0]);
            }

            await new RecordingSeeder(storage, NullLogger<RecordingSeeder>.Instance)
                .SeedAsync(directory.FullName);
        }
        finally
        {
            directory.Delete(recursive: true);
        }
    }

    /// <summary>Holds nothing, and fails a put with whatever the script names for its key.</summary>
    private sealed class ScriptedAudioStorage(Func<string, Exception?> failureFor) : IAudioStorage
    {
        public List<string> Attempted { get; } = [];

        public List<string> Stored { get; } = [];

        public bool IsConfigured => true;

        public Uri SignedUrl(string recordingKey, TimeSpan lifetime) =>
            throw new NotSupportedException();

        public Task<DateTimeOffset?> StoredAtAsync(
            string recordingKey,
            CancellationToken cancellationToken) =>
            Task.FromResult<DateTimeOffset?>(null);

        public Task PutAsync(
            string recordingKey,
            Stream content,
            string contentType,
            CancellationToken cancellationToken)
        {
            Attempted.Add(recordingKey);

            if (failureFor(recordingKey) is { } failure)
            {
                throw failure;
            }

            Stored.Add(recordingKey);
            return Task.CompletedTask;
        }
    }

    private Task<List<ChapterDao>> RecordedBookChaptersAsync() =>
        ReadAsync(chapters => chapters
            .Where(chapter => chapter.Book!.Slug == SeededCatalogue.RecordedSlug)
            .OrderBy(chapter => chapter.Position));

    private async Task<List<ChapterDao>> ReadAsync(
        Func<IQueryable<ChapterDao>, IQueryable<ChapterDao>> query)
    {
        await using var scope = fixture.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<VoxLibDbContext>();

        return await query(database.Chapters.Include(chapter => chapter.Book)).ToListAsync();
    }
}
