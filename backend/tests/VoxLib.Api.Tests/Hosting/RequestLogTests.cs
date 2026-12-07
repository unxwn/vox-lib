using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using VoxLib.Api.Hosting;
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

    [Fact]
    public async Task A_request_that_throws_a_bad_request_is_logged_with_the_status_the_client_got()
    {
        using var client = _fixture.CreateClient();

        var response = await client.GetAsync("/api/books?page=abc");

        Assert.Equal(System.Net.HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(
            _log.Lines,
            line => line.Contains("VoxLib.Api.Requests", StringComparison.Ordinal)
                && line.Contains("/api/books", StringComparison.Ordinal)
                && line.Contains(" 400 ", StringComparison.Ordinal));
    }

    [Fact]
    public void An_exception_is_a_500_unless_the_request_was_the_callers_to_end()
    {
        var context = new DefaultHttpContext();

        Assert.Equal(500, RequestLog.StatusOf(context, new InvalidOperationException()));
        Assert.Equal(413, RequestLog.StatusOf(context, new BadHttpRequestException("big", 413)));

        using var aborted = new CancellationTokenSource();
        context.RequestAborted = aborted.Token;
        aborted.Cancel();

        Assert.Equal(499, RequestLog.StatusOf(context, new OperationCanceledException(aborted.Token)));
    }

    private sealed class LoggingSiteFixture(CapturedLog log) : SiteFixture
    {
        protected override void ConfigureHost(IWebHostBuilder builder)
        {
            base.ConfigureHost(builder);
            builder.ConfigureLogging(logging => logging.AddProvider(log));

            // Production answers a parameter that will not parse without throwing;
            // a malformed body or an oversized one throws from the server itself.
            // Making the binder throw is the nearest thing a test host can do.
            builder.ConfigureServices(services =>
                services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = true));
        }
    }
}
