using Microsoft.EntityFrameworkCore;

namespace TripSplit;

public class ChecklistItem
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public string CreatedBy { get; set; } = "";
    public string Title { get; set; } = "";
    public string Category { get; set; } = "task";
    public string Visibility { get; set; } = "shared";
    public string? AssignedTo { get; set; }
    public string Deadline { get; set; } = "";
    public string Priority { get; set; } = "normal";
    public bool Completed { get; set; }
    public int Version { get; set; } = 1;
}
public class WalletDocument
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string TripId { get; set; } = "";
    public string CreatedBy { get; set; } = "";
    public string Title { get; set; } = "";
    public string Category { get; set; } = "other";
    public string BookingCode { get; set; } = "";
    public string CheckIn { get; set; } = "";
    public string CheckOut { get; set; } = "";
    public string PaymentStatus { get; set; } = "unpaid";
    public string Notes { get; set; } = "";
    public string? ActivityId { get; set; }
    public string? TravelerId { get; set; }
    public string? ExpenseId { get; set; }
    public string StorageKey { get; set; } = "";
    public string FileName { get; set; } = "";
    public string ContentType { get; set; } = "";
    public long Size { get; set; }
    public int Version { get; set; } = 1;
}
public record ChecklistInput(string Title, string Category = "task", string Visibility = "shared", string? AssignedTo = null,
    string Deadline = "", string Priority = "normal", bool Completed = false, int Version = 1);
public record ChecklistTemplateInput(string Template);
public record WalletInput(string Title, string Category = "other", string BookingCode = "", string CheckIn = "", string CheckOut = "",
    string PaymentStatus = "unpaid", string Notes = "", string? ActivityId = null, string? TravelerId = null, string? ExpenseId = null, int Version = 1);

public static class TravelModelConfiguration
{
    public static void ConfigureTravel(this ModelBuilder m)
    {
        m.Entity<ChecklistItem>().HasOne<Trip>().WithMany().HasForeignKey(x => x.TripId);
        m.Entity<ChecklistItem>().HasIndex(x => new { x.TripId, x.CreatedBy });
        m.Entity<WalletDocument>().HasOne<Trip>().WithMany().HasForeignKey(x => x.TripId);
        m.Entity<WalletDocument>().HasIndex(x => new { x.TripId, x.Category });
    }
}
