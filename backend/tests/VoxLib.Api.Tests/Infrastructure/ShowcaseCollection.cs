namespace VoxLib.Api.Tests.Infrastructure;

/// <summary>One application and one database for the tests reading the tailored showcase catalogue.</summary>
[CollectionDefinition(Name)]
public sealed class ShowcaseCollection : ICollectionFixture<ShowcaseApiFixture>
{
    public const string Name = "showcase";
}
