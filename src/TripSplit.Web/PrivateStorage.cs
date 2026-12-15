namespace TripSplit;

public interface IPrivateStorage
{
    Task<string> Save(byte[] data, CancellationToken ct);
    Stream Open(string key);
    void Delete(string key);
}

// Opaque generated names only. Files are outside wwwroot; every HTTP read goes through trip authorization.
public sealed class LocalPrivateStorage(string root) : IPrivateStorage
{
    private string PathFor(string key)
    {
        if (key.Length != 32 || key.Any(c => !Uri.IsHexDigit(c))) throw new ArgumentException("Mã file không hợp lệ.");
        return Path.Combine(root, key);
    }
    public async Task<string> Save(byte[] data, CancellationToken ct)
    {
        Directory.CreateDirectory(root);
        if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(root, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
        var key = Guid.NewGuid().ToString("N");
        await File.WriteAllBytesAsync(PathFor(key), data, ct);
        if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(PathFor(key), UnixFileMode.UserRead | UnixFileMode.UserWrite);
        return key;
    }
    public Stream Open(string key) => File.OpenRead(PathFor(key));
    public void Delete(string key) => File.Delete(PathFor(key));
}

public static class WalletFiles
{
    public const int MaxSize = 8 * 1024 * 1024;
    public static string ContentType(byte[] bytes)
    {
        if (bytes.Length < 8 || bytes.Length > MaxSize) throw new ArgumentException("File phải có nội dung, tối đa 8 MB.");
        if (bytes.AsSpan(0, 5).SequenceEqual("%PDF-"u8)) return "application/pdf";
        if (bytes.AsSpan(0, 8).SequenceEqual(new byte[] {137,80,78,71,13,10,26,10})) return "image/png";
        if (bytes[0] == 255 && bytes[1] == 216 && bytes[2] == 255) return "image/jpeg";
        throw new ArgumentException("Chỉ nhận PDF, PNG hoặc JPEG có chữ ký file phù hợp. Không nhận SVG/HTML.");
    }
}
