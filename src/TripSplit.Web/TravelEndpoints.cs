using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;

namespace TripSplit;

public static class TravelEndpoints
{
    public static readonly IReadOnlyDictionary<string, string[]> Templates = new Dictionary<string, string[]>
    {
        ["family"] = ["Giấy tờ tùy thân cho cả nhà", "Thuốc cá nhân và số liên hệ khẩn cấp", "Kiểm tra lịch nghỉ của bố mẹ"],
        ["friends"] = ["Thống nhất ngân sách nhóm", "Phân công đặt phòng", "Kiểm tra phương tiện chung"],
        ["international"] = ["Kiểm tra hộ chiếu và visa", "Bảo hiểm du lịch", "SIM và phương thức thanh toán"],
        ["beach"] = ["Kem chống nắng", "Đồ bơi", "Kiểm tra thời tiết trước khi đi biển"],
        ["resort"] = ["Xác nhận giờ check-in", "Đặt dịch vụ nghỉ dưỡng", "Trang phục phù hợp"],
        ["adventure"] = ["Giày đi bộ", "Nước uống và dụng cụ sơ cứu", "Chia sẻ lịch trình với người thân"]
    };
    public static void ValidateChecklist(ChecklistInput i, Trip t)
    {
        Validation.Text(i.Title, "Công việc", 200);
        if (!new[] {"task", "packing"}.Contains(i.Category) || !new[] {"shared", "personal"}.Contains(i.Visibility)
            || !new[] {"low", "normal", "high"}.Contains(i.Priority)) throw new ArgumentException("Loại checklist hoặc ưu tiên không hợp lệ.");
        if (i.AssignedTo != null && t.Travelers.All(p => p.Id != i.AssignedTo)) throw new ArgumentException("Người được giao không thuộc chuyến đi.");
        if (i.Deadline != "" && !DateOnly.TryParseExact(i.Deadline, "yyyy-MM-dd", out _)) throw new ArgumentException("Deadline không hợp lệ.");
    }
    private static void Set(ChecklistItem item, ChecklistInput i)
    {
        item.Title = i.Title.Trim(); item.Category = i.Category; item.Visibility = i.Visibility; item.AssignedTo = i.AssignedTo;
        item.Deadline = i.Deadline; item.Priority = i.Priority; item.Completed = i.Completed;
    }
    private static void Set(WalletDocument d, WalletInput i, Trip t)
    {
        d.Title = Validation.Text(i.Title, "Tên hồ sơ", 200);
        if (!new[] {"flight", "train", "bus", "hotel", "restaurant", "ticket", "other"}.Contains(i.Category)
            || !new[] {"unpaid", "deposit", "paid"}.Contains(i.PaymentStatus)) throw new ArgumentException("Loại hồ sơ hoặc thanh toán không hợp lệ.");
        if ((i.BookingCode?.Length ?? 0) > 200 || (i.Notes?.Length ?? 0) > 2000) throw new ArgumentException("Mã đặt chỗ hoặc ghi chú quá dài.");
        foreach (var time in new[] {i.CheckIn, i.CheckOut})
            if (time != "" && (time == null || !DateTime.TryParseExact(time, "yyyy-MM-ddTHH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out _))) throw new ArgumentException("Thời gian check-in/out không hợp lệ.");
        if (i.CheckIn != "" && i.CheckOut != "" && string.CompareOrdinal(i.CheckOut, i.CheckIn) < 0) throw new ArgumentException("Check-out phải sau check-in.");
        if (i.ActivityId != null && t.Activities.All(a => a.Id != i.ActivityId) || i.TravelerId != null && t.Travelers.All(p => p.Id != i.TravelerId)
            || i.ExpenseId != null && t.Expenses.All(e => e.Id != i.ExpenseId)) throw new ArgumentException("Liên kết không thuộc chuyến đi.");
        d.Category = i.Category; d.BookingCode = i.BookingCode ?? ""; d.CheckIn = i.CheckIn; d.CheckOut = i.CheckOut;
        d.PaymentStatus = i.PaymentStatus; d.Notes = i.Notes ?? ""; d.ActivityId = i.ActivityId; d.TravelerId = i.TravelerId; d.ExpenseId = i.ExpenseId;
    }
    private static object WalletView(WalletDocument d) => new { d.Id, d.Title, d.Category, d.BookingCode, d.CheckIn, d.CheckOut, d.PaymentStatus,
        d.Notes, d.ActivityId, d.TravelerId, d.ExpenseId, d.FileName, d.ContentType, d.Size, d.Version, hasFile = d.StorageKey != "" };
    public static void MapTravel(this RouteGroupBuilder api)
    {
        api.MapGet("/trips/{id}/checklist", async (string id, AppDb db, HttpContext c) =>
        {
            var uid = TripQueries.UserId(c);
            if (!await TripQueries.Visible(db, uid).AnyAsync(t => t.Id == id)) return Results.NotFound();
            var items = await db.Checklist.Where(x => x.TripId == id && (x.Visibility == "shared" || x.CreatedBy == uid)).OrderBy(x => x.Title).ToListAsync();
            return Results.Ok(new { items, completed = items.Count(x => x.Completed), total = items.Count, templates = Templates.Keys });
        });
        api.MapPost("/trips/{id}/checklist", async (string id, ChecklistInput i, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db);
            var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); if (t == null) return Results.NotFound();
            ValidateChecklist(i, t);
            if (await db.Checklist.CountAsync(x => x.TripId == id) >= 500) throw new ArgumentException("Tối đa 500 công việc.");
            var item = new ChecklistItem { TripId = id, CreatedBy = TripQueries.UserId(c) }; Set(item, i); db.Checklist.Add(item);
            TripQueries.Audit(db, id, c, "Thêm công việc checklist"); await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(item);
        });
        api.MapPut("/trips/{id}/checklist/{itemId}", async (string id, string itemId, ChecklistInput i, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db);
            var uid = TripQueries.UserId(c); var t = await TripQueries.Load(db, id, uid); if (t == null) return Results.NotFound();
            var item = await db.Checklist.SingleOrDefaultAsync(x => x.TripId == id && x.Id == itemId && (x.Visibility == "shared" || x.CreatedBy == uid));
            if (item == null) return Results.NotFound();
            if (item.Version != i.Version) throw new ConflictException("Công việc đã thay đổi. Hãy tải lại.");
            if (item.Visibility != i.Visibility && item.CreatedBy != uid) return Results.Forbid();
            ValidateChecklist(i, t); Set(item, i); item.Version++;
            TripQueries.Audit(db, id, c, "Cập nhật công việc checklist"); await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(item);
        });
        api.MapDelete("/trips/{id}/checklist/{itemId}", async (string id, string itemId, int version, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db); var uid = TripQueries.UserId(c);
            var t = await TripQueries.Visible(db, uid).SingleOrDefaultAsync(t => t.Id == id); if (t == null) return Results.NotFound();
            var item = await db.Checklist.SingleOrDefaultAsync(x => x.TripId == id && x.Id == itemId && (x.Visibility == "shared" || x.CreatedBy == uid));
            if (item == null) return Results.NotFound(); if (item.CreatedBy != uid && t.OwnerId != uid) return Results.Forbid();
            if (item.Version != version) throw new ConflictException("Công việc đã thay đổi.");
            db.Checklist.Remove(item); await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok();
        });
        api.MapPost("/trips/{id}/checklist/templates", async (string id, ChecklistTemplateInput i, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db); var uid = TripQueries.UserId(c);
            if (!await TripQueries.Visible(db, uid).AnyAsync(t => t.Id == id)) return Results.NotFound();
            if (!Templates.TryGetValue(i.Template ?? "", out var titles)) throw new ArgumentException("Template không tồn tại.");
            var existing = await db.Checklist.Where(x => x.TripId == id && x.Visibility == "shared").Select(x => x.Title).ToListAsync();
            var added = titles.Except(existing).ToArray();
            if (await db.Checklist.CountAsync(x => x.TripId == id) + added.Length > 500) throw new ArgumentException("Tối đa 500 công việc.");
            db.Checklist.AddRange(added.Select(title => new ChecklistItem {TripId = id, CreatedBy = uid, Title = title}));
            await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(new { added = added.Length });
        });
        api.MapGet("/trips/{id}/wallet", async (string id, AppDb db, HttpContext c) =>
        {
            if (!await TripQueries.Visible(db, TripQueries.UserId(c)).AnyAsync(t => t.Id == id)) return Results.NotFound();
            var docs = await db.Wallet.Where(x => x.TripId == id).OrderBy(x => x.Title).ToListAsync();
            return Results.Ok(docs.Select(WalletView));
        });
        api.MapPost("/trips/{id}/wallet", async (string id, WalletInput i, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db); var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); if (t == null) return Results.NotFound();
            if (await db.Wallet.CountAsync(x => x.TripId == id) >= 100) throw new ArgumentException("Tối đa 100 hồ sơ.");
            var d = new WalletDocument { TripId = id, CreatedBy = TripQueries.UserId(c) }; Set(d, i, t); db.Wallet.Add(d);
            TripQueries.Audit(db, id, c, "Thêm hồ sơ du lịch"); await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(WalletView(d));
        });
        api.MapPut("/trips/{id}/wallet/{docId}", async (string id, string docId, WalletInput i, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db); var uid = TripQueries.UserId(c); var t = await TripQueries.Load(db, id, uid); if (t == null) return Results.NotFound();
            var d = await db.Wallet.SingleOrDefaultAsync(x => x.TripId == id && x.Id == docId); if (d == null) return Results.NotFound();
            if (d.CreatedBy != uid && t.OwnerId != uid) return Results.Forbid();
            if (d.Version != i.Version) throw new ConflictException("Hồ sơ đã thay đổi. Hãy tải lại.");
            Set(d, i, t); d.Version++; await db.SaveChangesAsync(); await tx.CommitAsync(); return Results.Ok(WalletView(d));
        });
        api.MapPost("/trips/{id}/wallet/{docId}/file", async (string id, string docId, int version, AppDb db, HttpContext c, IPrivateStorage storage) =>
        {
            var uid = TripQueries.UserId(c);
            var t = await TripQueries.Visible(db, uid).SingleOrDefaultAsync(t => t.Id == id); if (t == null) return Results.NotFound();
            var d = await db.Wallet.SingleOrDefaultAsync(x => x.TripId == id && x.Id == docId); if (d == null) return Results.NotFound();
            if (d.CreatedBy != uid && t.OwnerId != uid) return Results.Forbid();
            if (d.Version != version) throw new ConflictException("Hồ sơ đã thay đổi.");
            if (d.StorageKey != "") throw new ConflictException("Hồ sơ đã có file; tạo hồ sơ mới để thay thế.");
            if (!c.Request.HasFormContentType) throw new ArgumentException("Cần upload multipart/form-data.");
            var form = await c.Request.ReadFormAsync(c.RequestAborted);
            if (form.Files.Count != 1) throw new ArgumentException("Chọn đúng một file.");
            var file = form.Files[0]; if (file.Length > WalletFiles.MaxSize) throw new ArgumentException("File tối đa 8 MB.");
            using var stream = new MemoryStream(); await file.CopyToAsync(stream, c.RequestAborted);
            var bytes = stream.ToArray(); var contentType = WalletFiles.ContentType(bytes);
            // Slow client uploads must not hold SQLite's financial writer. Recheck authorization/revision after reading.
            db.ChangeTracker.Clear(); using var tx = await BudgetEndpoints.Write(db);
            t = await TripQueries.Visible(db, uid).SingleOrDefaultAsync(t => t.Id == id); if (t == null) return Results.NotFound();
            d = await db.Wallet.SingleOrDefaultAsync(x => x.TripId == id && x.Id == docId); if (d == null) return Results.NotFound();
            if (d.CreatedBy != uid && t.OwnerId != uid) return Results.Forbid();
            if (d.Version != version || d.StorageKey != "") throw new ConflictException("Hồ sơ đã thay đổi. Hãy tải lại.");
            d.ContentType = contentType;
            var extension = d.ContentType == "application/pdf" ? ".pdf" : d.ContentType == "image/png" ? ".png" : ".jpg";
            d.FileName = "document" + extension; d.Size = bytes.Length;
            var key = await storage.Save(bytes, c.RequestAborted); d.StorageKey = key; d.Version++;
            try { await db.SaveChangesAsync(); await tx.CommitAsync(); } catch { storage.Delete(key); throw; }
            return Results.Ok(WalletView(d));
        }).WithMetadata(new ImportBodyLimit(WalletFiles.MaxSize + 64 * 1024));
        api.MapGet("/trips/{id}/wallet/{docId}/file", async (string id, string docId, AppDb db, HttpContext c, IPrivateStorage storage) =>
        {
            if (!await TripQueries.Visible(db, TripQueries.UserId(c)).AnyAsync(t => t.Id == id)) return Results.NotFound();
            var d = await db.Wallet.SingleOrDefaultAsync(x => x.TripId == id && x.Id == docId); if (d == null || d.StorageKey == "") return Results.NotFound();
            c.Response.Headers.ContentSecurityPolicy = "default-src 'none'; sandbox";
            // Download PDFs to isolate active content. Images can be previewed in the authorized UI.
            return Results.File(storage.Open(d.StorageKey), d.ContentType, d.ContentType == "application/pdf" || c.Request.Query.ContainsKey("download") ? d.FileName : null);
        });
        api.MapDelete("/trips/{id}/wallet/{docId}", async (string id, string docId, int version, AppDb db, HttpContext c, IPrivateStorage storage) =>
        {
            using var tx = await BudgetEndpoints.Write(db); var uid = TripQueries.UserId(c);
            var t = await TripQueries.Visible(db, uid).SingleOrDefaultAsync(t => t.Id == id); if (t == null) return Results.NotFound();
            var d = await db.Wallet.SingleOrDefaultAsync(x => x.TripId == id && x.Id == docId); if (d == null) return Results.NotFound();
            if (d.CreatedBy != uid && t.OwnerId != uid) return Results.Forbid();
            if (d.Version != version) throw new ConflictException("Hồ sơ đã thay đổi.");
            db.Wallet.Remove(d); await db.SaveChangesAsync(); await tx.CommitAsync();
            if (d.StorageKey != "") storage.Delete(d.StorageKey); return Results.Ok();
        });
        api.MapGet("/trips/{id}/recap", async (string id, AppDb db, HttpContext c) =>
        {
            var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); return t == null ? Results.NotFound() : Results.Ok(Recap(t));
        });
        api.MapGet("/trips/{id}/recap.csv", async (string id, AppDb db, HttpContext c) =>
        {
            var t = await TripQueries.Load(db, id, TripQueries.UserId(c)); if (t == null) return Results.NotFound();
            var budget = BudgetEngine.Calculate(t); var rows = new List<string> {"dimension,label,planned_vnd,actual_vnd"};
            string Cell(string s) => "\"" + ("=+-@\t\r\n".Contains(s.FirstOrDefault()) ? "'" : "") + s.Replace("\"", "\"\"") + "\"";
            foreach (var (dimension, values) in new[] {("day", budget.Days), ("member", budget.Members), ("category", budget.Categories)})
                rows.AddRange(values.Select(x => $"{dimension},{Cell(x.Label)},{x.Planned},{x.Actual}"));
            return Results.File(Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(string.Join("\r\n", rows))).ToArray(), "text/csv; charset=utf-8", "tripsplit-recap.csv");
        });
    }
    public static object Recap(Trip t) => new
    {
        t.Name, t.Days, members = t.Travelers.Count, completedActivities = t.Activities.Count(a => a.Status == "completed"),
        visitedPlaces = t.Activities.Where(a => a.Status == "completed" && a.Location != "").Select(a => a.Location.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count(),
        distanceMeters = (long?)null, distanceSource = "Chưa có dữ liệu tuyến đường được xác minh", budget = BudgetEngine.Calculate(t),
        balances = Money.Balances(t), transfers = Money.Transfers(Money.Balances(t)),
        journal = t.Activities.Where(a => a.Notes != "").OrderBy(a => a.Day).ThenBy(a => a.Time).Select(a => new {a.Day, a.Title, a.Notes})
    };
}
