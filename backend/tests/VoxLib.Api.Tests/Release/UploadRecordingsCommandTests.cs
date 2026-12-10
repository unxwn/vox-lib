using System.Text.Json.Nodes;
using VoxLib.Api.Commands;
using VoxLib.Api.Tests.Infrastructure;
using VoxLib.Dal.Seed;

namespace VoxLib.Api.Tests.Release;

/// <summary>
/// The <c>upload-recordings</c> verb (contracts/commands.md) over a temporary
/// copy of <c>books.json</c> and an in-memory bucket. The real file is never
/// touched, and no real storage is reached.
/// </summary>
public sealed class UploadRecordingsCommandTests : IDisposable
{
    /// <summary>One chapter, no recording key.</summary>
    private const string Unrecorded = "liudyna-na-perekhresti-rozdumy-pro-ekzystentsiinyi-intelekt";

    /// <summary>Eight chapters, every one with a key.</summary>
    private const string Recorded = "stratehiia-i-taktyka-liderstva";

    private readonly string _directory = Directory.CreateTempSubdirectory("voxlib-upload-").FullName;
    private readonly InMemoryAudioStorage _storage = new();
    private readonly string _books;

    public UploadRecordingsCommandTests()
    {
        _books = Path.Combine(_directory, "books.json");

        using var stream = typeof(RecordingCheck).Assembly
            .GetManifestResourceStream("VoxLib.Dal.Seed.books.json")!;
        using var file = File.Create(_books);
        stream.CopyTo(file);
    }

    public void Dispose() => Directory.Delete(_directory, recursive: true);

    private string Files(int count)
    {
        var folder = Directory.CreateDirectory(Path.Combine(_directory, Guid.NewGuid().ToString("N"))).FullName;

        for (var number = 1; number <= count; number++)
        {
            // Not audio, so ffprobe cannot read it and the duration is "unknown".
            File.WriteAllBytes(Path.Combine(folder, $"{number:00}.mp3"), [(byte)number, 1, 2]);
        }

        return folder;
    }

    private async Task<(int Code, string Output)> RunAsync(params string[] args)
    {
        var output = new StringWriter();
        var code = await UploadRecordingsCommand.RunAsync(_storage, args, _books, output);

        return (code, output.ToString());
    }

    private JsonArray ChaptersOf(string slug) =>
        JsonNode.Parse(File.ReadAllText(_books))!.AsArray()
            .First(book => book!["slug"]!.GetValue<string>() == slug)!["chapters"]!.AsArray();

    [Fact]
    public void The_repository_root_is_found_from_the_project_directory_dotnet_run_starts_in()
    {
        Directory.CreateDirectory(Path.Combine(_directory, "backend"));
        File.WriteAllText(Path.Combine(_directory, "backend", "VoxLib.slnx"), "<Solution />");
        var project = Directory.CreateDirectory(
            Path.Combine(_directory, "backend", "src", "VoxLib.Api")).FullName;

        Assert.Equal(_directory, UploadRecordingsCommand.RepositoryRoot(project));
    }

    [Fact]
    public void Without_a_repository_above_the_start_directory_is_kept()
    {
        Assert.Equal(_directory, UploadRecordingsCommand.RepositoryRoot(_directory));
    }

    [Fact]
    public async Task Files_with_unpadded_numbers_are_taken_in_number_order_not_name_order()
    {
        // 1, 10, 11, 2 ... is the name order; chapter 2 must still get 2.mp3.
        const int chapters = 11;
        var books = Path.Combine(_directory, "eleven.json");
        var declared = string.Join(
            ",",
            Enumerable.Range(1, chapters).Select(number =>
                $$"""{"position":{{number}},"title":"Chapter {{number}}","runningTimeSeconds":60,"recordingKey":"recordings/k{{number}}.mp3"}"""));
        File.WriteAllText(books, $$"""[{"slug":"eleven","chapters":[{{declared}}]}]""");

        var folder = Directory.CreateDirectory(Path.Combine(_directory, "unpadded")).FullName;

        for (var number = 1; number <= chapters; number++)
        {
            File.WriteAllBytes(Path.Combine(folder, $"{number}.mp3"), [(byte)number]);
        }

        var code = await UploadRecordingsCommand.RunAsync(
            _storage, ["eleven", folder], books, new StringWriter());

        Assert.Equal(0, code);

        for (var number = 1; number <= chapters; number++)
        {
            Assert.Equal([(byte)number], _storage.Content($"recordings/k{number}.mp3"));
        }
    }

