using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using VoxLib.Model.Storage;

namespace VoxLib.Api.Commands;

/// <summary>
/// <c>VoxLib.Api.dll upload-recordings &lt;book-slug&gt; &lt;directory&gt; [--replace]</c>:
/// what the owner runs from the dev container to put a book's real recordings in
/// the production bucket (contracts/commands.md, research R13).
/// <para>
/// The directory's <c>.mp3</c> files, in name order, are chapters 1 to N. Every
/// chapter without a recording key is given <c>recordings/&lt;uuid&gt;.mp3</c>, the
/// files are stored under those keys, and the keys are written back into
/// <c>books.json</c> so the release can check them. It never deletes an object and
/// never changes a chapter's title, position or running time. Written to
/// <paramref name="output"/> because a person reads it as it runs.
/// </para>
/// </summary>
public static class UploadRecordingsCommand
{
    /// <summary>Safari refuses media of a generic type, and the generator writes MP3.</summary>
    private const string ContentType = "audio/mpeg";

    /// <summary>Relative to the repository root, where the owner runs the command.</summary>
    public const string DefaultBooksPath = "backend/src/VoxLib.Dal/Seed/books.json";

    /// <summary>
    /// The nearest directory from <paramref name="start"/> upwards that holds
    /// <c>backend/VoxLib.slnx</c>, or <paramref name="start"/> when none does.
    /// <c>dotnet run --project</c> starts the process in the project directory,
    /// not where the owner typed the command, so relative paths need this.
    /// </summary>
    public static string RepositoryRoot(string start)
    {
        for (var directory = new DirectoryInfo(start); directory is not null; directory = directory.Parent)
        {
            if (File.Exists(Path.Combine(directory.FullName, "backend", "VoxLib.slnx")))
            {
                return directory.FullName;
            }
        }

        return start;
    }

    private static readonly JsonSerializerOptions WriteOptions = new()
    {
        WriteIndented = true,
        NewLine = "\n",
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    /// <param name="args">What follows the verb.</param>
    /// <param name="booksPath">The working-tree <c>books.json</c>, not the embedded copy.</param>
    public static async Task<int> RunAsync(
        IAudioStorage storage,
        string[] args,
        string booksPath,
        TextWriter output,
        CancellationToken cancellationToken = default)
    {
        var replace = args.Contains("--replace");
        var positional = args.Where(arg => arg != "--replace").ToArray();

        if (positional.Length != 2)
        {
            output.WriteLine("usage: upload-recordings <book-slug> <directory> [--replace]");
            return 1;
        }

        var (slug, directory) = (positional[0], positional[1]);

        if (!storage.IsConfigured)
        {
            output.WriteLine(
                "upload-recordings: audio storage is not configured. Set Audio__ServiceUrl, "
                    + "Audio__AccessKey and Audio__SecretKey (see .env.production-audio).");
            return 1;
        }

        var books = JsonNode.Parse(await File.ReadAllTextAsync(booksPath, cancellationToken))!.AsArray();
        var chapters = books
            .FirstOrDefault(book => book!["slug"]!.GetValue<string>() == slug)?["chapters"]?.AsArray();

        if (chapters is null)
        {
            output.WriteLine($"upload-recordings: no book '{slug}' in {booksPath}.");
            return 1;
        }

        var files = Directory.Exists(directory)
            ? Directory.GetFiles(directory, "*.mp3").OrderBy(Path.GetFileName, NaturalOrder.Instance).ToArray()
            : [];

        if (files.Length != chapters.Count)
        {
            output.WriteLine(
                $"upload-recordings: '{slug}' has {chapters.Count} chapters and '{directory}' holds "
                    + $"{files.Length} .mp3 files. Nothing was uploaded.");
            return 1;
        }

        for (var index = 0; index < files.Length; index++)
        {
            var declared = chapters[index]!["runningTimeSeconds"]!.GetValue<int>();
            var actual = await DurationAsync(files[index], cancellationToken);

            // 1% is what a different encoder delay or a trimmed silence can explain;
            // more means the file is probably for another chapter.
            var warning = actual is { } seconds && Math.Abs(seconds - declared) > declared * 0.01
                ? "  WARNING"
                : string.Empty;

            output.WriteLine(
                $"{chapters[index]!["position"]}  {chapters[index]!["title"]}  "
                    + $"{Path.GetFileName(files[index])}  "
                    + $"{(actual is { } known ? $"{known:0}s" : "unknown")} (declared {declared}s){warning}");
        }

        int uploaded = 0, skipped = 0, replaced = 0, failed = 0;

        for (var index = 0; index < files.Length; index++)
        {
            var chapter = chapters[index]!.AsObject();
            var key = chapter["recordingKey"]?.GetValue<string>() ?? $"recordings/{Guid.NewGuid()}.mp3";
            chapter["recordingKey"] = key;

            try
            {
                var present = await storage.StoredAtAsync(key, cancellationToken) is not null;

                if (present && !replace)
                {
                    skipped++;
                    output.WriteLine($"skipped (already stored, no --replace): {key}");
                    continue;
                }

                await using var content = File.OpenRead(files[index]);
                await storage.PutAsync(key, content, ContentType, cancellationToken);

                if (present)
                {
                    replaced++;
                }
                else
                {
                    uploaded++;
                }
            }
            catch (Exception failure) when (failure is not OperationCanceledException)
            {
                // The key is written back all the same: a rerun finds the object
                // missing under it and uploads again.
                failed++;
                output.WriteLine($"FAILED {key}: {failure.Message}");
            }
        }

        await File.WriteAllTextAsync(
            booksPath,
            books.ToJsonString(WriteOptions) + "\n",
            cancellationToken);

        output.WriteLine(
            $"uploaded {uploaded}, replaced {replaced}, skipped {skipped}, failed {failed}.");
        output.WriteLine("Mirror the chapters in content.md, then commit books.json.");

        return failed == 0 ? 0 : 1;
    }

    /// <summary>Seconds by <c>ffprobe</c>, or null when it is not installed or cannot read the file.</summary>
    private static async Task<double?> DurationAsync(string file, CancellationToken cancellationToken)
    {
        var start = new ProcessStartInfo("ffprobe")
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };

        foreach (var argument in new[]
        {
            "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file,
        })
        {
            start.ArgumentList.Add(argument);
        }

        try
        {
            using var process = Process.Start(start)!;
            var text = await process.StandardOutput.ReadToEndAsync(cancellationToken);
            await process.WaitForExitAsync(cancellationToken);

            return process.ExitCode == 0
                && double.TryParse(text.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var seconds)
                ? seconds
                : null;
        }
        catch (Win32Exception)
        {
            return null;
        }
    }
}
