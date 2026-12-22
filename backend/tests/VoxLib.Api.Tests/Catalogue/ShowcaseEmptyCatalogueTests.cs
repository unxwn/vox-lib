using System.Net.Http.Json;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Catalogue;

/// <summary>024 edge case: an empty catalogue has two empty shelves, present and not absent.</summary>
[Collection(EmptyCatalogueCollection.Name)]
public class ShowcaseEmptyCatalogueTests(EmptyCatalogueApiFixture fixture)
{
    [Fact]
    public async Task Both_lists_are_present_and_empty()
    {
        var showcase = (await fixture.CreateClient().GetFromJsonAsync<ShowcaseResponse>("/api/showcase"))!;

        Assert.Empty(showcase.Recommended);
        Assert.Empty(showcase.NewArrivals);
    }
}
