using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Net.Http.Headers;
using System.Text.Json;

namespace TripSplit;

public record ImportBodyLimit(long Bytes);
public static class ImportEndpoints
{
    private static readonly SemaphoreSlim Reading = new(1, 1);
    public static void MapImports(this RouteGroupBuilder api)
    {
        api.MapPost("/trips/{id}/imports/preview", async (string id, AppDb db, HttpContext c, Planner planner, CancellationToken ct) =>
        {
            var uid = TripQueries.UserId(c); var t = await TripQueries.Load(db, id, uid); if (t == null) return Results.NotFound();
            if (t.Travelers.Count == 0) throw new ArgumentException("Thêm hồ sơ người đi trước để đối chiếu tên và phần chia.");
            if (!await Reading.WaitAsync(0, ct)) return Results.Json(new { error = "Đang đọc một tài liệu khác. Vui lòng thử lại sau." }, statusCode: 429);
            try
            {
                var source = await ReadSource(c.Request, ct);
                var existing = await db.ImportDrafts.SingleOrDefaultAsync(d => d.TripId == id && d.SourceHash == source.Hash, ct);
                var replacedId = existing?.Id;
                if (existing != null)
                {
                    if (existing.Applied) throw new ConflictException("Nội dung này đã được nhập vào chuyến đi. Không tự nhập lại để tránh trùng tiền/lịch.");
                    if (existing.AccountId == uid && existing.CreatedAt > DateTime.UtcNow.AddHours(-24) && existing.Fingerprint == ImportEngine.Fingerprint(t)) return Results.Ok(ImportEngine.View(existing, t));
                    if (existing.AccountId != uid && existing.CreatedAt > DateTime.UtcNow.AddHours(-24)) throw new ConflictException("Một thành viên đang có bản xem trước của nội dung này; chưa nhập lại.");
                }
                if (!planner.Configured) throw new InvalidOperationException("Chưa cấu hình Gemini trên máy chủ; không thể giả lập việc AI đọc tài liệu.");
                var fingerprint = ImportEngine.Fingerprint(t);
                var extracted = await ImportEngine.Extract(planner, t, source, ct);
                if (extracted.Items.Count == 0) return Results.UnprocessableEntity(new { error = "AI chưa đọc được dòng nào đủ để xem trước. Hãy dùng ảnh rõ hơn hoặc bổ sung nội dung.", warnings = extracted.Warnings });
                using var tx = await BudgetEndpoints.Write(db);
                // Recheck after provider work, and serialize insertion with concurrent apply.
                existing = await db.ImportDrafts.SingleOrDefaultAsync(d => d.TripId == id && d.SourceHash == source.Hash, ct);
                if (existing != null && (existing.Applied || existing.Id != replacedId)) throw new ConflictException("Nguồn đã được xử lý ở phiên khác. Hãy tải lại.");
                if (existing != null) db.ImportDrafts.Remove(existing);
                var old = await db.ImportDrafts.Where(d => d.TripId == id && d.AccountId == uid && !d.Applied && d.SourceHash != source.Hash).OrderByDescending(d => d.CreatedAt).Skip(19).ToListAsync(ct);
                db.ImportDrafts.RemoveRange(old); await db.SaveChangesAsync(ct);
                var draft = new ImportDraft { TripId = id, AccountId = uid, SourceHash = source.Hash, SourceName = source.Name, Fingerprint = fingerprint, Json = JsonSerializer.Serialize(extracted, ImportEngine.Json) };
                db.ImportDrafts.Add(draft); await db.SaveChangesAsync(ct); await tx.CommitAsync(ct);
                return Results.Ok(ImportEngine.View(draft, t));
            }
            finally { Reading.Release(); }
        }).WithMetadata(new ImportBodyLimit(17 * 1024 * 1024)).RequireRateLimiting("ai");
        api.MapGet("/trips/{id}/imports/{draftId}", async (string id, string draftId, AppDb db, HttpContext c) =>
        {
            var uid = TripQueries.UserId(c); var t = await TripQueries.Load(db, id, uid); if (t == null) return Results.NotFound();
            var d = await db.ImportDrafts.SingleOrDefaultAsync(x => x.Id == draftId && x.TripId == id && x.AccountId == uid);
            return d == null ? Results.NotFound() : Results.Ok(ImportEngine.View(d, t));
        });
        api.MapPost("/trips/{id}/imports/{draftId}/apply", async (string id, string draftId, ImportApplyInput input, AppDb db, HttpContext c) =>
        {
            using var tx = await BudgetEndpoints.Write(db);
            var uid = TripQueries.UserId(c); var t = await TripQueries.Load(db, id, uid); if (t == null) return Results.NotFound();
            var d = await db.ImportDrafts.SingleOrDefaultAsync(x => x.Id == draftId && x.TripId == id && x.AccountId == uid); if (d == null) return Results.NotFound();
            if (d.Applied || d.CreatedAt < DateTime.UtcNow.AddHours(-24) || d.Fingerprint != ImportEngine.Fingerprint(t)) throw new ConflictException("Bản import đã áp dụng, hết hạn hoặc dữ liệu chuyến đi đã đổi. Hãy đọc lại nguồn để tạo bản mới.");
            var original = JsonSerializer.Deserialize<ImportExtraction>(d.Json, ImportEngine.Json)!;
            if (!input.Acknowledged || input.Items == null || input.Items.Count != original.Items.Count || input.Items.Select(r => r?.Id).Distinct().Count() != original.Items.Count || input.Items.Any(r => r == null || original.Items.All(o => o.Id != r.Id)))
                throw new ArgumentException("Cần rà soát, xác nhận và gửi đúng danh sách dòng của bản xem trước.");
            for (var i = 0; i < input.Items.Count; i++)
            {
                var row = input.Items[i]; var old = original.Items.Single(o => o.Id == row.Id);
                if (!row.Selected) { old.Selected = false; input.Items[i] = old; continue; }
                row.Evidence = old.Evidence; row.NeedsReview = old.NeedsReview; ImportEngine.Envelope(row);
            }
            var selected = input.Items.Where(r => r.Selected).ToList();
            ImportEngine.Apply(db, t, selected, uid, d.Id);
            d.Applied = true; d.Json = JsonSerializer.Serialize(new ImportExtraction { Items = input.Items, Warnings = original.Warnings }, ImportEngine.Json);
            TripQueries.Audit(db, id, c, $"Nhập {selected.Count} dòng đã rà soát từ: {d.SourceName}");
            await db.SaveChangesAsync(); await tx.CommitAsync();
            return Results.Ok(new { count = selected.Count, activities = selected.Count(r => r.Type == "activity"), expenses = selected.Count(r => r.Type == "expense"), costPlans = selected.Count(r => r.Type == "costPlan"), settlements = selected.Count(r => r.Type == "settlement") });
        }).WithMetadata(new ImportBodyLimit(512 * 1024));
    }
    public static async Task<ImportSource> ReadSource(HttpRequest request, CancellationToken ct)
    {
        if (request.HasJsonContentType())
        {
            var input = await request.ReadFromJsonAsync<ImportTextInput>(ct);
            if (input?.Consent != true) throw new ArgumentException("Cần đồng ý gửi nội dung tới Gemini để đọc.");
            return ImportSource.FromText(input.Text);
        }
        if (!MediaTypeHeaderValue.TryParse(request.ContentType, out var contentType) || contentType.MediaType != "multipart/form-data" || !contentType.Boundary.HasValue)
            throw new ArgumentException("Cần chọn file hoặc nhập nội dung.");
        var boundary = HeaderUtilities.RemoveQuotes(contentType.Boundary).Value!;
        if (boundary.Length > 128) throw new ArgumentException("Multipart boundary không hợp lệ.");
        var reader = new MultipartReader(boundary, request.Body) { BodyLengthLimit = ImportSource.MaxFile };
        var files=new List<ImportSource>(); bool consent = false; int sections = 0;long total=0;
        MultipartSection? section;
        try
        {
            while ((section = await reader.ReadNextSectionAsync(ct)) != null)
            {
                if (++sections > 6 || !ContentDispositionHeaderValue.TryParse(section.ContentDisposition, out var disposition)) throw new ArgumentException("Tối đa 5 ảnh mỗi lần.");
                var field = HeaderUtilities.RemoveQuotes(disposition.Name).Value;
                var isFile = field is "file" or "files";
                var limit = isFile ? ImportSource.MaxFile : 10;
                using var buffer = new MemoryStream(); var chunk = new byte[81920]; int read;
                while ((read = await section.Body.ReadAsync(chunk, ct)) > 0) { if (buffer.Length + read > limit || (isFile && total + buffer.Length + read > ImportSource.MaxBatch)) throw new ArgumentException("Mỗi file tối đa 8 MB; tổng ảnh tối đa 16 MB."); await buffer.WriteAsync(chunk.AsMemory(0, read), ct); }
                if (field == "consent") consent = System.Text.Encoding.UTF8.GetString(buffer.ToArray()) == "true";
                else if (isFile) { var name=HeaderUtilities.RemoveQuotes(disposition.FileNameStar.HasValue ? disposition.FileNameStar : disposition.FileName).Value ?? "";total+=buffer.Length;files.Add(ImportSource.FromFile(name,buffer.ToArray())); }
                else throw new ArgumentException("Trường tải lên không hợp lệ.");
            }
        }
        catch (InvalidDataException) { throw new ArgumentException("Multipart hỏng hoặc file vượt giới hạn 8 MB."); }
        if (!consent) throw new ArgumentException("Cần đồng ý gửi nội dung tới Gemini để đọc.");
        return files.Count switch {0=>throw new ArgumentException("Chưa chọn file."),1=>files[0],_=>ImportSource.FromImages(files)};
    }
}
