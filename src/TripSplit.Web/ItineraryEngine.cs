namespace TripSplit;

public static class ItineraryEngine
{
    public static string Fingerprint(Trip t) => Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(
        System.Text.Json.JsonSerializer.Serialize(new { t.ItineraryVersion, t.BudgetVersion, t.Budget,
            people = t.Travelers.OrderBy(x => x.Id).Select(x => new { x.Id, x.Name, x.Age, x.Interests, x.Pace, x.WalkMinutes, x.Dietary, x.Avoid }),
            commitments = t.CostPlans.OrderBy(x => x.Id).Select(x => new { x.Id, x.Version }), expenses = t.Expenses.Select(x => x.Id).Order() }))));
    public static readonly string[] Strategies = ["economy", "balanced", "experience", "relaxed", "family"];
    public static readonly string[] Statuses = ["planned", "confirmed", "completed", "cancelled", "deferred"];
    public static int Minutes(string time) => TimeOnly.ParseExact(time, "HH:mm").Hour * 60 + TimeOnly.ParseExact(time, "HH:mm").Minute;
    public static string Clock(int minutes) => $"{minutes / 60:00}:{minutes % 60:00}";
    public static int End(Activity a) => string.IsNullOrEmpty(a.EndTime) ? Math.Min(1439, Minutes(a.Time) + 60) : Minutes(a.EndTime);
    public static bool Active(Activity a) => a.Status is not ("cancelled" or "deferred");
    public static bool Anchor(Trip t, Activity a) => a.Locked || a.Status is "confirmed" or "completed" || a.FixedRole != "none" ||
        t.Expenses.Any(e => e.ActivityId == a.Id) || t.CostPlans.Any(p => p.ActivityId == a.Id);
    public static void Validate(ActivityInput i)
    {
        if (!string.IsNullOrEmpty(i.EndTime) && (!TimeOnly.TryParseExact(i.EndTime, "HH:mm", out _) || Minutes(i.EndTime) <= Minutes(i.Time))) throw new ArgumentException("Giờ kết thúc phải sau giờ bắt đầu trong cùng ngày.");
        if (i.TravelMinutes < 0 || i.TravelMinutes > 480 || i.RestMinutes < 0 || i.RestMinutes > 480) throw new ArgumentException("Thời gian di chuyển/nghỉ phải từ 0–480 phút.");
        if (!Statuses.Contains(i.Status) || !new[] { "activity", "flight", "train", "bus", "hotel", "meal", "tour" }.Contains(i.Kind) || !new[] { "none", "arrival", "departure" }.Contains(i.FixedRole)) throw new ArgumentException("Trạng thái hoặc loại hoạt động không hợp lệ.");
        if (i.Locked && i.Status is "cancelled" or "deferred") throw new ArgumentException("Cần mở khóa trước khi hủy hoặc tạm hoãn hoạt động.");
        if (i.FixedRole != "none" && i.Kind is not ("flight" or "train" or "bus")) throw new ArgumentException("Mốc đến/rời điểm du lịch chỉ dùng cho chuyến bay, tàu hoặc xe.");
        Validation.Text(i.Notes, "Ghi chú", 2000, true); Validation.Text(i.BookingInfo, "Thông tin đặt chỗ", 1000, true);
        if (i.HoursConfirmed && (!TimeOnly.TryParseExact(i.OpeningTime, "HH:mm", out _) || !TimeOnly.TryParseExact(i.ClosingTime, "HH:mm", out _) || Minutes(i.ClosingTime) <= Minutes(i.OpeningTime) ||
            !Uri.TryCreate(i.HoursSource, UriKind.Absolute, out var source) || source.Scheme != "https" || i.HoursSource.Length > 500))
            throw new ArgumentException("Giờ mở cửa đã xác nhận cần khoảng giờ hợp lệ và URL nguồn HTTPS.");
    }
    public static void CheckEdit(Trip t, Activity a, ActivityInput i)
    {
        if (i.Version != a.Version && !(i.Version == null && a.Version == 1)) throw new ConflictException("Hoạt động đã thay đổi. Hãy tải lại trước khi chỉnh sửa.");
        if (i.Locked != a.Locked) throw new ConflictException("Dùng thao tác khóa/mở khóa riêng của chủ nhóm.");
        if (a.Locked && (i.Day != a.Day || i.Time != a.Time || i.EndTime != a.EndTime || i.Location != a.Location || i.TravelMinutes != a.TravelMinutes || i.RestMinutes != a.RestMinutes || i.FixedRole != a.FixedRole || i.Kind != a.Kind ||
            !i.ParticipantIds.Order().SequenceEqual(BudgetEngine.Participants(a.ParticipantIdsJson).Order())))
            throw new ConflictException("Hoạt động đã khóa: chủ nhóm cần mở khóa trước khi thay đổi lịch hoặc người tham gia.");
        if (i.Day != a.Day && (t.CostPlans.Any(p => p.ActivityId == a.Id) || t.Expenses.Any(e => e.ActivityId == a.Id)))
            throw new ConflictException("Hoạt động đã liên kết dữ liệu tài chính; giữ nguyên ngày phân bổ.");
    }
    public static void Set(Activity a, ActivityInput i)
    {
        a.EndTime = i.EndTime ?? ""; a.TravelMinutes = i.TravelMinutes; a.RestMinutes = i.RestMinutes;
        a.Notes = i.Notes?.Trim() ?? ""; a.BookingInfo = i.BookingInfo?.Trim() ?? ""; a.Status = i.Status; a.Kind = i.Kind; a.FixedRole = i.FixedRole;
        a.OpeningTime = i.HoursConfirmed ? i.OpeningTime : ""; a.ClosingTime = i.HoursConfirmed ? i.ClosingTime : ""; a.HoursSource = i.HoursConfirmed ? i.HoursSource : ""; a.HoursConfirmed = i.HoursConfirmed;
    }
    public static List<ScheduleIssue> Issues(Trip t, IEnumerable<Activity>? list = null)
    {
        var activities = (list ?? t.Activities).Where(Active).ToList(); var issues = new List<ScheduleIssue>();
        foreach (var a in activities)
        {
            if (a.Day < 1 || a.Day > t.Days) issues.Add(new("outside_trip", "danger", a.Day, [a.Id], "Hoạt động nằm ngoài ngày chuyến đi."));
            if (string.IsNullOrEmpty(a.EndTime)) issues.Add(new("unknown_duration", "info", a.Day, [a.Id], $"{a.Title}: chưa có giờ kết thúc; khi so sánh tạm giả định tối đa 60 phút."));
            if (a.HoursConfirmed && (Minutes(a.Time) < Minutes(a.OpeningTime) || End(a) > Minutes(a.ClosingTime))) issues.Add(new("outside_opening", "danger", a.Day, [a.Id], $"{a.Title}: ngoài khoảng mở cửa do người dùng xác nhận."));
        }
        foreach (var group in activities.GroupBy(a => a.Day))
        {
            var ordered = group.OrderBy(a => a.Time).ToArray();
            for (var i = 0; i < ordered.Length; i++) for (var j = i + 1; j < ordered.Length; j++)
            {
                var a = ordered[i]; var b = ordered[j];
                if (!BudgetEngine.Participants(a.ParticipantIdsJson).Intersect(BudgetEngine.Participants(b.ParticipantIdsJson)).Any()) continue;
                var gap = Minutes(b.Time) - End(a);
                if (gap < 0) issues.Add(new("overlap", "danger", a.Day, [a.Id, b.Id], $"{a.Title} và {b.Title} trùng thời gian với cùng người tham gia."));
                else if (gap < a.RestMinutes + b.TravelMinutes) issues.Add(new("insufficient_travel", "warning", a.Day, [a.Id, b.Id], $"Chưa đủ thời gian nghỉ/di chuyển giữa {a.Title} và {b.Title} theo số phút bạn nhập."));
            }
            foreach (var p in t.Travelers)
            {
                var own = ordered.Where(a => BudgetEngine.Participants(a.ParticipantIdsJson).Contains(p.Id)).ToArray();
                if (own.Length > (p.Pace == "relaxed" ? 3 : 4) || own.Sum(a => End(a) - Minutes(a.Time) + a.TravelMinutes + a.RestMinutes) > 480)
                    issues.Add(new("dense_day", "warning", group.Key, own.Select(x => x.Id).ToArray(), $"Ngày {group.Key} có lịch dày đối với {p.Name}; cân nhắc giảm hoạt động và thêm khoảng nghỉ."));
            }
        }
        return issues;
    }
    public static List<ScheduleChange> Propose(Trip t, string strategy)
    {
        if (!Strategies.Contains(strategy)) throw new ArgumentException("Phương án lịch trình không hợp lệ.");
        var active = t.Activities.Where(a => Active(a) || a.Status == "deferred" && !Anchor(t, a)).ToList();
        if (active.Count == 0) throw new ArgumentException("Thêm ít nhất một hoạt động trước khi so sánh phương án.");
        var anchors = active.Where(a => Anchor(t, a)).ToList();
        if (Issues(t, anchors).Any(x => x.Code is "overlap" or "outside_trip" or "outside_opening"))
            throw new ConflictException("Các mốc cố định đang xung đột. Hãy giải quyết trước; hệ thống không tự di chuyển mốc đã khóa.");
        var result = anchors.Select(a => new ScheduleChange(a.Id, a.Day, a.Time, a.EndTime, true, "Giữ nguyên mốc cố định/đã xác nhận/đã có dữ liệu tài chính.")).ToList();
        var plannedCost = t.CostPlans.Where(p => active.All(a => a.Id != p.ActivityId)).Sum(p => p.Amount) + anchors.Sum(a => t.CostPlans.SingleOrDefault(p => p.ActivityId == a.Id)?.Amount ?? a.EstimatedCost);
        var occupied = Enumerable.Range(1, t.Days).ToDictionary(d => d, d => anchors.Where(a => a.Day == d).Select(a => (Start: Minutes(a.Time) - a.TravelMinutes, End: End(a) + a.RestMinutes)).ToList());
        var count = Enumerable.Range(1, t.Days).ToDictionary(d => d, d => anchors.Count(a => a.Day == d && a.Kind is "activity" or "tour"));
        var rest = strategy is "family" or "relaxed" ? 45 : 20;
        var limit = strategy switch { "economy" => 2, "relaxed" => 2, "family" => 2, "experience" => 5, _ => t.Travelers.Any(p => p.Pace == "relaxed") ? 3 : 4 };
        IEnumerable<Activity> optional = active.Where(a => !anchors.Contains(a));
        optional = strategy == "economy" ? optional.OrderBy(a => a.EstimatedCost).ThenBy(a => a.Day).ThenBy(a => a.Time) : optional.OrderBy(a => a.Day).ThenBy(a => a.SortOrder).ThenBy(a => a.Time);
        foreach (var a in optional)
        {
            var placed = false; var duration = Math.Max(1, End(a) - Minutes(a.Time)); var recovery = Math.Max(rest, a.RestMinutes);
            foreach (var day in Enumerable.Range(1, t.Days).OrderBy(d => Math.Abs(d - a.Day)).ThenBy(d => d))
            {
                if ((a.Kind is "activity" or "tour" && count[day] >= limit) || plannedCost + a.EstimatedCost > t.Budget) continue;
                var start = 8 * 60 + 30; var close = 20 * 60 + 30;
                foreach (var anchor in anchors.Where(x => x.Day == day && BudgetEngine.Participants(x.ParticipantIdsJson).Intersect(BudgetEngine.Participants(a.ParticipantIdsJson)).Any()))
                {
                    if (anchor.FixedRole == "arrival") start = Math.Max(start, End(anchor) + Math.Max(rest, anchor.RestMinutes));
                    if (anchor.FixedRole == "departure") close = Math.Min(close, Minutes(anchor.Time) - anchor.TravelMinutes);
                }
                if (a.HoursConfirmed) { start = Math.Max(start, Minutes(a.OpeningTime)); close = Math.Min(close, Minutes(a.ClosingTime)); }
                var blocks = occupied[day].OrderBy(b => b.Start).ToArray();
                foreach (var block in blocks)
                {
                    if (start + duration + recovery <= block.Start) break;
                    if (start < block.End + a.TravelMinutes && start + duration + recovery > block.Start) start = block.End + a.TravelMinutes;
                }
                if (start + duration + recovery > close) continue;
                result.Add(new(a.Id, day, Clock(start), Clock(start + duration), true, $"Phương án {strategy}: dùng thời lượng và di chuyển đã nhập, chừa tối thiểu {rest} phút nghỉ; chưa tối ưu bằng bản đồ."));
                occupied[day].Add((start - a.TravelMinutes, start + duration + recovery)); if (a.Kind is "activity" or "tour") count[day]++; plannedCost += a.EstimatedCost; placed = true; break;
            }
            if (!placed) result.Add(new(a.Id, a.Day, a.Time, a.EndTime, false, "Tạm hoãn vì vượt ngân sách hoặc không còn khung giờ phù hợp; dữ liệu hoạt động vẫn được giữ."));
        }
        return result;
    }
}
