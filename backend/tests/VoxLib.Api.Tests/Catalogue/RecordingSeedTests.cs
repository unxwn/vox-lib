using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Book;
using VoxLib.Dal.Persistence;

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
