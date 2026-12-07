using System.Text.Json;
using System.Text.RegularExpressions;
using VoxLib.Api.Hosting;

namespace VoxLib.Api.Site;

/// <summary>
/// The two rules about addresses that every host of this site applies, as the
/// production host applies them: the redirect table from
/// <c>site-rules.json</c>, which the frontend build generates from
/// <c>frontend/site-rules.ts</c>, and the test for a file-shaped address, which
/// is logic rather than data and so is written here as well as there.
/// <para>
/// Both hosts are held to one list of cases, <c>site-rules-cases.json</c>, so
/// "the same rules" is checked rather than asserted (data-model.md section 4).
/// </para>
/// </summary>
public sealed partial class SiteRules
{
    private readonly IReadOnlyList<(Regex From, string To)> _redirects;

    private SiteRules(IReadOnlyList<(Regex From, string To)> redirects) => _redirects = redirects;

    /// <summary>
    /// A file that is missing or malformed stops the application at start: a
    /// host that silently dropped its redirects would serve the old addresses
    /// as pages.
    /// </summary>
    public static SiteRules Load(string root)
    {
        var path = Path.Combine(root, "site-rules.json");

        try
        {
            using var stream = File.OpenRead(path);
            var file = JsonSerializer.Deserialize<RulesFile>(stream, JsonSerializerOptions.Web)
                ?? throw new JsonException("The file is empty.");

            var redirects = file.Redirects ?? throw new JsonException("It lists no redirects.");

            return new SiteRules(
            [
                .. redirects.Select(rule => (
                    // ECMAScript so that \d, character classes and anchors mean
                    // what they mean in the TypeScript the pattern came from.
                    new Regex(
                        rule.From,
                        RegexOptions.ECMAScript | RegexOptions.CultureInvariant,
                        TimeSpan.FromSeconds(1)),
                    rule.To)),
            ]);
        }
        catch (Exception failure) when (
            failure is IOException or UnauthorizedAccessException or JsonException
                or ArgumentException)
        {
            throw new StartupRefused(2, $"The site rules at '{path}' cannot be read: {failure.Message}");
        }
    }

    /// <summary>The new location for <paramref name="path"/>, or null when no rule matches.</summary>
    public string? RedirectFor(string path)
    {
        foreach (var (from, to) in _redirects)
        {
            var match = from.Match(path);

            if (match.Success)
            {
                return Substitution().Replace(
                    to,
                    reference => match.Groups[int.Parse(reference.Groups[1].Value)].Value);
            }
        }

        return null;
    }

    /// <summary>
    /// Whether an address asks for a file rather than a page: a dot in the last
    /// segment. Missing files must be a 404, because the single-page fallback
    /// answers everything else with a 200 document, which turns a missing image
    /// into a broken one nothing can see (frontend/site-rules.ts, FR-048).
    /// </summary>
    public static bool LooksLikeAFile(string path) => path[(path.LastIndexOf('/') + 1)..].Contains('.');

    [GeneratedRegex(@"\$(\d+)")]
    private static partial Regex Substitution();

    private sealed record RulesFile(IReadOnlyList<Redirect>? Redirects);

    private sealed record Redirect(string From, string To);
}
