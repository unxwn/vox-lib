using Microsoft.EntityFrameworkCore;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Seed;
using VoxLib.Model.Book;
using static VoxLib.Api.Tests.Infrastructure.Sources;

namespace VoxLib.Api.Tests.Catalogue;

/// <summary>
/// One source per rule of data-model.md section 1's validation table: each is
/// refused with every problem named, and the database is left as it was.
/// </summary>
public class CatalogueValidationTests
{
    private static readonly SeedAuthor Vovchok = Person("Марко Вовчок");

    private static CatalogueSource Good() =>
        Of([Vovchok], Entry("maria", [Vovchok.Name], [Chapter(1, "recordings/a.mp3")]));

    private static async Task<CatalogueInvalid> RefusedAsync(CatalogueSource bad)
    {
        await using var db = await SyncDatabase.CreateAsync();
        await db.SyncAsync(Good());

        var refusal = await Assert.ThrowsAsync<CatalogueInvalid>(() => db.SyncAsync(bad));

        // Nothing of the bad source reached the database.
        await using var database = db.Open();
        Assert.Equal(["maria"], await database.Books.Select(book => book.Slug).ToListAsync());
        Assert.Equal(1, await database.Authors.CountAsync());
        Assert.Equal(1, await database.Chapters.CountAsync());

        return refusal;
    }

    [Fact]
    public async Task A_credit_naming_somebody_authors_json_does_not_hold_is_refused()
    {
        var refusal = await RefusedAsync(
            Of([Vovchok], Entry("maria", ["Невідомий Автор"], [Chapter(1)])));

        Assert.Equal(
            "The book 'maria' credits 'Невідомий Автор', who is not in authors.json. "
                + "Add the person there, with a sort name, before crediting them.",
            Assert.Single(refusal.Problems));
    }

    [Fact]
    public async Task A_slug_that_is_not_the_one_the_name_makes_is_refused()
    {
        var refusal = await RefusedAsync(
            Of([Vovchok with { Slug = "marko" }], Entry("maria", [Vovchok.Name], [Chapter(1)])));

        Assert.Equal(
            $"authors.json records the slug 'marko' for 'Марко Вовчок', but the name transliterates to '{Vovchok.Slug}'.",
            Assert.Single(refusal.Problems));
    }

    [Fact]
    public async Task Two_people_with_one_slug_are_refused()
    {
        var other = Person("марко вовчок");
        var refusal = await RefusedAsync(Of([Vovchok, other], Entry("maria", [Vovchok.Name], [Chapter(1)])));

        var problem = Assert.Single(refusal.Problems);
        Assert.Contains("both slugify to", problem);
        Assert.Contains(Vovchok.Slug, problem);
    }

    [Fact]
    public async Task One_recording_key_on_two_chapters_is_refused_naming_both()
    {
        var refusal = await RefusedAsync(Of(
            [Vovchok],
            Entry("maria", [Vovchok.Name], [Chapter(1, "recordings/a.mp3"), Chapter(2, "recordings/a.mp3")])));

        Assert.Equal(
            "books.json gives the recording key 'recordings/a.mp3' to both 'maria' chapter 1 and "
                + "'maria' chapter 2. Each chapter needs its own recording.",
            Assert.Single(refusal.Problems));
    }

    [Fact]
    public async Task Two_books_with_one_slug_are_refused()
    {
        var refusal = await RefusedAsync(Of(
            [Vovchok],
            Entry("maria", [Vovchok.Name], [Chapter(1)]),
            Entry("maria", [Vovchok.Name], [Chapter(1)], title: "Інша")));

        Assert.Contains("'maria'", Assert.Single(refusal.Problems));
    }

    [Fact]
    public async Task Two_chapters_at_one_position_are_refused()
    {
        var refusal = await RefusedAsync(Of(
            [Vovchok],
            Entry("maria", [Vovchok.Name], [Chapter(1), Chapter(1)])));

        var problem = Assert.Single(refusal.Problems);
        Assert.Contains("'maria'", problem);
        Assert.Contains("position 1", problem);
    }

    [Fact]
    public async Task A_position_below_one_is_refused()
    {
        var refusal = await RefusedAsync(Of([Vovchok], Entry("maria", [Vovchok.Name], [Chapter(0)])));

        var problem = Assert.Single(refusal.Problems);
        Assert.Contains("'maria'", problem);
        Assert.Contains("position 0", problem);
    }

    [Fact]
    public async Task Two_books_sharing_a_recommended_place_are_refused()
    {
        var refusal = await RefusedAsync(Of(
            [Vovchok],
            Entry("a", [Vovchok.Name], [Chapter(1)], recommendedPlace: 1),
            Entry("b", [Vovchok.Name], [Chapter(1)], recommendedPlace: 1)));

        Assert.Equal(
            "The books 'a' and 'b' share the recommended place 1.",
            Assert.Single(refusal.Problems));
    }

    [Fact]
    public async Task A_recommended_place_below_one_is_refused()
    {
        var refusal = await RefusedAsync(Of(
            [Vovchok],
            Entry("a", [Vovchok.Name], [Chapter(1)], recommendedPlace: 0)));

        Assert.Equal(
            "The book 'a' has the recommended place 0; a place is a whole number from 1.",
            Assert.Single(refusal.Problems));
    }

    [Fact]
    public async Task A_place_on_a_draft_book_is_allowed()
    {
        await using var db = await SyncDatabase.CreateAsync();

        var report = await db.SyncAsync(Of(
            [Vovchok],
            Entry("a", [Vovchok.Name], [Chapter(1)], state: PublicationState.Draft, recommendedPlace: 1)));

        Assert.Equal(1, report.BooksAdded);
    }

    [Fact]
    public async Task Three_problems_at_once_are_all_named_one_to_a_line()
    {
        var refusal = await RefusedAsync(Of(
            [Vovchok],
            Entry("maria", ["Невідомий Автор"], [Chapter(0, "recordings/a.mp3"), Chapter(2, "recordings/a.mp3")])));

        Assert.Equal(3, refusal.Problems.Count);
        Assert.Contains("Невідомий Автор", refusal.Message);
        Assert.Contains("position 0", refusal.Message);
        Assert.Contains("recordings/a.mp3", refusal.Message);
        Assert.Equal(4, refusal.Message.Split(Environment.NewLine).Length);
    }
}
