using VoxLib.Api.Commands;

namespace VoxLib.Api.Tests.Release;

/// <summary>
/// Which of the command line's words are verbs. Configuration arguments reach
/// the host in three forms (<c>--key value</c>, <c>/key=value</c>, <c>key=value</c>),
/// and none of them may be mistaken for a verb.
/// </summary>
public class CommandLineTests
{
    [Theory]
    [InlineData("release", CommandLine.Kind.Release)]
    [InlineData("upload-recordings", CommandLine.Kind.UploadRecordings)]
    public void A_known_verb_is_a_verb(string word, CommandLine.Kind expected)
    {
        Assert.Equal(expected, CommandLine.Classify([word, "ignored"]));
    }

    [Theory]
    [InlineData("Site:Root=/srv/site")]
    [InlineData("Logging__LogLevel__Default=Debug")]
    [InlineData("/Site:Root=/srv/site")]
    [InlineData("--urls")]
    [InlineData("-v")]
    public void Configuration_arguments_start_the_server(string argument)
    {
        Assert.Equal(CommandLine.Kind.Serve, CommandLine.Classify([argument]));
    }

    [Fact]
    public void No_arguments_start_the_server()
    {
        Assert.Equal(CommandLine.Kind.Serve, CommandLine.Classify([]));
    }

    [Theory]
    [InlineData("releese")]
    [InlineData("deploy")]
    public void A_bare_word_that_is_not_a_verb_is_refused_so_a_typo_cannot_start_a_server(string word)
    {
        Assert.Equal(CommandLine.Kind.Unknown, CommandLine.Classify([word]));
    }
}
