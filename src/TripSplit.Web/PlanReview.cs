using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace TripSplit;

public sealed class PlanSuggestion
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public ActivityInput Activity { get; set; } = null!;
    public List<string> RejectedTitles { get; set; } = [];
}
public sealed class PlanReviewState
{
    public int Format { get; set; } = 1;
    public int Revision { get; set; } = 1;
    public string Fingerprint { get; set; } = "";
    public string Instructions { get; set; } = "";
    public List<PlanSuggestion> Items { get; set; } = [];
    public List<PlanChoice> AppliedChoices { get; set; } = [];
}
public record PlanChoice(string ItemId, string Action, string? ReplaceActivityId = null);
public record PlanApply(int Revision, bool Acknowledged, List<PlanChoice>? Choices);
public record PlanReroll(int Revision, string ItemId, string Feedback = "");
public record PlanWalletLink(string Id, int Version, string? ActivityId);
public static class PlanReview
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    public static Task<List<PlanWalletLink>> WalletLinks(AppDb db, string tripId) => db.Wallet.Where(d => d.TripId == tripId)
        .OrderBy(d => d.Id).Select(d => new PlanWalletLink(d.Id, d.Version, d.ActivityId)).ToListAsync();
    public static string Fingerprint(Trip t, List<PlanWalletLink> wallet) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(
        JsonSerializer.Serialize(new { t.Name, t.Destination, t.StartDate, t.Days, baseline = ItineraryEngine.Fingerprint(t),
            activities = t.Activities.OrderBy(a => a.Id).Select(a => new { a.Id, a.Version, a.Day, a.Time, a.Status, a.Title, a.Location, a.EstimatedCost,
                a.BookingInfo, a.GooglePlaceId, feedback = a.Feedback.OrderBy(f => f.Id).Select(f => new { f.Id, f.Vote, f.Comment }) }), wallet }, Json))));
    public static PlanReviewState Read(PlanDraft draft)
    {
        if (!draft.Json.TrimStart().StartsWith('{')) throw new ConflictException("Bản gợi ý dùng định dạng cũ. Hãy tạo lại để chọn từng mục an toàn.");
        var state = JsonSerializer.Deserialize<PlanReviewState>(draft.Json, Json);
        return state is { Format: 1, Items.Count: > 0 and <= 45 } ? state : throw new ConflictException("Bản gợi ý không còn hợp lệ. Hãy tạo lại.");
    }
    public static void Fresh(PlanDraft draft, PlanReviewState state, Trip t, List<PlanWalletLink> wallet, int? revision = null)
    {
        if (draft.Applied || draft.CreatedAt < DateTime.UtcNow.AddHours(-24) || state.Fingerprint != Fingerprint(t, wallet) || revision.HasValue && state.Revision != revision)
            throw new ConflictException("Bản gợi ý đã áp dụng, đã đổi hoặc dữ liệu chuyến đi đã thay đổi. Hãy tạo lại/xem lại trước khi xác nhận.");
    }
    public static string? Protected(Trip t, Activity a, List<PlanWalletLink> wallet) =>
        ItineraryEngine.Anchor(t, a) || !ItineraryEngine.Active(a) || !string.IsNullOrWhiteSpace(a.BookingInfo) || wallet.Any(w => w.ActivityId == a.Id)
            ? "Mốc cố định, đã xác nhận/hoàn thành, đã hoãn/hủy, có booking, hồ sơ hoặc dữ liệu tài chính." : null;
    public static object View(PlanDraft draft, PlanReviewState state, Trip t, List<PlanWalletLink> wallet, string userId) => new
    {
        draft.Id, draft.Source, state.Revision, items = state.Items.Select(i => new { i.Id, i.Activity, rerollCount = i.RejectedTitles.Count }),
        activities = state.Items.Select(i => i.Activity), budget = t.Budget, basePlanned = BudgetEngine.Calculate(t).Planned,
        targets = t.Activities.OrderBy(a => a.Day).ThenBy(a => a.Time).Select(a => new { a.Id, a.Day, a.Time, a.Title, a.EstimatedCost,
            canReplace = t.OwnerId == userId && Protected(t, a, wallet) == null,
            blockedReason = t.OwnerId != userId ? "Chỉ chủ nhóm được xác nhận thay hoạt động." : Protected(t, a, wallet) }),
        notice = "Chọn từng gợi ý để thêm mới hoặc thay một hoạt động. Khi thay, hoạt động cũ được giữ và tạm hoãn. Giá, giờ mở cửa và lộ trình chưa được xác minh. Chưa có thay đổi nào cho đến khi xác nhận."
    };
    public static List<(PlanSuggestion Item, Activity? Target)> Choices(PlanReviewState state, PlanApply input, Trip t, List<PlanWalletLink> wallet)
    {
        if (!input.Acknowledged || input.Choices is not { Count: > 0 and <= 45 } || input.Choices.Count > state.Items.Count ||
            input.Choices.Any(c => c == null) || input.Choices.Select(c => c.ItemId).Distinct().Count() != input.Choices.Count)
            throw new ArgumentException("Chọn ít nhất một gợi ý, không trùng mục và đánh dấu đã rà soát.");
        var result = new List<(PlanSuggestion, Activity?)>(); var replacements = new HashSet<string>();
        foreach (var choice in input.Choices)
        {
            var item = state.Items.SingleOrDefault(i => i.Id == choice.ItemId) ?? throw new ArgumentException("Gợi ý không thuộc bản xem trước này.");
            if (choice.Action is not ("add" or "replace")) throw new ArgumentException("Chọn thêm mới hoặc thay hoạt động.");
            Activity? target = null;
            if (choice.Action == "replace")
            {
                target = t.Activities.SingleOrDefault(a => a.Id == choice.ReplaceActivityId) ?? throw new ArgumentException("Hoạt động cần thay không thuộc chuyến đi.");
                if (Protected(t, target, wallet) is {} reason) throw new ConflictException("Không thể thay hoạt động này: " + reason);
                if (!replacements.Add(target.Id)) throw new ArgumentException("Mỗi hoạt động hiện có chỉ được thay một lần trong một xác nhận.");
            }
            else if (!string.IsNullOrEmpty(choice.ReplaceActivityId)) throw new ArgumentException("Thêm mới không được kèm hoạt động cần thay.");
            Validation.Activity(item.Activity, t); result.Add((item, target));
        }
        if (t.Activities.Count + result.Count > 100) throw new ArgumentException("Lịch vượt 100 hoạt động, bao gồm các hoạt động cũ được giữ để đối chiếu.");
        // Replacement targets cannot have cost plans, so their unlinked estimates can be subtracted exactly once.
        var after = checked(BudgetEngine.Calculate(t).Planned + result.Sum(x => x.Item1.Activity.EstimatedCost) - result.Sum(x => x.Item2?.EstimatedCost ?? 0));
        if (after > t.Budget) throw new ArgumentException("Dự kiến sau khi áp dụng vượt ngân sách chuyến đi. Hãy chọn ít mục hơn hoặc thay một hoạt động khác.");
        return result;
    }
    public static Activity NewActivity(string tripId, ActivityInput input, string source, int order)
    {
        var a = Planner.DraftActivity(input);
        return new Activity { TripId = tripId, Day = a.Day, Time = a.Time, Title = a.Title.Trim(), Location = a.Location?.Trim() ?? "",
            Description = a.Description?.Trim() ?? "", Reason = a.Reason?.Trim() ?? "", EstimatedCost = a.EstimatedCost,
            ParticipantIdsJson = JsonSerializer.Serialize(a.ParticipantIds), Source = source, Category = a.Category, SortOrder = order };
    }
}

