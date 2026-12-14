using TripSplit;

public static class BudgetChecks
{
    public static void Run()
    {
        var checks = 0;
        void Check(bool value, string message) { if (!value) throw new Exception(message); checks++; }
        Trip Make() => new() { Id = "t", Budget = 1_000_000, Days = 3, Travelers = [new() { Id = "a", Name = "An" }, new() { Id = "b", Name = "Binh" }] };
        void Pay(Trip t, long amount, string category = "food", string scope = "shared", int day = 1, string? plan = null)
        {
            var ids = scope == "personal" ? new[] { "a" } : new[] { "a", "b" };
            t.Expenses.Add(new() { Amount = amount, PaidBy = "a", Category = category, Scope = scope, Day = day, CostPlanId = plan,
                Shares = Money.Split(amount, ids).Select(x => new ExpenseShare { TravelerId = x.Key, Amount = x.Value }).ToList() });
        }
        var t = Make(); var empty = BudgetEngine.Calculate(t);
        Check(empty.Actual == 0 && empty.Planned == 0 && empty.Forecast == 0, "Empty budget is safe");
        t.Activities.Add(new() { Id = "act", Day = 1, Category = "lodging", EstimatedCost = 700_000, ParticipantIdsJson = "[\"a\",\"b\"]" });
        var plan = new CostPlan { Id = "plan", Amount = 600_001, Category = "lodging", Day = 1, ActivityId = "act", ParticipantIdsJson = "[\"a\",\"b\"]" };
        t.CostPlans.Add(plan);
        var r = BudgetEngine.Calculate(t);
        Check(r.Planned == 600_001, "Linked plan replaces activity estimate");
        Check(r.Actual == 0 && r.Outstanding == 600_001, "Planned is not spent");
        Check(r.Commitments[0].PaymentStatus == "unpaid", "Unpaid status");
        Pay(t, 100_000, "lodging", plan: "plan"); r = BudgetEngine.Calculate(t);
        Check(r.Actual == 100_000 && r.Planned == 600_001 && r.Outstanding == 500_001, "Deposit counted once");
        Check(r.Commitments[0].PaymentStatus == "deposit", "Deposit status");
        Check(r.Members.Sum(x => x.Planned) == r.Planned && r.Members.Sum(x => x.Actual) == r.Actual && r.Members.Sum(x => x.Outstanding) == r.Outstanding, "Member distributions conserve money");
        Pay(t, 500_001, "lodging", day: 2, plan: "plan"); r = BudgetEngine.Calculate(t);
        Check(r.Commitments[0].PaymentStatus == "paid" && r.Outstanding == 0, "Paid status");
        Pay(t, 1, "lodging", day: 2, plan: "plan"); r = BudgetEngine.Calculate(t);
        Check(r.Commitments[0].PaymentStatus == "overpaid" && r.Outstanding == 0, "Overpaid tracked without negative unpaid");
        Check(r.Categories.Sum(x => x.Actual) == r.Actual && r.Days.Sum(x => x.Actual) == r.Actual, "Category/day totals conserved");
        foreach (var (amount, code) in new[] { (799_999L, "none"), (800_000L, "budget_80"), (1_000_000L, "budget_exhausted"), (1_000_001L, "over_budget") })
        {
            var sample = Make(); Pay(sample, amount); var result = BudgetEngine.Calculate(sample);
            Check(code == "none" ? result.Alerts.All(a => a.ReferenceId != null || !new[] { "budget_80", "budget_exhausted", "over_budget" }.Contains(a.Code)) : result.Alerts.Any(a => a.Code == code && a.ReferenceId == null), "Exact alert boundary: " + amount);
        }
        var unusual = Make(); foreach (var amount in new long[] { 100_000, 100_000, 100_000, 400_000 }) Pay(unusual, amount);
        Check(BudgetEngine.Calculate(unusual).Alerts.Count(x => x.Code == "unusual_expense") == 1, "Median outlier detection");
        var personal = Make(); Pay(personal, 11, scope: "personal"); var pr = BudgetEngine.Calculate(personal);
        Check(pr.PersonalActual == 11 && pr.SharedActual == 0 && pr.Members.Single(x => x.Key == "b").Actual == 0, "Personal expense belongs to selected person");
        var before = Money.Balances(t).Select(x => x.Net).ToArray(); _ = BudgetEngine.Calculate(t);
        Check(before.SequenceEqual(Money.Balances(t).Select(x => x.Net)), "Dashboard never mutates ledger");
        Console.WriteLine($"PASS: {checks} budget formula/payment/alert assertions.");
    }
}