    [Fact]
    public async Task A_count_that_differs_from_the_chapters_exits_1_and_changes_nothing()
    {
        var original = File.ReadAllText(_books);

        var (code, output) = await RunAsync(Unrecorded, Files(2));

        Assert.Equal(1, code);
        Assert.Contains("1 chapters", output);
        Assert.Empty(_storage.Keys);
        Assert.Equal(original, File.ReadAllText(_books));
    }

    [Fact]
    public async Task An_unknown_book_exits_1()
    {
        var (code, output) = await RunAsync("no-such-book", Files(1));

        Assert.Equal(1, code);
        Assert.Contains("no-such-book", output);
    }

    [Fact]
    public async Task A_chapter_without_a_key_gets_a_new_one_which_is_uploaded_and_written_back()
    {
        var (code, output) = await RunAsync(Unrecorded, Files(1));

        Assert.Equal(0, code);
        Assert.Contains("Mirror the chapters in content.md", output);

        var key = Assert.Single(ChaptersOf(Unrecorded))!["recordingKey"]!.GetValue<string>();
        Assert.Matches(@"^recordings/[0-9a-f-]{36}\.mp3$", key);
        Assert.Equal([key], _storage.Keys);
        Assert.Equal("audio/mpeg", _storage.ContentTypeOf(key));
        Assert.Equal([1, 1, 2], _storage.Content(key));
    }

    [Fact]
    public async Task Only_the_chapter_without_a_key_changes_in_books_json_and_keys_that_exist_are_kept()
    {
        var before = JsonNode.Parse(File.ReadAllText(_books))!.AsArray();
        var kept = before.First(book => book!["slug"]!.GetValue<string>() == Recorded)!.ToJsonString();

        await RunAsync(Unrecorded, Files(1));

        var after = JsonNode.Parse(File.ReadAllText(_books))!.AsArray();
        Assert.Equal(
            kept,
            after.First(book => book!["slug"]!.GetValue<string>() == Recorded)!.ToJsonString());
    }

    [Fact]
    public async Task A_file_that_was_already_uploaded_is_left_byte_for_byte_as_it_was()
    {
        // Every chapter has a key and an object, so nothing is written but the
        // file is rewritten: it must come out exactly as it went in.
        var original = File.ReadAllText(_books);
        foreach (var key in ReleaseFixture.DeclaredKeys())
        {
            _storage.Add(key);
        }

        var (code, output) = await RunAsync(Recorded, Files(8));

        Assert.Equal(0, code);
        Assert.Contains("skipped 8", output);
        Assert.Equal(original, File.ReadAllText(_books));
    }

    [Fact]
    public async Task An_existing_object_is_skipped_without_replace_and_replaced_with_it()
    {
        var first = ChaptersOf(Recorded)[0]!["recordingKey"]!.GetValue<string>();
        _storage.Add(first);

        var (skipCode, skipOutput) = await RunAsync(Recorded, Files(8));

        Assert.Equal(0, skipCode);
        Assert.Contains($"skipped (already stored, no --replace): {first}", skipOutput);
        Assert.Empty(_storage.Content(first)!);
        Assert.Equal(8, _storage.Keys.Count);

        var (replaceCode, replaceOutput) = await RunAsync(Recorded, Files(8), "--replace");

        Assert.Equal(0, replaceCode);
        Assert.Contains("replaced 8", replaceOutput);
        Assert.Equal("audio/mpeg", _storage.ContentTypeOf(first));
        Assert.NotEmpty(_storage.Content(first)!);
    }
}
