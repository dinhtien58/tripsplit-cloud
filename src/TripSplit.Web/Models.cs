using Microsoft.EntityFrameworkCore;

namespace TripSplit;

public class Account
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Email { get; set; } = "";
    public string Name { get; set; } = "";
    public string PasswordHash { get; set; } = "";
}
public class Trip
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string OwnerId { get; set; } = "";
    public string Name { get; set; } = "";
    public string Destination { get; set; } = "";
    public string StartDate { get; set; } = "";
    public int Days { get; set; } = 3;
    public long Budget { get; set; }
    public int BudgetVersion { get; set; }
    public int ItineraryVersion { get; set; }
    public string InviteCode { get; set; } = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(12));
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public List<Traveler> Travelers { get; set; } = [];
    public List<Activity> Activities { get; set; } = [];
    public List<Expense> Expenses { get; set; } = [];
    public List<Settlement> Settlements { get; set; } = [];
    public List<BudgetAllocation> BudgetAllocations { get; set; } = [];
    public List<CostPlan> CostPlans { get; set; } = [];
}
public class TripAccess
{
    public string TripId { get; set; } = "";
    public string AccountId { get; set; } = "";
    public Trip Trip { get; set; } = null!;
    public Account Account { get; set; } = null!;
}
public class Traveler
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public string Name { get; set; } = "";
    public int Age { get; set; } = 25;
    public string Interests { get; set; } = "";
    public string Pace { get; set; } = "balanced";
    public int WalkMinutes { get; set; } = 30;
    public string Dietary { get; set; } = "";
    public string Avoid { get; set; } = "";
}
public class Activity
{
    public string GooglePlaceId { get; set; } = "";
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public int Day { get; set; } = 1;
    public string Time { get; set; } = "09:00";
    public string Title { get; set; } = "";
    public string Location { get; set; } = "";
    public string Description { get; set; } = "";
    public string Reason { get; set; } = "";
    public long EstimatedCost { get; set; }
    public string Category { get; set; } = "activities";
    public string ParticipantIdsJson { get; set; } = "[]";
    public string Source { get; set; } = "manual";
    public string EndTime { get; set; } = "";
    public int TravelMinutes { get; set; }
    public int RestMinutes { get; set; }
    public string Notes { get; set; } = "";
    public string BookingInfo { get; set; } = "";
    public string Status { get; set; } = "planned";
    public string Kind { get; set; } = "activity";
    public string FixedRole { get; set; } = "none";
    public bool Locked { get; set; }
    public int SortOrder { get; set; }
    public int Version { get; set; } = 1;
    public string OpeningTime { get; set; } = "";
    public string ClosingTime { get; set; } = "";
    public string HoursSource { get; set; } = "";
    public bool HoursConfirmed { get; set; }
    public List<Feedback> Feedback { get; set; } = [];
}
public class Feedback
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string ActivityId { get; set; } = "";
    public string AccountId { get; set; } = "";
    public string Author { get; set; } = "";
    public string Vote { get; set; } = "like";
    public string Comment { get; set; } = "";
}
public class Expense
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public string? ActivityId { get; set; }
    public string Title { get; set; } = "";
    public long Amount { get; set; }
    public string PaidBy { get; set; } = "";
    public string Category { get; set; } = "other";
    public int Day { get; set; } = 1;
    public string Scope { get; set; } = "shared";
    public string? CostPlanId { get; set; }
    public string CreatedBy { get; set; } = "";
    public string RequestId { get; set; } = Guid.NewGuid().ToString("N");
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public List<ExpenseShare> Shares { get; set; } = [];
}
public class ExpenseShare
{
    public string ExpenseId { get; set; } = "";
    public string TravelerId { get; set; } = "";
    public long Amount { get; set; }
}
public class Settlement
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public string FromId { get; set; } = "";
    public string ToId { get; set; } = "";
    public long Amount { get; set; }
    public string RequestId { get; set; } = Guid.NewGuid().ToString("N");
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
public class PlanDraft
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public string AccountId { get; set; } = "";
    public string Json { get; set; } = "[]";
    public string Source { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool Applied { get; set; }
}
public class AuditEntry
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public string Actor { get; set; } = "";
    public string Action { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
public class BudgetAllocation
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public string Dimension { get; set; } = "category";
    public string Key { get; set; } = "";
    public long Amount { get; set; }
}
public class ItineraryProposal
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public string AccountId { get; set; } = "";
    public string Strategy { get; set; } = "balanced";
    public string Fingerprint { get; set; } = "";
    public int BaseVersion { get; set; }
    public string Json { get; set; } = "[]";
    public string Summary { get; set; } = "";
    public bool Applied { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
public class CostPlan
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public string Title { get; set; } = "";
    public long Amount { get; set; }
    public int Day { get; set; } = 1;
    public string Category { get; set; } = "other";
    public string Scope { get; set; } = "shared";
    public string ParticipantIdsJson { get; set; } = "[]";
    public string? ActivityId { get; set; }
    public string Notes { get; set; } = "";
    public string CreatedBy { get; set; } = "";
    public string RequestId { get; set; } = "";
    public int Version { get; set; } = 1;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
public class ImportDraft
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public string AccountId { get; set; } = "";
    public string SourceName { get; set; } = "";
    public string SourceHash { get; set; } = "";
    public string Fingerprint { get; set; } = "";
    public string Json { get; set; } = "";
    public bool Applied { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
public class AppDb(DbContextOptions<AppDb> options) : DbContext(options)
{
    public DbSet<TripEvent> Events => Set<TripEvent>();
    public override int SaveChanges(bool acceptAllChangesOnSuccess) { TripEvents.Capture(this); return base.SaveChanges(acceptAllChangesOnSuccess); }
    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    { TripEvents.Capture(this); return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken); }
    public DbSet<ChecklistItem> Checklist => Set<ChecklistItem>();
    public DbSet<WalletDocument> Wallet => Set<WalletDocument>();
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<Trip> Trips => Set<Trip>();
    public DbSet<TripAccess> Access => Set<TripAccess>();
    public DbSet<Traveler> Travelers => Set<Traveler>();
    public DbSet<Activity> Activities => Set<Activity>();
    public DbSet<Feedback> Feedback => Set<Feedback>();
    public DbSet<Expense> Expenses => Set<Expense>();
    public DbSet<ExpenseShare> Shares => Set<ExpenseShare>();
    public DbSet<Settlement> Settlements => Set<Settlement>();
    public DbSet<PlanDraft> Drafts => Set<PlanDraft>();
    public DbSet<AuditEntry> Audit => Set<AuditEntry>();
    public DbSet<BudgetAllocation> BudgetAllocations => Set<BudgetAllocation>();
    public DbSet<CostPlan> CostPlans => Set<CostPlan>();
    public DbSet<ItineraryProposal> ItineraryProposals => Set<ItineraryProposal>();
    public DbSet<ImportDraft> ImportDrafts => Set<ImportDraft>();
    protected override void OnModelCreating(ModelBuilder m)
    {
        m.ConfigureTravel();
        m.Entity<TripEvent>().HasOne<Trip>().WithMany().HasForeignKey(x => x.TripId);
        m.Entity<TripEvent>().HasIndex(x => new { x.TripId, x.Id });
        m.Entity<TripEvent>().HasIndex(x => new { x.PublishedAt, x.Id });
        m.Entity<Account>().HasIndex(x => x.Email).IsUnique();
        m.Entity<Trip>().HasIndex(x => x.InviteCode).IsUnique();
        m.Entity<TripAccess>().HasKey(x => new { x.TripId, x.AccountId });
        m.Entity<ExpenseShare>().HasKey(x => new { x.ExpenseId, x.TravelerId });
        m.Entity<Feedback>().HasIndex(x => new { x.ActivityId, x.AccountId }).IsUnique();
        m.Entity<Expense>().HasIndex(x => new { x.TripId, x.RequestId }).IsUnique();
        m.Entity<Settlement>().HasIndex(x => new { x.TripId, x.RequestId }).IsUnique();
        m.Entity<Traveler>().HasOne<Trip>().WithMany(x => x.Travelers).HasForeignKey(x => x.TripId);
        m.Entity<Activity>().HasOne<Trip>().WithMany(x => x.Activities).HasForeignKey(x => x.TripId);
        m.Entity<Expense>().HasOne<Trip>().WithMany(x => x.Expenses).HasForeignKey(x => x.TripId);
        m.Entity<Settlement>().HasOne<Trip>().WithMany(x => x.Settlements).HasForeignKey(x => x.TripId);
        m.Entity<Feedback>().HasOne<Activity>().WithMany(x => x.Feedback).HasForeignKey(x => x.ActivityId);
        m.Entity<ExpenseShare>().HasOne<Expense>().WithMany(x => x.Shares).HasForeignKey(x => x.ExpenseId);
        m.Entity<ExpenseShare>().HasOne<Traveler>().WithMany().HasForeignKey(x => x.TravelerId).OnDelete(DeleteBehavior.Restrict);
        m.Entity<Expense>().HasOne<Traveler>().WithMany().HasForeignKey(x => x.PaidBy).OnDelete(DeleteBehavior.Restrict);
        m.Entity<Settlement>().HasOne<Traveler>().WithMany().HasForeignKey(x => x.FromId).OnDelete(DeleteBehavior.Restrict);
        m.Entity<Settlement>().HasOne<Traveler>().WithMany().HasForeignKey(x => x.ToId).OnDelete(DeleteBehavior.Restrict);
        m.Entity<PlanDraft>().HasOne<Trip>().WithMany().HasForeignKey(x => x.TripId);
        m.Entity<AuditEntry>().HasOne<Trip>().WithMany().HasForeignKey(x => x.TripId);
        m.Entity<BudgetAllocation>().HasOne<Trip>().WithMany(x => x.BudgetAllocations).HasForeignKey(x => x.TripId);
        m.Entity<BudgetAllocation>().HasIndex(x => new { x.TripId, x.Dimension, x.Key }).IsUnique();
        m.Entity<CostPlan>().HasOne<Trip>().WithMany(x => x.CostPlans).HasForeignKey(x => x.TripId);
        m.Entity<CostPlan>().HasIndex(x => new { x.TripId, x.RequestId }).IsUnique();
        m.Entity<CostPlan>().HasIndex(x => x.ActivityId).IsUnique();
        m.Entity<CostPlan>().HasOne<Activity>().WithMany().HasForeignKey(x => x.ActivityId).OnDelete(DeleteBehavior.Restrict);
        m.Entity<Expense>().HasOne<CostPlan>().WithMany().HasForeignKey(x => x.CostPlanId).OnDelete(DeleteBehavior.Restrict);
        m.Entity<Expense>().HasIndex(x => new { x.TripId, x.Day, x.Category });
        m.Entity<ItineraryProposal>().HasOne<Trip>().WithMany().HasForeignKey(x => x.TripId);
        m.Entity<ItineraryProposal>().HasIndex(x => new { x.TripId, x.CreatedAt });
        m.Entity<ImportDraft>().HasOne<Trip>().WithMany().HasForeignKey(x => x.TripId);
        m.Entity<ImportDraft>().HasIndex(x => new { x.TripId, x.SourceHash }).IsUnique();
    }
}
public record AuthInput(string Email, string Password, string? Name);
public record TripInput(string Name, string Destination, string StartDate, int Days, long Budget);
public record TravelerInput(string Name, int Age, string Interests, string Pace, int WalkMinutes, string Dietary, string Avoid);
public record ActivityInput(int Day, string Time, string Title, string Location, string Description, string Reason, long EstimatedCost, string[] ParticipantIds, string Category = "activities",
    string EndTime = "", int TravelMinutes = 0, int RestMinutes = 0, string Notes = "", string BookingInfo = "", string Status = "planned", string Kind = "activity", string FixedRole = "none", bool Locked = false,
    int? Version = null, string OpeningTime = "", string ClosingTime = "", string HoursSource = "", bool HoursConfirmed = false);
public record ExpenseInput(string Title, long Amount, string PaidBy, string[] ParticipantIds, Dictionary<string, long>? CustomShares, string? ActivityId, string RequestId, string Category = "other", int Day = 1, string Scope = "shared", string? CostPlanId = null);
public record SettlementInput(string FromId, string ToId, long Amount, string RequestId);
public record FeedbackInput(string Vote, string Comment);
public record PlanInput(bool UseAi, string Instructions);
public record ChatInput(string Message, bool UseAi);
public record Balance(string Id, string Name, long Paid, long Share, long SettledOut, long SettledIn, long Net);
public record Transfer(string FromId, string From, string ToId, string To, long Amount);
public record AllocationInput(string Dimension, string Key, long Amount);
public record BudgetInput(long Total, int Version, List<AllocationInput> Allocations);
public record CostPlanInput(string Title, long Amount, int Day, string Category, string Scope, string[] ParticipantIds, string? ActivityId, string Notes, string RequestId, int Version = 1);
public record ActivityLockInput(bool Locked, int Version);
public record ActivityMoveInput(string Id, int Day);
public record ItineraryOrderInput(int Version, List<ActivityMoveInput> Items);
public record ActivityCopyInput(int Day, string Time, string EndTime, int Version);
public record ProposalInput(string Strategy);
public record ScheduleChange(string ActivityId, int Day, string Time, string EndTime, bool Included, string Explanation);
public record ScheduleIssue(string Code, string Severity, int Day, string[] ActivityIds, string Message);
public class ConflictException(string message) : Exception(message);
