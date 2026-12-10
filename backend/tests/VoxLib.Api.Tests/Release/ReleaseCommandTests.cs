using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using VoxLib.Api.Commands;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Persistence;
using VoxLib.Dal.Seed;
using VoxLib.Model.Book;

namespace VoxLib.Api.Tests.Release;

/// <summary>
/// SC-003: each way the <c>release</c> verb can end, by exit code and by what
/// it says. Run in-process over the application's own services against a fresh
/// database, with the two storage boundaries replaced (contracts/commands.md).
/// <para>
/// Exit 3, a migration that fails, is not produced here because that needs a
/// broken migration; <c>ProductionStartupTests</c> covers the pending-migration
/// refusal instead.
/// </para>
/// </summary>
[Collection(ReleaseCollection.Name)]
public class ReleaseCommandTests(ReleaseFixture fixture)
{
    private async Task<(int Code, string Output)> ReleaseAsync()
    {
        var output = new StringWriter();
        var code = await ReleaseCommand.RunAsync(fixture.ServicesForRelease, output);

        return (code, output.ToString());
    }

    private void Prepare(bool everyRecording, bool refuseCovers)
    {
        fixture.Audio.Clear();

        if (everyRecording)
        {
            foreach (var key in ReleaseFixture.DeclaredKeys())
            {
                fixture.Audio.Add(key);
            }
        }

        fixture.Covers.Clear();
        fixture.Covers.RefuseWrites = refuseCovers;
    }

    [Fact]
    public async Task A_release_with_every_recording_present_ends_with_0_and_says_each_step()
    {
        Prepare(everyRecording: true, refuseCovers: false);

        var (code, output) = await ReleaseAsync();

        Assert.Equal(0, code);
        Assert.Contains("release: settings ok", output);
        Assert.Contains("release: migrations applied", output);
        Assert.Contains("release: Catalogue synchronised", output);
        Assert.Contains("release: covers stored", output);
        Assert.Contains(
            $"release: recordings present: {ReleaseFixture.DeclaredKeys().Count} of "
                + ReleaseFixture.DeclaredKeys().Count,
            output);
        Assert.NotEmpty(fixture.Covers.Keys);
    }

    [Fact]
    public async Task A_cover_storage_that_refuses_a_write_ends_with_5_and_stops_there()
    {
        Prepare(everyRecording: true, refuseCovers: true);

        var (code, output) = await ReleaseAsync();

        Assert.Equal(5, code);
        Assert.Contains("release: cover storage refused a cover", output);
        Assert.DoesNotContain("release: recordings present", output);
    }

    [Fact]
    public async Task A_declared_recording_that_storage_lacks_ends_with_6_naming_it()
    {
        Prepare(everyRecording: true, refuseCovers: false);
        var absent = ReleaseFixture.DeclaredKeys()[3];
        fixture.Audio.Remove(absent);

        var (code, output) = await ReleaseAsync();

        Assert.Equal(6, code);
        Assert.Contains(absent, output);
        Assert.Contains("1 of ", output);
    }

    [Theory]
    [InlineData(5)]
    [InlineData(6)]
    public async Task A_refused_release_leaves_the_catalogue_as_it_was(int exitCode)
    {
        // A catalogue the repository would change: one title edited by hand.
        var slug = await TamperWithATitleAsync();
        Prepare(everyRecording: exitCode != 6, refuseCovers: exitCode == 5);

        var (code, output) = await ReleaseAsync();

        Assert.Equal(exitCode, code);
        Assert.DoesNotContain("release: Catalogue synchronised", output);
        Assert.Equal(Tampered, await TitleAsync(slug));

        // A good release puts it right, so the test leaves the database as it found it.
        Prepare(everyRecording: true, refuseCovers: false);
        Assert.Equal(0, (await ReleaseAsync()).Code);
        Assert.NotEqual(Tampered, await TitleAsync(slug));
    }

    private const string Tampered = "Змінено вручну";

    private async Task<string> TamperWithATitleAsync()
    {
        await using var scope = fixture.ServicesForRelease.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<VoxLibDbContext>();
        var book = await database.Books.OrderBy(book => book.Slug).FirstAsync();

        book.Title = Tampered;
        await database.SaveChangesAsync();

        return book.Slug;
    }

    private async Task<string> TitleAsync(string slug)
    {
        await using var scope = fixture.ServicesForRelease.CreateAsyncScope();

        return await scope.ServiceProvider.GetRequiredService<VoxLibDbContext>()
            .Books.Where(book => book.Slug == slug).Select(book => book.Title).SingleAsync();
    }

    [Fact]
    public async Task A_source_that_names_an_unknown_person_ends_with_4_naming_it_and_writes_nothing()
    {
        Prepare(everyRecording: true, refuseCovers: false);
        var books = await BookCountAsync();
        var invalid = new CatalogueSource(
            [new SeedBook("invalid", "Invalid", null, null, null, "uk", PublicationState.Published,
                [new SeedCredit("Невідомий Автор", CreditRole.Author)], [])],
            []);
        var output = new StringWriter();

        var code = await ReleaseCommand.RunAsync(fixture.ServicesForRelease, output, invalid);

        Assert.Equal(4, code);
        Assert.Contains("Невідомий Автор", output.ToString());
        Assert.DoesNotContain("release: covers", output.ToString());
        Assert.Equal(books, await BookCountAsync());
    }

    private async Task<int> BookCountAsync()
    {
        await using var scope = fixture.ServicesForRelease.CreateAsyncScope();

        return await scope.ServiceProvider.GetRequiredService<VoxLibDbContext>().Books.CountAsync();
    }

    [Fact]
    public async Task Audio_storage_that_holds_nothing_names_every_declared_recording()
    {
        Prepare(everyRecording: false, refuseCovers: false);

        var (code, output) = await ReleaseAsync();

        Assert.Equal(6, code);

        foreach (var key in ReleaseFixture.DeclaredKeys())
        {
            Assert.Contains(key, output);
        }
    }
}

[Collection(UnconfiguredReleaseCollection.Name)]
public class UnconfiguredReleaseTests(UnconfiguredReleaseFixture fixture)
{
    [Fact]
    public async Task An_empty_required_setting_ends_with_2_naming_it_before_anything_is_touched()
    {
        var output = new StringWriter();

        var code = await ReleaseCommand.RunAsync(fixture.ServicesForRelease, output);

        Assert.Equal(2, code);
        Assert.Contains("Smtp__User", output.ToString());
        Assert.Contains("AllowedHosts", output.ToString());
        Assert.DoesNotContain("migrations", output.ToString());
    }
}
