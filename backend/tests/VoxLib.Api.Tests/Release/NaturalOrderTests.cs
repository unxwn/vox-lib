using VoxLib.Api.Commands;

namespace VoxLib.Api.Tests.Release;

public class NaturalOrderTests
{
    [Fact]
    public void Numbers_count_by_value_and_the_rest_by_ordinal()
    {
        string[] names = ["10.mp3", "2.mp3", "1.mp3", "11.mp3", "02a.mp3", "ch2.mp3", "ch10.mp3", "01.mp3"];

        Assert.Equal(
            ["01.mp3", "1.mp3", "2.mp3", "02a.mp3", "10.mp3", "11.mp3", "ch2.mp3", "ch10.mp3"],
            names.OrderBy(name => name, NaturalOrder.Instance));
    }
}
