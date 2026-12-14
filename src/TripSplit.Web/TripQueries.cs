using System.Security.Claims;
using Microsoft.EntityFrameworkCore;

namespace TripSplit;

public static class TripQueries
{
    public static string UserId(HttpContext context) => context.User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    public static IQueryable<Trip> Visible(AppDb db, string userId) => db.Trips.Where(t =>
        t.OwnerId == userId || db.Access.Any(a => a.TripId == t.Id && a.AccountId == userId));
    public static Task<Trip?> Load(AppDb db, string id, string userId) => Visible(db, userId).AsSplitQuery()
        .Include(t => t.Travelers).Include(t => t.Activities).ThenInclude(a => a.Feedback)
        .Include(t => t.Expenses).ThenInclude(e => e.Shares).Include(t => t.Settlements)
        .Include(t => t.BudgetAllocations).Include(t => t.CostPlans).SingleOrDefaultAsync(t => t.Id == id);
    public static void Audit(AppDb db, string tripId, HttpContext context, string action) => db.Audit.Add(new()
    { TripId = tripId, Actor = context.User.Identity!.Name!, Action = action });
}
