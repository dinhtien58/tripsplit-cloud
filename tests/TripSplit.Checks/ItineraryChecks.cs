using TripSplit;

public static class ItineraryChecks
{
    public static void Run()
    {
        int count = 0; void Check(bool value, string name) { if (!value) throw new Exception(name); count++; }
        var t = new Trip { Budget = 1_000_000, Days = 3, Travelers = [new() { Id = "a", Pace = "relaxed" }, new() { Id = "b", Pace = "relaxed" }] };
        Activity Add(string id, int day, string time, string end, long cost = 0, bool locked = false, string kind = "activity", string role = "none")
        {
            var a = new Activity { Id = id, Day = day, Time = time, EndTime = end, EstimatedCost = cost, ParticipantIdsJson = "[\"a\",\"b\"]", Locked = locked, Kind = kind, FixedRole = role };
            t.Activities.Add(a); return a;
        }
        var arrival = Add("outbound", 1, "06:00", "08:00", 200000, true, "flight", "arrival");
        var hotel = Add("hotel", 1, "14:00", "14:30", 200000, true, "hotel");
        var departure = Add("return", 3, "13:50", "15:30", 200000, true, "flight", "departure"); departure.TravelMinutes = 90;
        Add("view", 1, "09:00", "10:00", 100000); Add("temple", 2, "09:00", "10:00", 0); Add("station", 2, "11:00", "12:00", 100000);
        Add("expensive", 2, "15:00", "17:00", 900000); Add("market", 3, "16:00", "17:00", 50000);
        foreach (var strategy in ItineraryEngine.Strategies)
        {
            var result = ItineraryEngine.Propose(t, strategy);
            foreach (var locked in t.Activities.Where(a => a.Locked))
            { var change = result.Single(x => x.ActivityId == locked.Id); Check(change.Included && change.Day == locked.Day && change.Time == locked.Time && change.EndTime == locked.EndTime, "Fixed activity unchanged: " + strategy); }
            Check(result.Where(x => x.Included && x.Day == 3 && x.ActivityId != "return").All(x => ItineraryEngine.Minutes(x.EndTime) <= 12 * 60 + 20), "No sightseeing after departure boundary");
            Check(result.Where(x => x.Included && x.Day == 1 && x.ActivityId != "outbound").All(x => ItineraryEngine.Minutes(x.Time) >= 8 * 60), "No sightseeing before arrival");
            Check(result.Any(x => x.ActivityId == "expensive" && !x.Included), "Budget excludes unaffordable optional activity");
        }
        var prior = ItineraryEngine.Fingerprint(t); t.Travelers[0].WalkMinutes++;
        Check(prior != ItineraryEngine.Fingerprint(t), "Preference changes invalidate proposal");
        var overlap = Add("overlap", 1, "06:30", "07:30");
        Check(ItineraryEngine.Issues(t).Any(i => i.Code == "overlap"), "Overlap detection"); overlap.Status = "cancelled";
        var outside = Add("closed", 2, "06:00", "07:00"); outside.HoursConfirmed = true; outside.OpeningTime = "09:00"; outside.ClosingTime = "17:00";
        Check(ItineraryEngine.Issues(t).Any(i => i.Code == "outside_opening"), "Confirmed opening window checked");
        outside.Status = "deferred";
        Check(!BudgetEngine.Calculate(t).Categories.Any(x => x.Planned < 0), "Deferred estimate does not corrupt budget");
        var resting = new Trip { Days = 1, Budget = 1000000, Travelers = [new() { Id = "a" }] };
        resting.Activities.Add(new() { Id = "one", Day = 1, Time = "09:00", EndTime = "10:00", RestMinutes = 120, ParticipantIdsJson = "[\"a\"]" });
        resting.Activities.Add(new() { Id = "two", Day = 1, Time = "11:00", EndTime = "12:00", TravelMinutes = 30, ParticipantIdsJson = "[\"a\"]" });
        var adjusted = ItineraryEngine.Propose(resting, "balanced");
        var first = adjusted.Single(x => x.ActivityId == "one"); var second = adjusted.Single(x => x.ActivityId == "two");
        Check(ItineraryEngine.Minutes(second.Time) - ItineraryEngine.Minutes(first.EndTime) >= 150, "Respect entered rest even when greater than strategy minimum");
        var generated = Planner.DraftActivity(new(1, "09:00", "Untrusted model", "Demo", "", "", 100000, ["a"], Locked: true, BookingInfo: "MADE-UP", Status: "confirmed", Kind: "flight", FixedRole: "arrival", HoursConfirmed: true, HoursSource: "https://made-up.test"));
        Check(!generated.Locked && generated.BookingInfo == "" && generated.Status == "planned" && generated.FixedRole == "none" && !generated.HoursConfirmed && generated.EstimatedCost == 100000, "Generated suggestions cannot assert privileged/verified metadata");
        Console.WriteLine($"PASS: {count} fixed activity/strategy/boundary/conflict assertions.");
    }
}
