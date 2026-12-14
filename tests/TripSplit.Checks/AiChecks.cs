using System.Net;
using System.Net.Http.Headers;
using Microsoft.Extensions.Configuration;
using TripSplit;

public static class AiChecks
{
    public static async Task Run()
    {
        int count = 0;
        void Check(bool ok, string name) { if (!ok) throw new Exception(name); count++; }
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Ai:ApiKey"] = "test-only-not-a-real-secret" }).Build();
        async Task Failure(int code, int expectedCalls, int? cooldown = null)
        {
            var handler = new Scripted([code, code, code], cooldown);
            var planner = new Planner(new Factory(handler), config);
            try { await planner.Ask("demo", new { test = true }, false, default); throw new Exception("Failure expected"); }
            catch (InvalidOperationException e) { Check(e.Message.Contains(code.ToString()), "Correct sanitized status"); Check(!e.Message.Contains("provider-private-detail"), "Provider details not disclosed"); }
            Check(handler.Calls == expectedCalls, "Bounded retry count: " + code);
        }
        var recovering = new Scripted([503, 502, 200]);
        var p = new Planner(new Factory(recovering), config);
        Check(await p.Ask("demo", new { test = true }, true, default) == "OK", "Transient recovery returns content");
        Check(recovering.Calls == 3 && recovering.Bodies.Distinct().Count() == 1, "New requests preserve identical JSON payload");
        Check(recovering.Models.All(m => m.EndsWith("gemini-flash-lite-latest:generateContent")), "Supported default model on every attempt");
        await Failure(503, 3);
        await Failure(404, 1);
        await Failure(429, 1);
        await Failure(403, 1);
        await Failure(503, 1, 120);
        var cancelled = new Scripted([503]);
        using var token = new CancellationTokenSource(); token.Cancel();
        try { await new Planner(new Factory(cancelled), config).Ask("demo", new { }, false, token.Token); throw new Exception("Cancellation expected"); }
        catch (OperationCanceledException) { Check(cancelled.Calls == 0, "Cancellation stops before provider call"); }
        Console.WriteLine($"PASS: {count} mocked Gemini retry/default/status/cancellation assertions (no provider calls).");
    }
    private sealed class Factory(Scripted handler) : IHttpClientFactory
    { public HttpClient CreateClient(string name) => new(handler, false); }
    private sealed class Scripted(int[] statuses, int? cooldown = null) : HttpMessageHandler
    {
        public int Calls;
        public List<string> Bodies = [];
        public List<string> Models = [];
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            ct.ThrowIfCancellationRequested();
            Bodies.Add(await request.Content!.ReadAsStringAsync(ct)); Models.Add(request.RequestUri!.AbsolutePath);
            var code = statuses[Math.Min(Calls++, statuses.Length - 1)];
            var response = new HttpResponseMessage((HttpStatusCode)code) { Content = new StringContent(code == 200 ? """{"candidates":[{"content":{"parts":[{"text":"OK"}]}}]}""" : "provider-private-detail") };
            response.Headers.RetryAfter = new RetryConditionHeaderValue(TimeSpan.FromSeconds(cooldown ?? 0));
            return response;
        }
    }
}
