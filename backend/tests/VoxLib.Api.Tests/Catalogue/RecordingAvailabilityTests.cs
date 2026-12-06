using System.Text.Json;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Book;
using VoxLib.Dal.Persistence;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.Catalogue;

/// <summary>
/// FR-007 and research R6: <c>hasRecording</c> says whether a book can be
/// listened to, and is true only when every chapter is recorded.
/// </summary>
public class RecordingAvailabilityTests(RecordingAvailabilityTests.Fixture fixture)
    : IClassFixture<RecordingAvailabilityTests.Fixture>
{
    private const string ChapterlessSlug = "knyzhka-bez-rozdiliv";

    [Fact]
    public async Task Only_the_development_book_can_be_listened_to()
    {
        foreach (var slug in SeededCatalogue.SlugsInOrder)
        {
            Assert.Equal(slug == SeededCatalogue.RecordedSlug, await HasRecordingAsync(slug));
        }
    }

    [Fact]
    public async Task A_book_with_no_chapters_cannot_be_listened_to()
    {
        Assert.False(await HasRecordingAsync(ChapterlessSlug));
    }

    /// <summary>
    /// 006 research R1: every list reports the same flag the book's own page
    /// does, so a card's availability mark is prerendered with the list rather
    /// than fetched per card. The catalogue, a search and an author's page all
    /// return <c>BookSummary</c>, so each is asked.
    /// </summary>
    [Theory]
    [InlineData("/api/books", "items")]
    [InlineData("/api/books?q=Стратегія", "items")]
    [InlineData($"/api/authors/{SeededCatalogue.AuthorSlug}", "books")]
    public async Task Every_list_says_which_books_can_be_listened_to(string path, string array)
    {
        var body = await fixture.CreateClient().GetStringAsync(path);

        using var document = JsonDocument.Parse(body);

        var books = document.RootElement.GetProperty(array).EnumerateArray().ToList();

        Assert.Contains(
            books,
            book => book.GetProperty("slug").GetString() == SeededCatalogue.RecordedSlug);

        foreach (var book in books)
        {
            Assert.Equal(
                book.GetProperty("slug").GetString() == SeededCatalogue.RecordedSlug,
                book.GetProperty("hasRecording").GetBoolean());
        }
    }

    private async Task<bool> HasRecordingAsync(string slug)
    {
        var body = await fixture.CreateClient().GetStringAsync($"/api/books/{slug}");

        using var document = JsonDocument.Parse(body);

        return document.RootElement.GetProperty("hasRecording").GetBoolean();
    }

    /// <summary>The shipped catalogue plus one published book with no chapters.</summary>
    public sealed class Fixture : ApiFixture
    {
        protected override async Task PrepareAsync(VoxLibDbContext database)
        {
            var person =
                database.Authors.FirstOrDefault()
                ?? throw new InvalidOperationException("The seed left no authors to credit.");

            var bookId = Guid.CreateVersion7();

            database.Books.Add(
                new BookDao
                {
                    Id = bookId,
                    Slug = ChapterlessSlug,
                    Title = "Книжка без розділів",
                    Language = "uk",
                    PublicationState = PublicationState.Published,
                    AddedToCatalogue = DateTimeOffset.UtcNow,
                    Credits =
                    [
                        new BookAuthorDao
                        {
                            BookId = bookId,
                            AuthorId = person.Id,
                            Role = CreditRole.Author,
                        },
                    ],
                    Chapters = [],
                });

            await database.SaveChangesAsync();
        }
    }
}
