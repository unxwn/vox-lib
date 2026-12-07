using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Logging;
using VoxLib.Api.Tests.Infrastructure;

namespace VoxLib.Api.Tests.Hosting;

/// <summary>
/// FR-042: a request is logged by method, path, status, duration and client
/// address, and by nothing that could be a secret. The confirmation and recovery
/// links carry their tokens in the query string, and this host now serves those
/// addresses.
/// </summary>
public class RequestLogTests : IAsyncLifetime
{
    private readonly CapturedLog _log = new();
    private readonly LoggingSiteFixture _fixture;

    public RequestLogTests() => _fixture = new LoggingSiteFixture(_log);

    public Task InitializeAsync() => _fixture.InitializeAsync();

    public Task DisposeAsync() => _fixture.DisposeAsync();

    [Fact]
    public async Task A_request_is_logged_without_its_query_string_or_any_secret()
    {
        using var client = _fixture.CreateClient();
        var request = new HttpRequestMessage(HttpMethod.Get, "/confirm?token=secret-value");
        request.Headers.Add("Fly-Client-IP", "203.0.113.77");
        request.Headers.Add("Cookie", "vox_lib_session=session-cookie-value");

        var response = await client.SendAsync(request);

        var line = Assert.Single(
            _log.Lines,
            candidate => candidate.Contains("VoxLib.Api.Requests", StringComparison.Ordinal)
                && candidate.Contains("/confirm", StringComparison.Ordinal));

        Assert.Contains("GET", line);
        Assert.Contains($" {(int)response.StatusCode} ", line);
        Assert.Contains("ms", line);
        Assert.Contains("203.0.113.77", line);

        foreach (var secret in new[]
        {
            "secret-value",
            "session-cookie-value",
            "mailer-secret",
            "Password=",
            _fixture.ConnectionString,
        })
        {
            Assert.DoesNotContain(
                _log.Lines,
                candidate => candidate.Contains(secret, StringComparison.Ordinal));
        }
    }

    private sealed class LoggingSiteFixture(CapturedLog log) : SiteFixture
    {
        protected override void ConfigureHost(IWebHostBuilder builder)
        {
            base.ConfigureHost(builder);
            builder.ConfigureLogging(logging => logging.AddProvider(log));
        }
    }
}
