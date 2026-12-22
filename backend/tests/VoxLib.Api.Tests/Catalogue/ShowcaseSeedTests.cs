using System.Net.Http.Json;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Catalogue;

/// <summary>
/// 024 SC-001: the marks that ship, over the committed seed. A placeholder for the
/// owner to change, so this test changes with them.
/// </summary>
[Collection(CatalogueCollection.Name)]
public class ShowcaseSeedTests(CatalogueApiFixture fixture)
{
    [Fact]
    public async Task The_shipped_marks_put_every_book_on_the_page_once()
    {
        var showcase = (await fixture.CreateClient().GetFromJsonAsync<ShowcaseResponse>("/api/showcase"))!;

        Assert.Equal(
            [
                "stratehiia-i-taktyka-liderstva",
                "shchodennyk-sotnyka-ustyma-yak-kozaky-kavkaz-voiuvaly",
            ],
            showcase.Recommended.Select(book => book.Slug));
        Assert.Equal(
            [
                "yevhen-konovalets-oda-vozhdyzmu",
                "liudyna-na-perekhresti-rozdumy-pro-ekzystentsiinyi-intelekt",
            ],
            showcase.NewArrivals.Select(book => book.Slug));

        var every = showcase.Recommended.Concat(showcase.NewArrivals).Select(book => book.Slug).ToList();

        Assert.Equal(SeededCatalogue.SlugsInOrder.Order(), every.Order());
    }
}
