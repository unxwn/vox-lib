using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using VoxLib.Model.Book;

namespace VoxLib.Dal.Seed;

/// <summary>
/// The catalogue as the repository declares it: the books and the people, read
/// from the files embedded in this assembly. Tests build their own through the
/// constructor, which is what lets a synchronisation be exercised with a source
/// the committed files could never be.
/// <para>
/// People come from <c>authors.json</c> rather than from the distinct names in
/// <c>books.json</c>, because a person carries a slug and a sort name that cannot
/// be derived from a credit.
/// </para>
/// </summary>
public sealed record CatalogueSource(
    IReadOnlyList<SeedBook> Books,
    IReadOnlyList<SeedAuthor> People)
{
    private const string BooksResource = "VoxLib.Dal.Seed.books.json";
    private const string AuthorsResource = "VoxLib.Dal.Seed.authors.json";
    private const string CoverPrefix = "VoxLib.Dal.Seed.covers.";

    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new JsonStringEnumConverter() },
    };

    /// <summary>The committed catalogue, as the application starts with it.</summary>
    public static CatalogueSource Embedded() =>
        new(Read<SeedBook>(BooksResource), Read<SeedAuthor>(AuthorsResource));

    /// <summary>The embedded cover images, by resource name.</summary>
    public static IReadOnlyList<string> EmbeddedCovers() =>
    [
        .. Assembly
            .GetExecutingAssembly()
            .GetManifestResourceNames()
            .Where(name =>
                name.StartsWith(CoverPrefix, StringComparison.Ordinal)
                && name.EndsWith(".webp", StringComparison.Ordinal)),
    ];

    /// <summary>The name of an embedded cover's object, below its prefix.</summary>
    internal static string CoverFileName(string resourceName) => resourceName[CoverPrefix.Length..];

    private static IReadOnlyList<T> Read<T>(string resourceName)
    {
        using var stream =
            Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName)
            ?? throw new InvalidOperationException(
                $"The seed dataset '{resourceName}' is not embedded in the assembly.");

        return JsonSerializer.Deserialize<List<T>>(stream, SerializerOptions)
            ?? throw new InvalidOperationException($"'{resourceName}' is empty or malformed.");
    }
}

public sealed record SeedAuthor(string Name, string Slug, string SortName);

public sealed record SeedBook(
    string Slug,
    string Title,
    string? Description,
    string? CoverKey,
    string? Narrator,
    string Language,
    PublicationState PublicationState,
    IReadOnlyList<SeedCredit> Authors,
    IReadOnlyList<SeedChapter> Chapters,
    int? RecommendedPlace = null);

public sealed record SeedCredit(string Name, CreditRole Role);

public sealed record SeedChapter(
    int Position,
    string Title,
    int RunningTimeSeconds,
    string? RecordingKey);
