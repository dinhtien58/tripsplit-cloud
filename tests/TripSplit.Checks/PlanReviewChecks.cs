using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using TripSplit;

public static class PlanReviewChecks
{
    public static async Task Run()
    {
        var n = 0; void Check(bool ok, string name) { if (!ok) throw new Exception(name); n++; }
        void Refused(Action action, string name) { try { action(); throw new Exception(name); } catch (Exception e) when (e is ArgumentException or ConflictException) { n++; } }
        var t = new Trip { Id = "trip", OwnerId = "owner", Days = 1, Budget = 1_000_000, Destination = "Demo", Travelers = [new() { Id = "p", Name = "Demo" }] };
        var old = new Activity { Id = "old", Title = "Original", Time = "08:00", EstimatedCost = 100_000, ParticipantIdsJson = "[\"p\"]" }; t.Activities.Add(old);
        ActivityInput A(string title, long amount = 200_000) => new(1, "09:00", title, "Demo", "", "", amount, ["p"]);
        var state = new PlanReviewState { Fingerprint = PlanReview.Fingerprint(t, []), Items = [new() { Activity = A("One") }, new() { Activity = A("Two") }] };
        var draft = new PlanDraft { Source = "rules", Json = JsonSerializer.Serialize(state, PlanReview.Json) };
        Check(PlanReview.Read(draft).Items[0].Id == state.Items[0].Id, "Review JSON preserves stable suggestion IDs without schema change");
        Refused(() => PlanReview.Read(new PlanDraft { Json = "[]" }), "Legacy pending draft asks for regeneration");
        PlanApply Input(params PlanChoice[] choices) => new(1, true, choices.ToList());
        var selected = PlanReview.Choices(state, Input(new PlanChoice(state.Items[0].Id, "replace", old.Id)), t, []);
        Check(selected.Count == 1 && selected[0].Target == old && old.Status == "planned", "Selection and budget preview do not mutate official activity");
        Refused(() => PlanReview.Choices(state, new(1, false, [new(state.Items[0].Id, "add")]), t, []), "Explicit acknowledgement required");
        Refused(() => PlanReview.Choices(state, Input(), t, []), "Empty selection rejected");
        Refused(() => PlanReview.Choices(state, Input(new PlanChoice("foreign", "add")), t, []), "Foreign suggestion rejected");
        Refused(() => PlanReview.Choices(state, Input(new PlanChoice(state.Items[0].Id, "add"), new(state.Items[0].Id, "add")), t, []), "Duplicate suggestion rejected");
        Refused(() => PlanReview.Choices(state, Input(new PlanChoice(state.Items[0].Id, "replace", old.Id), new(state.Items[1].Id, "replace", old.Id)), t, []), "Duplicate replacement target rejected");
        Refused(() => PlanReview.Choices(state, Input(new PlanChoice(state.Items[0].Id, "replace", "foreign")), t, []), "Foreign target rejected");
        Refused(() => PlanReview.Choices(state, Input(new PlanChoice(state.Items[0].Id, "add", old.Id)), t, []), "Add cannot conceal a replacement");
        old.Locked = true; Refused(() => PlanReview.Choices(state, Input(new PlanChoice(state.Items[0].Id, "replace", old.Id)), t, []), "Locked target protected"); old.Locked = false;
        old.BookingInfo = "demo"; Check(PlanReview.Protected(t, old, []) != null, "Booking protected"); old.BookingInfo = "";
        Check(PlanReview.Protected(t, old, [new("doc", 1, old.Id)]) != null, "Linked wallet document protected");
        t.CostPlans.Add(new() { ActivityId = old.Id }); Check(PlanReview.Protected(t, old, []) != null, "Cost-plan target protected"); t.CostPlans.Clear();
        t.Expenses.Add(new() { ActivityId = old.Id }); Check(PlanReview.Protected(t, old, []) != null, "Paid target protected"); t.Expenses.Clear();
        old.Status = "completed"; Check(PlanReview.Protected(t, old, []) != null, "Completed target protected"); old.Status = "planned";
        t.Budget = 250_000; Refused(() => PlanReview.Choices(state, Input(new PlanChoice(state.Items[0].Id, "add")), t, []), "Combined old and new planned budget checked");
        Check(PlanReview.Choices(state, Input(new PlanChoice(state.Items[0].Id, "replace", old.Id)), t, []).Count == 1, "Replacement subtracts eligible estimate before budget check"); t.Budget = 1_000_000;
        state.Fingerprint = PlanReview.Fingerprint(t, []); PlanReview.Fresh(draft, state, t, [], 1); n++;
        Refused(() => PlanReview.Fresh(draft, state, t, [], 2), "Changed review revision rejected");
        t.Destination = "Changed"; Refused(() => PlanReview.Fresh(draft, state, t, []), "Destination change invalidates review"); t.Destination = "Demo";
        Refused(() => PlanReview.Fresh(draft, state, t, [new("doc", 1, old.Id)]), "Wallet link change invalidates review");
        draft.Applied = true; Refused(() => PlanReview.Fresh(draft, state, t, []), "Applied review cannot replay"); draft.Applied = false;
        draft.CreatedAt = DateTime.UtcNow.AddDays(-2); Refused(() => PlanReview.Fresh(draft, state, t, []), "Expired review rejected");
        var malicious = A("Safe") with { Locked = true, BookingInfo = "AI fabricated", Status = "confirmed", FixedRole = "arrival", Version = 100 };
        var added = PlanReview.NewActivity(t.Id, malicious, "gemini", 4);
        Check(!added.Locked && added.BookingInfo == "" && added.Status == "planned" && added.FixedRole == "none" && added.Version == 1, "Generated metadata cannot assert locks/bookings/confirmed state");
        var handler = new Answer(A("New option") with { Day = 7, Time = "23:00", ParticipantIds = ["foreign"], Locked = true });
        var cfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Ai:ApiKey"] = "fixture-only-not-a-real-key" }).Build();
        var planner = new Planner(new Factory(handler), cfg);
        var alternative = await planner.Reconsider(t, state.Items[0].Activity, [state.Items[1].Activity], [], "demo", "Less walking", true, default);
        Check(alternative.Day == 1 && alternative.Time == "09:00" && alternative.ParticipantIds.SequenceEqual(new[] { "p" }) && !alternative.Locked, "One-item AI regeneration retains day/time/travelers and strips claims");
        Check(state.Items[0].Activity.Title == "One" && state.Items[1].Activity.Title == "Two" && old.Title == "Original", "Regeneration never mutates other suggestions or itinerary");
        Check(handler.Calls == 1 && handler.Body.Contains("Less walking") && handler.Body.Contains("rejectedTitles"), "One bounded provider request carries rejection context");
        var rules = await planner.Reconsider(t, state.Items[0].Activity, [], [], "", "", false, default);
        Check(rules.Title != "One" && handler.Calls == 1, "Rules regeneration makes no AI call");
        var otherRule = await planner.Reconsider(t, state.Items[1].Activity, [rules], [], "", "", false, default);
        Check(otherRule.Title != rules.Title && handler.Calls == 1, "Different slots can be regenerated without duplicate rules or provider calls");
        handler.Activity = A("One");
        try { await planner.Reconsider(t, state.Items[0].Activity, [], [], "", "", true, default); throw new Exception("Repeat accepted"); } catch (InvalidOperationException) { n++; }
        handler.Activity = A("Too expensive", 300_000);
        try { await planner.Reconsider(t, state.Items[0].Activity, [], [], "", "", true, default); throw new Exception("Cost increase accepted"); } catch (InvalidOperationException) { n++; }
        Console.WriteLine($"PASS: {n} selective plan, budget, anchor, stale review and isolated one-item regeneration assertions.");
    }
    private sealed class Factory(Answer handler) : IHttpClientFactory { public HttpClient CreateClient(string name) => new(handler, false); }
    private sealed class Answer(ActivityInput activity) : HttpMessageHandler
    {
        public ActivityInput Activity = activity; public int Calls; public string Body = "";
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Calls++; Body = await request.Content!.ReadAsStringAsync(ct);
            var text = JsonSerializer.Serialize(new { activity = Activity }, PlanReview.Json);
            return new(HttpStatusCode.OK) { Content = JsonContent.Create(new { candidates = new[] { new { content = new { parts = new[] { new { text } } } } } }) };
        }
    }
}
