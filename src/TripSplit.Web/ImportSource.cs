using System.Globalization;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Xml;
using System.Xml.Linq;

namespace TripSplit;

public record ImportDocument(string Name, byte[] Data, string MimeType);
public record ImportSource(string Name, string Hash, string Text, byte[]? Document = null, string? MimeType = null, IReadOnlyList<ImportDocument>? Documents = null)
{
    public const int MaxFile = 8 * 1024 * 1024;
    public const int MaxImages = 5;
    public const int MaxBatch = 16 * 1024 * 1024;
    public const int MaxText = 100_000;
    public static ImportSource FromText(string text)
    {
        if (string.IsNullOrWhiteSpace(text) || text.Length > 20_000) throw new ArgumentException("Nội dung cần từ 1 đến 20.000 ký tự.");
        return new("Nội dung tự nhiên", HashBytes(Encoding.UTF8.GetBytes(text.Trim())), text.Trim());
    }
    public static string HashBytes(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes));
    public static ImportSource FromImages(IReadOnlyList<ImportSource> files)
    {
        if(files.Count<2||files.Count>MaxImages||files.Any(f=>f.Document==null||f.MimeType?.StartsWith("image/")!=true)||files.Sum(f=>(long)f.Document!.Length)>MaxBatch)
            throw new ArgumentException("Chọn tối đa 5 ảnh PNG/JPG/WEBP, mỗi ảnh 8 MB và tổng tối đa 16 MB. Excel/PDF nhập riêng từng file.");
        var name=$"{files.Count} ảnh: "+string.Join(", ",files.Select(f=>f.Name));
        return new(name[..Math.Min(name.Length,200)],HashBytes(Encoding.UTF8.GetBytes(string.Join(":",files.Select(f=>f.Hash)))),"Đọc tất cả ảnh theo thứ tự, giữ nguyên Day/ngày trong nguồn; không coi mỗi ảnh là một ngày. Không nhân bản các dòng xuất hiện trong nhiều ảnh.",Documents:files.Select(f=>new ImportDocument(f.Name,f.Document!,f.MimeType!)).ToArray());
    }
    public static ImportSource FromFile(string name, byte[] bytes)
    {
        name = Path.GetFileName(name.Replace('\\', '/'));
        if (bytes.Length == 0 || bytes.Length > MaxFile || name.Length > 200) throw new ArgumentException("File rỗng, tên quá dài hoặc lớn hơn 8 MB.");
        var ext = Path.GetExtension(name).ToLowerInvariant(); string? mime = null;
        if (ext is ".png" && bytes.AsSpan().StartsWith(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 })) mime = "image/png";
        if (ext is ".jpg" or ".jpeg" && bytes.AsSpan().StartsWith(new byte[] { 255, 216, 255 })) mime = "image/jpeg";
        if (ext == ".webp" && bytes.Length >= 12 && Encoding.ASCII.GetString(bytes, 0, 4) == "RIFF" && Encoding.ASCII.GetString(bytes, 8, 4) == "WEBP") mime = "image/webp";
        if (ext == ".pdf" && bytes.AsSpan().StartsWith("%PDF-"u8)) mime = "application/pdf";
        if (mime != null) return new(name, HashBytes(bytes), "Đọc tài liệu đính kèm. Không suy đoán phần mờ hoặc bị cắt.", bytes, mime);
        string text;
        try
        {
            if (ext == ".xlsx" && bytes.AsSpan().StartsWith("PK"u8)) text = ReadWorkbook(bytes);
            else if (ext is ".csv" or ".txt") text = new UTF8Encoding(false, true).GetString(bytes).TrimStart('\uFEFF');
            else throw new ArgumentException("Định dạng không hợp lệ. Hỗ trợ XLSX, CSV/TXT UTF-8, PNG, JPG, WEBP và PDF; XLS cũ cần lưu lại thành XLSX.");
        }
        catch (Exception e) when (e is InvalidDataException or XmlException or DecoderFallbackException or FormatException or OverflowException)
        { throw new ArgumentException("Không đọc được cấu trúc file. Hãy dùng file XLSX không mã hóa hoặc CSV/TXT UTF-8 hợp lệ."); }
        if (string.IsNullOrWhiteSpace(text) || text.Length > MaxText) throw new ArgumentException("File không có nội dung đọc được hoặc quá lớn; hãy chia nhỏ tài liệu (tối đa 100.000 ký tự).");
        return new(name, HashBytes(bytes), text);
    }
    public static string ReadWorkbook(byte[] bytes)
    {
        using var zip = new ZipArchive(new MemoryStream(bytes), ZipArchiveMode.Read);
        if (zip.Entries.Count > 1000 || zip.Entries.Sum(e => e.Length) > 24 * 1024 * 1024 || zip.Entries.Select(e => e.FullName).Distinct().Count() != zip.Entries.Count)
            throw new ArgumentException("Workbook quá lớn hoặc có cấu trúc ZIP không an toàn.");
        XDocument Xml(string path)
        {
            var entry = zip.GetEntry(path) ?? throw new InvalidDataException();
            using var stream = entry.Open();
            using var reader = XmlReader.Create(stream, new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null, MaxCharactersInDocument = 4 * 1024 * 1024 });
            return XDocument.Load(reader);
        }
        XNamespace ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
        XNamespace rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
        var workbook = Xml("xl/workbook.xml"); var relationships = Xml("xl/_rels/workbook.xml.rels");
        var strings = zip.GetEntry("xl/sharedStrings.xml") == null ? [] : Xml("xl/sharedStrings.xml").Descendants(ns + "si").Select(s => string.Concat(s.Descendants(ns + "t").Select(t => t.Value))).ToArray();
        var styles = zip.GetEntry("xl/styles.xml") == null ? [] : Xml("xl/styles.xml").Descendants(ns + "cellXfs").Elements(ns + "xf").Select(x => (int?)x.Attribute("numFmtId") ?? 0).ToArray();
        var formats = zip.GetEntry("xl/styles.xml") == null ? new Dictionary<int, string>() : Xml("xl/styles.xml").Descendants(ns + "numFmt").ToDictionary(x => (int)x.Attribute("numFmtId")!, x => (string?)x.Attribute("formatCode") ?? "");
        if (styles.Length > 10000 || strings.Length > 100000 || formats.Count > 2000 || formats.Values.Any(f => f.Length > 500))
            throw new ArgumentException("Workbook có quá nhiều style/chuỗi hoặc định dạng bất thường; hãy lưu lại file đơn giản hơn.");
        var sheets = workbook.Descendants(ns + "sheet").ToArray();
        if (sheets.Length > 20) throw new ArgumentException("Tối đa 20 sheet; hãy chia nhỏ workbook.");
        var output = new StringBuilder(); int cells = 0;
        var date1904 = (string?)workbook.Root?.Element(ns + "workbookPr")?.Attribute("date1904") is "1" or "true";
        foreach (var sheet in sheets)
        {
            var relation = relationships.Root?.Elements().SingleOrDefault(r => (string?)r.Attribute("Id") == (string?)sheet.Attribute(rel + "id")) ?? throw new InvalidDataException();
            var target = (string?)relation.Attribute("Target") ?? "";
            if ((string?)relation.Attribute("TargetMode") == "External" || target.Contains("..") || target.Contains('\\') || target.Contains(':')) throw new InvalidDataException();
            var path = target.StartsWith('/') ? target.TrimStart('/') : "xl/" + target;
            if (!path.StartsWith("xl/worksheets/", StringComparison.Ordinal)) throw new InvalidDataException();
            output.AppendLine($"SHEET: {(string?)sheet.Attribute("name")} (state={(string?)sheet.Attribute("state") ?? "visible"})");
            foreach (var row in Xml(path).Descendants(ns + "row"))
            {
                foreach (var c in row.Elements(ns + "c"))
                {
                    if (++cells > 5000) throw new ArgumentException("Tối đa 5.000 ô; hãy chia nhỏ workbook.");
                    var type = (string?)c.Attribute("t"); var value = c.Element(ns + "v")?.Value ?? "";
                    if (type == "s") { var index = int.Parse(value, CultureInfo.InvariantCulture); if (index < 0 || index >= strings.Length) throw new InvalidDataException(); value = strings[index]; }
                    else if (type == "inlineStr") value = string.Concat(c.Descendants(ns + "t").Select(t => t.Value));
                    else if (type == "b") value = value == "1" ? "TRUE" : "FALSE";
                    var style = (int?)c.Attribute("s") ?? -1;
                    var format = style >= 0 && style < styles.Length ? styles[style] : 0;
                    var formatCode = System.Text.RegularExpressions.Regex.Replace(formats.GetValueOrDefault(format, ""), "\"[^\"]*\"|\\[[^\\]]*\\]|\\\\.", "").ToLowerInvariant();
                    var dateFormat = format is >= 14 and <= 22 || System.Text.RegularExpressions.Regex.IsMatch(formatCode, "(?<![a-z0-9])[ymdhs]+(?![a-z])");
                    if ((type is null or "n") && dateFormat && double.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out var date))
                        value = DateTime.FromOADate(date + (date1904 ? 1462 : 0)).ToString(date < 1 ? "HH:mm:ss" : "yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture);
                    if (value.Length == 0 && c.Element(ns + "f") != null) value = "[formula has no cached value; needs clarification]";
                    if (!dateFormat && formats.TryGetValue(format, out var originalFormat)) value += $" [number format: {originalFormat}]";
                    if (value.Length > 0) output.Append($"[{(string?)c.Attribute("r")}] {value}{(c.Element(ns + "f") != null ? " [formula cached value; not recalculated]" : "")}\t");
                }
                output.AppendLine();
                if (output.Length > MaxText) throw new ArgumentException("Workbook quá nhiều nội dung; hãy chia nhỏ file.");
            }
        }
        return output.ToString();
    }
}
