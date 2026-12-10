using System.Security.Cryptography;
using Microsoft.Extensions.Logging.Abstractions;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Seed;

namespace VoxLib.Api.Tests.Catalogue;

/// <summary>
/// FR-031: a cover is stored when it is missing or its content changed, compared by
/// the digest kept with the stored object, and nothing is ever removed. Over an
/// in-memory store; the headers S3CoverStorage adds are the adapter's own.
/// </summary>
public class CoverSyncTests
{
    private static CoverSeeder Seeder(InMemoryCoverStorage storage) =>
        new(storage, NullLogger<CoverSeeder>.Instance);

    private static string FirstCoverKey() =>
        $"covers/{CatalogueSource.EmbeddedCovers().Select(name => name["VoxLib.Dal.Seed.covers.".Length..]).Order().First()}";

    private static byte[] Embedded(string objectKey)
    {
        var resource = $"VoxLib.Dal.Seed.covers.{objectKey["covers/".Length..]}";
        using var stream = typeof(CoverSeeder).Assembly.GetManifestResourceStream(resource)!;
        using var copy = new MemoryStream();
        stream.CopyTo(copy);

        return copy.ToArray();
    }

    [Fact]
    public async Task A_missing_cover_is_stored_with_the_digest_of_its_file()
    {
        var storage = new InMemoryCoverStorage();

        var result = await Seeder(storage).SeedAsync();

        Assert.Equal(CatalogueSource.EmbeddedCovers().Count, result.Stored);
        Assert.Equal(0, result.Unchanged);

        var key = FirstCoverKey();
        var stored = storage.Stored(key)!.Value;
        Assert.Equal(Embedded(key), stored.Content);
        Assert.Equal(Convert.ToHexStringLower(SHA256.HashData(Embedded(key))), stored.Sha256);
    }

    [Fact]
    public async Task A_cover_with_the_same_digest_is_not_stored_again()
    {
        var storage = new InMemoryCoverStorage();
        await Seeder(storage).SeedAsync();
        var writes = storage.Writes;

        var second = await Seeder(storage).SeedAsync();

        Assert.Equal(0, second.Stored);
        Assert.Equal(CatalogueSource.EmbeddedCovers().Count, second.Unchanged);
        Assert.Equal(writes, storage.Writes);
    }

    [Fact]
    public async Task A_cover_whose_content_changed_is_stored_again()
    {
        var storage = new InMemoryCoverStorage();
        await Seeder(storage).SeedAsync();
        var key = FirstCoverKey();
        storage.Put(key, [1, 2, 3], "0000");

        var result = await Seeder(storage).SeedAsync();

        Assert.Equal(1, result.Stored);
        Assert.Equal(Embedded(key), storage.Stored(key)!.Value.Content);
    }

    [Fact]
    public async Task A_cover_stored_by_the_old_seeder_with_no_digest_is_stored_once_more()
    {
        var storage = new InMemoryCoverStorage();
        var key = FirstCoverKey();
        storage.Put(key, Embedded(key), sha256: string.Empty);

        var result = await Seeder(storage).SeedAsync();

        Assert.Equal(CatalogueSource.EmbeddedCovers().Count, result.Stored);
    }

    [Fact]
    public async Task An_object_the_source_does_not_hold_is_never_removed()
    {
        var storage = new InMemoryCoverStorage();
        storage.Put("covers/withdrawn-480.webp", [9], "abc");

        await Seeder(storage).SeedAsync();

        Assert.Contains("covers/withdrawn-480.webp", storage.Keys);
    }
}
