using System.Net;
using System.Text.Json;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Hosting;

/// <summary>
/// SC-008: the production host answers every case in
/// <c>frontend/tests/site-rules-cases.json</c> as the TypeScript rules do.
/// <c>site-rules.test.ts</c> reads the same file, so a rule that drifts on
/// either side fails one of the two.
/// </summary>
[Collection(SiteCollection.Name)]
public class SiteRulesParityTests(SiteFixture fixture)
{
    public static TheoryData<string, int, string?> Cases()
    {
        var file = Path.Combine(
            AppContext.BaseDirectory,
            "..", "..", "..", "..", "..", "..",
            "frontend", "tests", "site-rules-cases.json");

        using var document = JsonDocument.Parse(File.ReadAllText(file));
        var data = new TheoryData<string, int, string?>();

        foreach (var item in document.RootElement.EnumerateArray())
        {
            data.Add(
                item.GetProperty("path").GetString()!,
                item.GetProperty("status").GetInt32(),
                item.TryGetProperty("location", out var location) ? location.GetString() : null);
        }

        return data;
    }

    [Theory]
    [MemberData(nameof(Cases))]
    public async Task The_host_answers_as_the_shared_case_list_says(
        string path,
        int status,
        string? location)
    {
        using var client = fixture.CreateClientWithoutRedirects();

        var response = await client.GetAsync(path);

        Assert.Equal((HttpStatusCode)status, response.StatusCode);
        Assert.Equal(location, response.Headers.Location?.OriginalString);
    }
}