public static class PlanEndpoints
{
    public static void MapPlans(this RouteGroupBuilder api)
    {
        api.MapPost("/trips/{id}/plan", async (string id, PlanInput input, AppDb db, HttpContext c, Planner planner, CancellationToken ct) =>
        {
            var uid = TripQueries.UserId(c); var t = await TripQueries.Load(db, id, uid); if (t == null) return Results.NotFound();
            if (t.Travelers.Count == 0) throw new ArgumentException("Thêm ít nhất một hồ sơ người đi trước.");
            var instructions = Validation.Text(input.Instructions, "Yêu cầu", 1500, true);
            var wallet = await PlanReview.WalletLinks(db, id); var fingerprint = PlanReview.Fingerprint(t, wallet);
            var activities = await planner.Generate(t, input, ct);
            if (activities.Count is < 1 or > 45) throw new ArgumentException("Một bản gợi ý cần từ 1–45 mục.");
            foreach (var activity in activities) Validation.Activity(Planner.DraftActivity(activity), t);
            db.ChangeTracker.Clear(); using var tx = await BudgetEndpoints.Write(db);
            t = await TripQueries.Load(db, id, uid); if (t == null) return Results.NotFound();
            wallet = await PlanReview.WalletLinks(db, id);
            if (fingerprint != PlanReview.Fingerprint(t, wallet)) throw new ConflictException("Dữ liệu chuyến đi thay đổi khi tạo gợi ý. Hãy tạo lại.");
            var state = new PlanReviewState { Fingerprint = fingerprint, Instructions = instructions,
                Items = activities.Select(a => new PlanSuggestion { Activity = Planner.DraftActivity(a) }).ToList() };
            var draft = new PlanDraft { TripId = id, AccountId = uid, Source = input.UseAi ? "gemini" : "rules", Json = JsonSerializer.Serialize(state, PlanReview.Json) };
            db.Drafts.Add(draft); await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
            return Results.Ok(PlanReview.View(draft, state, t, wallet, uid));
        }).RequireRateLimiting("ai");
        api.MapGet("/trips/{id}/plan/{draftId}", async (string id, string draftId, AppDb db, HttpContext c) =>
        {
            var uid = TripQueries.UserId(c); var t = await TripQueries.Load(db, id, uid); if (t == null) return Results.NotFound();
            var draft = await db.Drafts.SingleOrDefaultAsync(d => d.Id == draftId && d.TripId == id && d.AccountId == uid); if (draft == null) return Results.NotFound();
            var state = PlanReview.Read(draft); var wallet = await PlanReview.WalletLinks(db, id); PlanReview.Fresh(draft, state, t, wallet);
            return Results.Ok(PlanReview.View(draft, state, t, wallet, uid));
        });
        api.MapPost("/trips/{id}/plan/{draftId}/reroll", async (string id, string draftId, PlanReroll input, AppDb db, HttpContext c, Planner planner, CancellationToken ct) =>
        {
            var uid = TripQueries.UserId(c); var t = await TripQueries.Load(db, id, uid); if (t == null) return Results.NotFound();
            var draft = await db.Drafts.SingleOrDefaultAsync(d => d.Id == draftId && d.TripId == id && d.AccountId == uid); if (draft == null) return Results.NotFound();
            var state = PlanReview.Read(draft); var wallet = await PlanReview.WalletLinks(db, id); PlanReview.Fresh(draft, state, t, wallet, input.Revision);
            var item = state.Items.SingleOrDefault(i => i.Id == input.ItemId) ?? throw new ArgumentException("Gợi ý không thuộc bản xem trước.");
            var feedback = Validation.Text(input.Feedback, "Yêu cầu gợi ý khác", 500, true);
            if (item.RejectedTitles.Count >= 10) throw new ConflictException("Đã đổi mục này 10 lần. Hãy tạo bản gợi ý mới với yêu cầu rõ hơn.");
            var alternative = await planner.Reconsider(t, item.Activity, state.Items.Where(i => i.Id != item.Id).Select(i => i.Activity).ToArray(),
                item.RejectedTitles, state.Instructions, feedback, draft.Source == "gemini", ct);
            db.ChangeTracker.Clear(); using var tx = await BudgetEndpoints.Write(db);
            t = await TripQueries.Load(db, id, uid); if (t == null) return Results.NotFound();
            draft = await db.Drafts.SingleOrDefaultAsync(d => d.Id == draftId && d.TripId == id && d.AccountId == uid); if (draft == null) return Results.NotFound();
            state = PlanReview.Read(draft); wallet = await PlanReview.WalletLinks(db, id); PlanReview.Fresh(draft, state, t, wallet, input.Revision);
            item = state.Items.Single(i => i.Id == input.ItemId); item.RejectedTitles.Add(item.Activity.Title); item.Activity = alternative;
            state.Revision++; draft.Json = JsonSerializer.Serialize(state, PlanReview.Json);
            await db.SaveChangesAsync(ct); await tx.CommitAsync(ct); return Results.Ok(PlanReview.View(draft, state, t, wallet, uid));
        }).RequireRateLimiting("ai");
        api.MapPost("/trips/{id}/plan/{draftId}/apply", async (string id, string draftId, PlanApply input, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db);
            var uid = TripQueries.UserId(c); var t = await TripQueries.Load(db, id, uid); if (t == null) return Results.NotFound();
            var draft = await db.Drafts.SingleOrDefaultAsync(d => d.Id == draftId && d.TripId == id && d.AccountId == uid); if (draft == null) return Results.NotFound();
            var state = PlanReview.Read(draft); var wallet = await PlanReview.WalletLinks(db, id); PlanReview.Fresh(draft, state, t, wallet, input.Revision);
            if (input.Choices?.Any(x => x?.Action == "replace") == true && t.OwnerId != uid) return Results.Forbid();
            var selected = PlanReview.Choices(state, input, t, wallet); var offset = t.Activities.Count;
            foreach (var (item, target) in selected)
            {
                if (target != null) { target.Status = "deferred"; target.Version++; }
                db.Activities.Add(PlanReview.NewActivity(id, item.Activity, draft.Source, offset++));
            }
            state.AppliedChoices = input.Choices!; draft.Json = JsonSerializer.Serialize(state, PlanReview.Json);
            draft.Applied = true; t.ItineraryVersion++;
            TripQueries.Audit(db, id, c, $"Xác nhận {selected.Count} gợi ý; thay {selected.Count(x => x.Target != null)} hoạt động bằng tạm hoãn bản cũ.");
            await db.SaveChangesAsync(); await tx.CommitAsync();
            return Results.Ok(new { added = selected.Count, replaced = selected.Count(x => x.Target != null), skipped = state.Items.Count - selected.Count });
        });
    }
}
