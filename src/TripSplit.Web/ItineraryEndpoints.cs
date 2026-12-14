using Microsoft.EntityFrameworkCore;
using System.Text.Json;

namespace TripSplit;

public static class ItineraryEndpoints
{
    public static void MapItinerary(this RouteGroupBuilder api)
    {
        api.MapGet("/trips/{id}/itinerary", async (string id, AppDb db, HttpContext c) =>
        {
            var t = await TripQueries.Load(db, id, TripQueries.UserId(c));
            return t == null ? Results.NotFound() : Results.Ok(new { version = t.ItineraryVersion, issues = ItineraryEngine.Issues(t),
                source = "user-entered times; no Maps routes verified", strategies = ItineraryEngine.Strategies });
        });
        api.MapPost("/trips/{id}/activities/{aid}/lock", async (string id, string aid, ActivityLockInput input, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db);
            var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); if (t == null) return Results.NotFound();
            if (t.OwnerId != TripQueries.UserId(c)) return Results.Forbid();
            var a = t.Activities.SingleOrDefault(x => x.Id == aid); if (a == null) return Results.NotFound();
            if (a.Version != input.Version) throw new ConflictException("Hoạt động đã thay đổi. Hãy tải lại.");
            if (input.Locked && !ItineraryEngine.Active(a)) throw new ArgumentException("Chỉ khóa hoạt động đang dự kiến, đã xác nhận hoặc hoàn thành.");
            a.Locked = input.Locked; a.Version++; t.ItineraryVersion++;
            TripQueries.Audit(db, id, c, (input.Locked ? "Khóa hoạt động: " : "Mở khóa hoạt động: ") + a.Title);
            await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(new { a.Version });
        });
        api.MapPut("/trips/{id}/itinerary/order", async (string id, ItineraryOrderInput input, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db);
            var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); if (t == null) return Results.NotFound();
            if (input.Version != t.ItineraryVersion) throw new ConflictException("Lịch trình đã thay đổi. Hãy tải lại trước khi sắp xếp.");
            if (input.Items == null || input.Items.Count != t.Activities.Count || input.Items.Select(i => i.Id).Distinct().Count() != t.Activities.Count || input.Items.Any(i => t.Activities.All(a => a.Id != i.Id) || i.Day < 1 || i.Day > t.Days))
                throw new ArgumentException("Cần gửi đầy đủ hoạt động của chuyến đi với ngày hợp lệ.");
            for (var i = 0; i < input.Items.Count; i++)
            {
                var item = input.Items[i]; var a = t.Activities.Single(a => a.Id == item.Id);
                if (a.Day != item.Day && ItineraryEngine.Anchor(t, a)) throw new ConflictException("Không di chuyển ngày của mốc cố định hoặc hoạt động có dữ liệu tài chính.");
                // Reordering changes list order only. It never silently changes a locked time.
                if (a.Locked && a.SortOrder != i) continue;
                if (a.Day != item.Day || a.SortOrder != i) { a.Day = item.Day; a.SortOrder = i; a.Version++; }
            }
            t.ItineraryVersion++; TripQueries.Audit(db, id, c, "Sắp xếp danh sách hoạt động; giữ nguyên giờ");
            await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(new { version = t.ItineraryVersion, issues = ItineraryEngine.Issues(t) });
        });
        api.MapPost("/trips/{id}/activities/{aid}/copy", async (string id, string aid, ActivityCopyInput input, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db);
            var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); if (t == null) return Results.NotFound();
            var source = t.Activities.SingleOrDefault(x => x.Id == aid); if (source == null) return Results.NotFound();
            if (t.ItineraryVersion != input.Version) throw new ConflictException("Lịch trình đã thay đổi. Hãy tải lại.");
            if (t.Activities.Count >= 100) throw new ArgumentException("Tối đa 100 hoạt động.");
            var payload = new ActivityInput(input.Day, input.Time, source.Title[..Math.Min(185, source.Title.Length)] + " (bản sao)", source.Location, source.Description, source.Reason, source.EstimatedCost,
                BudgetEngine.Participants(source.ParticipantIdsJson), source.Category, input.EndTime, source.TravelMinutes, source.RestMinutes, source.Notes,
                Status: "planned", Kind: source.Kind);
            Validation.Activity(payload, t);
            var a = new Activity { TripId = id, Day = input.Day, Time = input.Time, Title = payload.Title, Location = source.Location, Description = source.Description,
                Reason = source.Reason, EstimatedCost = source.EstimatedCost, ParticipantIdsJson = source.ParticipantIdsJson, Category = source.Category, SortOrder = t.Activities.Count };
            ItineraryEngine.Set(a, payload); db.Activities.Add(a); t.ItineraryVersion++;
            TripQueries.Audit(db, id, c, "Sao chép hoạt động (không sao chép booking/thanh toán): " + source.Title);
            await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(new { a.Id });
        });
        api.MapPost("/trips/{id}/itinerary/proposals", async (string id, ProposalInput input, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db);
            var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); if (t == null) return Results.NotFound();
            var changes = ItineraryEngine.Propose(t, input.Strategy);
            var included = changes.Where(x => x.Included).Select(x => x.ActivityId).ToHashSet();
            var after = t.Activities.Where(a => included.Contains(a.Id)).Sum(a => t.CostPlans.SingleOrDefault(p => p.ActivityId == a.Id)?.Amount ?? a.EstimatedCost) + t.CostPlans.Where(p => p.ActivityId == null || !ItineraryEngine.Active(t.Activities.Single(a => a.Id == p.ActivityId))).Sum(p => p.Amount);
            var summary = $"Phương án {input.Strategy}: giữ {included.Count} hoạt động, tạm hoãn {changes.Count(x => !x.Included)}; dự kiến {after:N0} đ. Chỉ dùng thời lượng/di chuyển người dùng nhập, chưa có dữ liệu tuyến đường thực tế.";
            var proposal = new ItineraryProposal { TripId = id, AccountId = TripQueries.UserId(c), BaseVersion = t.ItineraryVersion, Fingerprint = ItineraryEngine.Fingerprint(t), Strategy = input.Strategy, Json = JsonSerializer.Serialize(changes), Summary = summary };
            var previous = await db.ItineraryProposals.Where(x => x.TripId == id && x.AccountId == proposal.AccountId).OrderByDescending(x => x.CreatedAt).Skip(49).ToListAsync();
            db.ItineraryProposals.RemoveRange(previous);
            db.ItineraryProposals.Add(proposal); await db.SaveChangesAsync(); await tx.CommitAsync();
            return Results.Ok(new { proposal.Id, proposal.Strategy, proposal.BaseVersion, proposal.Summary, beforePlanned = BudgetEngine.Calculate(t).Planned, afterPlanned = after, changes });
        }).RequireRateLimiting("itinerary");
        api.MapPost("/trips/{id}/itinerary/proposals/{pid}/apply", async (string id, string pid, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db);
            var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); if (t == null) return Results.NotFound();
            var uid = TripQueries.UserId(c);
            var proposal = await db.ItineraryProposals.SingleOrDefaultAsync(x => x.Id == pid && x.TripId == id && x.AccountId == uid); if (proposal == null) return Results.NotFound();
            if (proposal.Applied || proposal.CreatedAt < DateTime.UtcNow.AddHours(-24) || proposal.BaseVersion != t.ItineraryVersion || proposal.Fingerprint != ItineraryEngine.Fingerprint(t))
                throw new ConflictException("Đề xuất đã áp dụng, quá hạn hoặc dữ liệu nhóm/ngân sách/lịch đã thay đổi. Hãy tạo lại.");
            var changes = JsonSerializer.Deserialize<List<ScheduleChange>>(proposal.Json)!;
            foreach (var change in changes)
            {
                var a = t.Activities.Single(x => x.Id == change.ActivityId);
                if (ItineraryEngine.Anchor(t, a))
                {
                    if (!change.Included || change.Day != a.Day || change.Time != a.Time || change.EndTime != a.EndTime) throw new ConflictException("Đề xuất không được thay đổi mốc cố định.");
                    continue;
                }
                a.Day = change.Day; a.Time = change.Time; a.EndTime = change.EndTime; a.Status = change.Included ? "planned" : "deferred"; a.Version++;
            }
            var issues = ItineraryEngine.Issues(t);
            if (issues.Any(x => x.Code is "overlap" or "outside_opening" or "outside_trip")) throw new ConflictException("Đề xuất còn xung đột bắt buộc; chưa lưu thay đổi.");
            t.ItineraryVersion++; proposal.Applied = true; TripQueries.Audit(db, id, c, "Xác nhận phương án lịch trình: " + proposal.Strategy);
            await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(new { version = t.ItineraryVersion, issues });
        }).RequireRateLimiting("itinerary");
    }
}
