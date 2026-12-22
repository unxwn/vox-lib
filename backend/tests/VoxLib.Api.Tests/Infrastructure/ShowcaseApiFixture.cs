using Microsoft.EntityFrameworkCore;
using VoxLib.Dal.Book;
using VoxLib.Dal.Persistence;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>
/// The application over a catalogue built to exercise the home page's shelves
/// (024): more recommended books than the shelf holds, a marked draft, books
/// added on the same day, and more recent books than the second shelf holds.
/// </summary>
public sealed class ShowcaseApiFixture : ApiFixture
{
    /// <summary>The first shelf: by place, eight of the nine marked, no draft.</summary>
    public static readonly string[] ExpectedRecommended =
        ["rec-first", "rec-second", "rec-third", "rec-04", "rec-05", "rec-06", "rec-07", "rec-08"];

    /// <summary>
    /// The second shelf: newest first, the ninth marked book included because it
    /// is not on the first shelf, <c>new-b</c> before <c>new-a</c> because
    /// Абрикос sorts before Вишня on the same day. <c>rec-first</c> is the
    /// newest book of all and is left out only because it is on the first shelf,
    /// so the no-repeat filter is what these expectations depend on.
    /// </summary>
    public static readonly string[] ExpectedNewArrivals = ["rec-ninth", "new-b", "new-a", "new-c"];

    private static readonly DateTimeOffset Epoch = new(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private static readonly (string Slug, string Title, PublicationState State, int? Place, int Day)[] Books =
    [
        ("rec-third", "Третя", PublicationState.Published, 3, 1),
        ("rec-first", "Перша", PublicationState.Published, 1, 50),
        ("rec-second", "Друга", PublicationState.Published, 2, 3),
        ("rec-04", "Четверта", PublicationState.Published, 4, 4),
        ("rec-05", "П'ята", PublicationState.Published, 5, 4),
        ("rec-06", "Шоста", PublicationState.Published, 6, 4),
        ("rec-07", "Сьома", PublicationState.Published, 7, 4),
        ("rec-08", "Восьма", PublicationState.Published, 8, 4),
        ("rec-ninth", "Дев'ята", PublicationState.Published, 9, 30),
        ("draft-marked", "Чернетка", PublicationState.Draft, 10, 40),
        ("new-a", "Вишня", PublicationState.Published, null, 20),
        ("new-b", "Абрикос", PublicationState.Published, null, 20),
        ("new-c", "Груша", PublicationState.Published, null, 10),
        ("old-d", "Яблуко", PublicationState.Published, null, 5),
    ];

    protected override async Task PrepareAsync(VoxLibDbContext database)
    {
        // Chapters and the author join rows go with the books, by cascade.
        await database.Books.ExecuteDeleteAsync();
        await database.Authors.ExecuteDeleteAsync();

        var author = new AuthorDao
        {
            Id = Guid.CreateVersion7(),
            Name = "Автор Полиці",
            Slug = "avtor-polytsi",
            SortName = "Полиці Автор",
        };
        database.Authors.Add(author);

        foreach (var (slug, title, state, place, day) in Books)
        {
            var id = Guid.CreateVersion7();

            database.Books.Add(new BookDao
            {
                Id = id,
                Slug = slug,
                Title = title,
                Language = "uk",
                PublicationState = state,
                RecommendedPlace = place,
                AddedToCatalogue = Epoch.AddDays(day),
                Credits = [new BookAuthorDao { BookId = id, Author = author, Role = CreditRole.Author }],
                Chapters =
                [
                    new ChapterDao
                    {
                        Id = Guid.CreateVersion7(),
                        BookId = id,
                        Title = "Розділ 1",
                        Position = 1,
                        RunningTime = TimeSpan.FromSeconds(600),
                        RecordingKey = null,
                    },
                ],
            });
        }

        await database.SaveChangesAsync();
    }
}
