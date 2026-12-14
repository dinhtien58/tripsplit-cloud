using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace TripSplit;

public static class BudgetEndpoints
{
    public static void MapBudget(this RouteGroupBuilder api)
    {
        api.MapGet("/trips/{id}/budget", async (string id, AppDb db, HttpContext context) =>
        {
            var trip = await TripQueries.Load(db, id, TripQueries.UserId(context));
            return trip is null ? Results.NotFound() : Results.Ok(BudgetEngine.Calculate(trip));
        });
        api.MapPut("/trips/{id}/budget", async (string id, BudgetInput input, AppDb db, HttpContext context) =>
        {
            using var tx = await Write(db);
            var trip = await TripQueries.Load(db, id, TripQueries.UserId(context)); if (trip is null) return Results.NotFound();
            if (trip.OwnerId != TripQueries.UserId(context)) return Results.Forbid();
            if (input.Version != trip.BudgetVersion) return Results.Conflict(new { error = "Ngân sách đã thay đổi. Hãy tải lại trước khi lưu." });
            Validation.Amount(input.Total);
            if (input.Allocations is null || input.Allocations.Count > 50) throw new ArgumentException("Danh sách phân bổ không hợp lệ.");
            if (input.Allocations.Select(x => (x.Dimension, x.Key)).Distinct().Count() != input.Allocations.Count) throw new ArgumentException("Phân bổ ngân sách bị trùng.");
            foreach (var allocation in input.Allocations)
            {
                Validation.Amount(allocation.Amount, true);
                var valid = allocation.Dimension switch
                {
                    "day" => int.TryParse(allocation.Key, out var day) && day.ToString() == allocation.Key && day >= 1 && day <= trip.Days,
                    "member" => trip.Travelers.Any(p => p.Id == allocation.Key),
                    "category" => BudgetEngine.Categories.ContainsKey(allocation.Key ?? ""),
                    _ => false
                };
                if (!valid) throw new ArgumentException("Phân bổ ngày, người hoặc danh mục không thuộc chuyến đi.");
            }
            if (input.Allocations.GroupBy(x => x.Dimension).Any(g => g.Sum(x => x.Amount) > input.Total))
                throw new ArgumentException("Tổng phân bổ trong từng nhóm ngày/người/danh mục không được vượt tổng ngân sách.");
            db.BudgetAllocations.RemoveRange(trip.BudgetAllocations);
            await db.SaveChangesAsync(); // Release unique keys before reinserting updated allocations, in one transaction.
            trip.Budget = input.Total; trip.BudgetVersion++;
            db.BudgetAllocations.AddRange(input.Allocations.Select(a => new BudgetAllocation { TripId = id, Dimension = a.Dimension, Key = a.Key, Amount = a.Amount }));
            TripQueries.Audit(db, id, context, "Cập nhật tổng và phân bổ ngân sách");
            await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(new { version = trip.BudgetVersion });
        });
        api.MapPost("/trips/{id}/cost-plans", async (string id, CostPlanInput input, AppDb db, HttpContext context) =>
        {
            using var tx = await Write(db);
            var trip = await TripQueries.Load(db, id, TripQueries.UserId(context)); if (trip is null) return Results.NotFound();
            Validation.Text(input.RequestId, "Mã thao tác", 100);
            var existing = trip.CostPlans.FirstOrDefault(p => p.RequestId == input.RequestId);
            if (existing != null) return Results.Ok(new { existing.Id });
            if (trip.CostPlans.Count >= 500) throw new ArgumentException("Tối đa 500 khoản dự kiến mỗi chuyến đi.");
            Validate(input, trip);
            if (input.ActivityId != null && trip.CostPlans.Any(p => p.ActivityId == input.ActivityId)) return Results.Conflict(new { error = "Hoạt động này đã có khoản dự kiến riêng." });
            var p = new CostPlan { TripId = id, CreatedBy = TripQueries.UserId(context), RequestId = input.RequestId };
            Set(p, input); db.CostPlans.Add(p); TripQueries.Audit(db, id, context, "Thêm khoản dự kiến: " + p.Title);
            await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(new { p.Id });
        });
        api.MapPut("/trips/{id}/cost-plans/{pid}", async (string id, string pid, CostPlanInput input, AppDb db, HttpContext context) =>
        {
            using var tx = await Write(db);
            var trip = await TripQueries.Load(db, id, TripQueries.UserId(context)); if (trip is null) return Results.NotFound();
            var p = trip.CostPlans.SingleOrDefault(x => x.Id == pid); if (p == null) return Results.NotFound();
            if (p.CreatedBy != TripQueries.UserId(context) && trip.OwnerId != TripQueries.UserId(context)) return Results.Forbid();
            if (p.Version != input.Version) return Results.Conflict(new { error = "Khoản dự kiến đã thay đổi. Hãy tải lại dữ liệu." });
            Validate(input, trip);
            if (input.ActivityId != null && trip.CostPlans.Any(x => x.Id != pid && x.ActivityId == input.ActivityId)) return Results.Conflict(new { error = "Hoạt động đã được liên kết với khoản dự kiến khác." });
            if (trip.Expenses.Any(e => e.CostPlanId == pid) && (p.Day != input.Day || p.Category != input.Category || p.Scope != input.Scope || p.ActivityId != input.ActivityId ||
                !BudgetEngine.Participants(p.ParticipantIdsJson).Order().SequenceEqual(input.ParticipantIds.Order())))
                return Results.Conflict(new { error = "Khoản dự kiến đã có thanh toán. Chỉ sửa tên, số dự kiến và ghi chú để giữ phân bổ nhất quán." });
            Set(p, input); p.Version++; TripQueries.Audit(db, id, context, "Cập nhật khoản dự kiến: " + p.Title);
            await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(new { p.Version });
        });
        api.MapDelete("/trips/{id}/cost-plans/{pid}", async (string id, string pid, AppDb db, HttpContext context) =>
        {
            using var tx = await Write(db);
            var trip = await TripQueries.Load(db, id, TripQueries.UserId(context)); if (trip is null) return Results.NotFound();
            var p = trip.CostPlans.SingleOrDefault(x => x.Id == pid); if (p == null) return Results.NotFound();
            if (p.CreatedBy != TripQueries.UserId(context) && trip.OwnerId != TripQueries.UserId(context)) return Results.Forbid();
            if (trip.Expenses.Any(e => e.CostPlanId == pid)) return Results.Conflict(new { error = "Khoản này đã có tiền thanh toán; không xóa dự kiến." });
            db.CostPlans.Remove(p); TripQueries.Audit(db, id, context, "Xóa khoản dự kiến: " + p.Title);
            await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok();
        });
    }
    public static async Task<SqliteTransaction> Write(AppDb db)
    {
        await db.Database.OpenConnectionAsync();
        var transaction = ((SqliteConnection)db.Database.GetDbConnection()).BeginTransaction(deferred: false);
        await db.Database.UseTransactionAsync(transaction); return transaction;
    }
    private static void Validate(CostPlanInput input, Trip trip)
    {
        Validation.Text(input.Title, "Tên khoản dự kiến"); Validation.Text(input.Notes, "Ghi chú", 1000, true);
        Validation.Amount(input.Amount); BudgetEngine.ValidateMeta(input.Category, input.Day, input.Scope, input.ParticipantIds, trip);
        if (input.ActivityId != null && trip.Activities.All(a => a.Id != input.ActivityId)) throw new ArgumentException("Hoạt động liên kết không thuộc chuyến đi.");
    }
    private static void Set(CostPlan p, CostPlanInput input)
    {
        p.Title = input.Title.Trim(); p.Amount = input.Amount; p.Day = input.Day; p.Category = input.Category; p.Scope = input.Scope;
        p.ParticipantIdsJson = System.Text.Json.JsonSerializer.Serialize(input.ParticipantIds);
        p.ActivityId = input.ActivityId; p.Notes = input.Notes?.Trim() ?? "";
    }
}
