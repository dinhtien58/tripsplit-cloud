using System.Text.Json;

namespace TripSplit;

public record BudgetRow(string Key, string Label, long? Limit, long Planned, long Actual, long Outstanding, decimal? UsagePercent);
public record BudgetWarning(string Code, string Severity, string Message, string? ReferenceId = null);
public record CommitmentView(string Id, string Title, long Amount, long Paid, long Remaining, string PaymentStatus,
    int Day, string Category, string Scope, string[] ParticipantIds, string? ActivityId, string Notes, int Version, string CreatedBy);
public record BudgetReport(long Total, int Version, long Planned, long Actual, long Remaining, long Outstanding,
    long Forecast, string ForecastMethod, decimal AveragePerPerson, decimal AveragePerDay, decimal UsagePercent,
    long SharedActual, long PersonalActual, List<BudgetRow> Days, List<BudgetRow> Members,
    List<BudgetRow> Categories, List<BudgetWarning> Alerts, List<CommitmentView> Commitments, string[] Savings);

public static class BudgetEngine
{
    public static readonly IReadOnlyDictionary<string, string> Categories = new Dictionary<string, string>
    {
        ["transport"] = "Di chuyển", ["lodging"] = "Khách sạn", ["food"] = "Ăn uống",
        ["activities"] = "Tham quan", ["shopping"] = "Mua sắm", ["other"] = "Phát sinh"
    };
    public static string[] Participants(string json) => JsonSerializer.Deserialize<string[]>(json) ?? [];
    public static void ValidateMeta(string category, int day, string scope, string[] ids, Trip t)
    {
        if (!Categories.ContainsKey(category ?? "") || day < 1 || day > t.Days || !new[] { "shared", "personal" }.Contains(scope))
            throw new ArgumentException("Danh mục, ngày chi hoặc loại khoản chi không hợp lệ.");
        Validation.Participants(ids, t);
        if (scope == "personal" && ids.Length != 1) throw new ArgumentException("Khoản cá nhân chỉ có một người chịu chi phí.");
    }
    public static CommitmentView Commitment(CostPlan p, Trip t)
    {
        var paid = t.Expenses.Where(e => e.CostPlanId == p.Id).Sum(e => e.Amount);
        return new(p.Id, p.Title, p.Amount, paid, Math.Max(0, p.Amount - paid),
            paid == 0 ? "unpaid" : paid < p.Amount ? "deposit" : paid == p.Amount ? "paid" : "overpaid",
            p.Day, p.Category, p.Scope, Participants(p.ParticipantIdsJson), p.ActivityId, p.Notes, p.Version, p.CreatedBy);
    }
    public static BudgetReport Calculate(Trip t)
    {
        var commitments = t.CostPlans.OrderBy(x => x.Day).ThenBy(x => x.CreatedAt).Select(p => Commitment(p, t)).ToList();
        // A cost plan linked to an activity supersedes that activity's estimate, never adds it twice.
        var estimates = t.Activities.Where(a => ItineraryEngine.Active(a) && t.CostPlans.All(p => p.ActivityId != a.Id))
            .Select(a => (a.Day, a.Category, Amount: a.EstimatedCost, Ids: Participants(a.ParticipantIdsJson)))
            .Concat(t.CostPlans.Select(p => (p.Day, p.Category, Amount: p.Amount, Ids: Participants(p.ParticipantIdsJson)))).ToList();
        var actual = t.Expenses.Sum(e => e.Amount); var planned = estimates.Sum(e => e.Amount);
        var outstanding = commitments.Sum(x => x.Remaining);
        var paidDays = t.Expenses.Select(e => e.Day).Distinct().Count();
        var projection = paidDays == 0 ? 0 : (long)decimal.Ceiling(actual * (decimal)t.Days / paidDays);
        var forecast = Math.Max(Math.Max(planned, actual + outstanding), projection);
        BudgetRow Row(string dimension, string key, string label, long plan, long paid, long unpaid)
        {
            var cap = t.BudgetAllocations.SingleOrDefault(a => a.Dimension == dimension && a.Key == key)?.Amount;
            return new(key, label, cap, plan, paid, unpaid, cap > 0 ? decimal.Round(paid * 100m / cap.Value, 2) : null);
        }
        long Share(long amount, string[] ids, string id) => amount == 0 || !ids.Contains(id) ? 0 : Money.Split(amount, ids)[id];
        var days = Enumerable.Range(1, t.Days).Select(day => Row("day", day.ToString(), "Ngày " + day,
            estimates.Where(x => x.Day == day).Sum(x => x.Amount), t.Expenses.Where(x => x.Day == day).Sum(x => x.Amount), commitments.Where(x => x.Day == day).Sum(x => x.Remaining))).ToList();
        var members = t.Travelers.Select(p => Row("member", p.Id, p.Name,
            estimates.Sum(x => Share(x.Amount, x.Ids, p.Id)), t.Expenses.SelectMany(e => e.Shares).Where(s => s.TravelerId == p.Id).Sum(s => s.Amount),
            commitments.Sum(x => Share(x.Remaining, x.ParticipantIds, p.Id)))).ToList();
        var categories = Categories.Select(c => Row("category", c.Key, c.Value, estimates.Where(x => x.Category == c.Key).Sum(x => x.Amount),
            t.Expenses.Where(x => x.Category == c.Key).Sum(x => x.Amount), commitments.Where(x => x.Category == c.Key).Sum(x => x.Remaining))).ToList();
        var alerts = new List<BudgetWarning>();
        void Warn(long used, long cap, string label, string? key = null)
        {
            if (used > cap) alerts.Add(new("over_budget", "danger", $"{label} đã vượt ngân sách {used - cap:N0} đ.", key));
            else if (used == cap && used > 0) alerts.Add(new("budget_exhausted", "danger", $"{label} đã sử dụng hết ngân sách.", key));
            else if (cap > 0 && used * 100m >= cap * 80m) alerts.Add(new("budget_80", "warning", $"{label} đã sử dụng ít nhất 80% ngân sách.", key));
        }
        Warn(actual, t.Budget, "Chuyến đi");
        foreach (var row in days.Concat(members).Concat(categories).Where(r => r.Limit.HasValue)) Warn(row.Actual, row.Limit!.Value, row.Label, row.Key);
        if (planned > t.Budget) alerts.Add(new("planned_over_budget", "warning", "Tổng chi phí dự kiến vượt ngân sách; chưa phải khoản đã chi."));
        if (forecast > t.Budget) alerts.Add(new("forecast_over_budget", "warning", "Ước tính cuối chuyến có thể vượt ngân sách theo giả định chi đều các ngày."));
        foreach (var expense in t.Expenses)
        {
            var peers = t.Expenses.Where(x => x.Id != expense.Id && x.Category == expense.Category && x.Scope == expense.Scope).Select(x => x.Amount).Order().ToArray();
            if (peers.Length >= 3)
            {
                decimal median = peers.Length % 2 == 0 ? (peers[peers.Length / 2 - 1] + (decimal)peers[peers.Length / 2]) / 2 : peers[peers.Length / 2];
                if (expense.Amount > Math.Max(100_000m, median * 3)) alerts.Add(new("unusual_expense", "warning", $"Khoản “{expense.Title}” lớn hơn 3 lần trung vị các khoản cùng danh mục và loại chi.", expense.Id));
            }
        }
        var savings = categories.Where(c => c.Key is "shopping" or "activities" or "food" or "other").Where(c => c.Outstanding > 0)
            .OrderByDescending(c => c.Outstanding).Take(3).Select(c => $"Xem lại khoản chưa thanh toán trong {c.Label}: {c.Outstanding:N0} đ; cân nhắc giảm phần linh hoạt, giữ nguyên cam kết đã xác nhận.").ToArray();
        return new(t.Budget, t.BudgetVersion, planned, actual, t.Budget - actual, outstanding, forecast,
            "max(planned, actual + unpaid commitments, actual / days-with-expenses × trip days). Ước tính theo quy tắc, không phải dự báo AI.",
            decimal.Round(actual / (decimal)Math.Max(1, t.Travelers.Count), 0, MidpointRounding.AwayFromZero),
            decimal.Round(actual / (decimal)Math.Max(1, t.Days), 0, MidpointRounding.AwayFromZero),
            t.Budget > 0 ? decimal.Round(actual * 100m / t.Budget, 2) : 0,
            t.Expenses.Where(x => x.Scope == "shared").Sum(x => x.Amount), t.Expenses.Where(x => x.Scope == "personal").Sum(x => x.Amount),
            days, members, categories, alerts, commitments, savings);
    }
}
