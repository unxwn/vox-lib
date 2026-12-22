using System.Net;
using System.Net.Http.Json;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Catalogue;

/// <summary>
/// 024: the shelves of the home page, over a catalogue made to exercise their
/// limits, their order and the no-repeat rule.
/// </summary>
[Collection(ShowcaseCollection.Name)]
public class ShowcaseEndpointTests(ShowcaseApiFixture fixture)
{
    private readonly HttpClient _client = fixture.CreateClient();

    private async Task<ShowcaseResponse> ReadAsync()
    {
        var response = await _client.GetAsync("/api/showcase");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        return (await response.Content.ReadFromJsonAsync<ShowcaseResponse>())!;
    }

    [Fact]
    public async Task Recommended_books_come_in_the_owners_order_up_to_eight()
    {
        var showcase = await ReadAsync();

        Assert.Equal(ShowcaseApiFixture.ExpectedRecommended, showcase.Recommended.Select(book => book.Slug));
    }

    [Fact]
    public async Task A_marked_draft_is_on_no_shelf()
    {
        var showcase = await ReadAsync();

        Assert.DoesNotContain(showcase.Recommended, book => book.Slug == "draft-marked");
        Assert.DoesNotContain(showcase.NewArrivals, book => book.Slug == "draft-marked");
    }

    [Fact]
    public async Task The_showcase_is_read_without_signing_in()
    {
        using var anonymous = fixture.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await anonymous.GetAsync("/api/showcase")).StatusCode);
    }

    [Fact]
    public async Task A_shelf_book_carries_the_catalogue_summary()
    {
        var shelved = (await ReadAsync()).Recommended.Single(book => book.Slug == "rec-first");
        var listed = (await _client.GetFromJsonAsync<PagedBooksResponse>("/api/books"))!
            .Items.Single(book => book.Slug == "rec-first");

        Assert.Equal(listed.Title, shelved.Title);
        Assert.Equal(listed.Authors, shelved.Authors);
        Assert.Equal(1, shelved.ChapterCount);
        Assert.Equal(600, shelved.TotalRunningTimeSeconds);
        Assert.False(shelved.HasRecording);
        Assert.Equal(listed.HasRecording, shelved.HasRecording);
    }

    [Fact]
    public async Task New_arrivals_are_the_newest_books_not_on_the_first_shelf()
    {
        var showcase = await ReadAsync();

        Assert.Equal(ShowcaseApiFixture.ExpectedNewArrivals, showcase.NewArrivals.Select(book => book.Slug));
    }

    [Fact]
    public async Task No_book_is_on_both_shelves()
    {
        var showcase = await ReadAsync();

        Assert.Empty(
            showcase.Recommended.Select(book => book.Slug)
                .Intersect(showcase.NewArrivals.Select(book => book.Slug)));
    }

    [Fact]
    public async Task Books_added_on_the_same_day_follow_title_order()
    {
        var slugs = (await ReadAsync()).NewArrivals.Select(book => book.Slug).ToList();

        Assert.Equal(slugs.IndexOf("new-b") + 1, slugs.IndexOf("new-a"));
    }
}
