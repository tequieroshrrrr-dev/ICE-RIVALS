#requires -Version 5.1
param(
    [switch]$NoBrowser,
    [ValidateSet('Match','TV','Training')][string]$Mode = 'Match',
    [ValidateRange(1,65535)][int]$Port = 4173
)

$ErrorActionPreference = 'Stop'
$directory = [IO.Path]::Combine($PSScriptRoot, 'dist')
if (-not [IO.File]::Exists([IO.Path]::Combine($directory, 'index.html'))) {
    throw 'Рядом со скриптом нужна папка dist с файлом index.html. Распакуйте игру целиком.'
}

# TcpListener on loopback needs no HTTP.sys URL reservation. Each client
# runs in the .NET thread pool so parallel module and model loads can overlap.
if (-not ('IceRivalLocalServer' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;

public sealed class IceRivalLocalServer : IDisposable
{
    readonly string root;
    readonly TcpListener listener;
    readonly Socket socket;
    readonly SemaphoreSlim slots = new SemaphoreSlim(32);
    public int Port { get { return ((IPEndPoint)listener.LocalEndpoint).Port; } }

    public IceRivalLocalServer(string directory, int port)
    {
        root = Path.GetFullPath(directory);
        foreach (int candidate in new int[] { port, port == 4184 ? 4173 : 4184, 0 })
        {
            listener = new TcpListener(IPAddress.Loopback, candidate);
            try {
                socket = listener.Server;
                socket.ExclusiveAddressUse = true;
                listener.Start();
                return;
            } catch (SocketException e) {
                listener.Stop();
                if (candidate == 0 || (e.SocketErrorCode != SocketError.AddressAlreadyInUse &&
                    e.SocketErrorCode != SocketError.AccessDenied)) throw;
            }
        }
    }

    // Return to PowerShell regularly to handle Ctrl+C even when idle.
    public void Pump()
    {
        if (!socket.Poll(250000, SelectMode.SelectRead)) return;
        TcpClient client = listener.AcceptTcpClient();
        if (!slots.Wait(0)) { client.Close(); return; }
        ThreadPool.QueueUserWorkItem(delegate(object state) {
            using (client) {
                try {
                    client.ReceiveTimeout = 8000;
                    client.SendTimeout = 30000;
                    Serve(client.GetStream());
                } catch (IOException) {
                    // The browser may cancel a request during navigation.
                } catch (SocketException) {
                } catch (ObjectDisposedException) {
                } finally { slots.Release(); }
            }
        });
    }

    public void Dispose() { listener.Stop(); }

    static string Mime(string path)
    {
        switch (Path.GetExtension(path).ToLowerInvariant()) {
            case ".html": case ".htm": return "text/html; charset=utf-8";
            case ".js": case ".mjs": return "text/javascript; charset=utf-8";
            case ".css": return "text/css; charset=utf-8";
            case ".json": return "application/json; charset=utf-8";
            case ".txt": case ".md": return "text/plain; charset=utf-8";
            case ".wasm": return "application/wasm";
            case ".glb": return "model/gltf-binary";
            case ".gltf": return "model/gltf+json";
            case ".png": return "image/png";
            case ".jpg": case ".jpeg": return "image/jpeg";
            case ".webp": return "image/webp";
            case ".avif": return "image/avif";
            case ".gif": return "image/gif";
            case ".svg": return "image/svg+xml";
            case ".ico": return "image/x-icon";
            case ".ktx2": return "image/ktx2";
            case ".ttf": return "font/ttf";
            case ".otf": return "font/otf";
            case ".woff": return "font/woff";
            case ".woff2": return "font/woff2";
            case ".wav": return "audio/wav";
            case ".mp3": return "audio/mpeg";
            case ".ogg": return "audio/ogg";
            case ".mp4": return "video/mp4";
            default: return "application/octet-stream";
        }
    }

    string Resolve(string target)
    {
        if (!target.StartsWith("/", StringComparison.Ordinal)) return null;
        string route = Uri.UnescapeDataString(target.Split('?')[0]).Substring(1);
        if (route.EndsWith("/", StringComparison.Ordinal) || route == "") route += "index.html";
        string path = root;
        string[] parts = route.Split('/');
        for (int i = 0; i < parts.Length; ++i) {
            string part = parts[i];
            // Validate decoded Windows path components before combining them.
            if (part.Length == 0 || part[0] == '.' || part.EndsWith(" ", StringComparison.Ordinal) ||
                part.EndsWith(".", StringComparison.Ordinal) || part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
                return null;
            path = Path.Combine(path, part);
            if (i == parts.Length - 1 && !Path.HasExtension(part) && !File.Exists(path)) path += ".html";
            if (!File.Exists(path) && !Directory.Exists(path)) return null;
            if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0) return null;
        }
        return File.Exists(path) ? path : null;
    }

    static void Header(Stream stream, string status, string type = "text/plain", long length = 0)
    {
        byte[] bytes = Encoding.ASCII.GetBytes("HTTP/1.1 " + status +
            "\r\nConnection: close\r\nCache-Control: no-cache\r\nX-Content-Type-Options: nosniff" +
            "\r\nContent-Type: " + type + "\r\nContent-Length: " + length + "\r\n\r\n");
        stream.Write(bytes, 0, bytes.Length);
    }

    void Serve(NetworkStream stream)
    {
        byte[] buffer = new byte[16384];
        int n = 0;
        string request = null;
        while (n < buffer.Length) {
            int count = stream.Read(buffer, n, buffer.Length - n);
            if (count == 0) return;
            n += count;
            string s = Encoding.ASCII.GetString(buffer, 0, n);
            int end = s.IndexOf("\r\n\r\n", StringComparison.Ordinal);
            if (end >= 0) { request = s.Substring(0, end); break; }
        }
        if (request == null) { Header(stream, "431 Request Header Fields Too Large"); return; }
        string[] lines = request.Split(new string[] { "\r\n" }, StringSplitOptions.None);
        string[] first = lines[0].Split(' ');
        if (first.Length != 3) { Header(stream, "400 Bad Request"); return; }
        if (first[0] != "GET" && first[0] != "HEAD") { Header(stream, "405 Method Not Allowed"); return; }
        string host = "";
        for (int i = 1; i < lines.Length; ++i) {
            if (lines[i].StartsWith("Host:", StringComparison.OrdinalIgnoreCase)) host = lines[i].Substring(5).Trim();
        }
        if (host != "127.0.0.1:" + Port && host != "localhost:" + Port) {
            Header(stream, "403 Forbidden"); return;
        }
        try {
            string path = Resolve(first[1]);
            if (path == null) { Header(stream, "404 Not Found"); return; }
            using (FileStream file = File.OpenRead(path)) {
                Header(stream, "200 OK", Mime(path), file.Length);
                if (first[0] == "GET") file.CopyTo(stream);
            }
        } catch (UnauthorizedAccessException) { Header(stream, "403 Forbidden"); }
          catch (ArgumentException) { Header(stream, "400 Bad Request"); }
          catch (NotSupportedException) { Header(stream, "400 Bad Request"); }
          catch (UriFormatException) { Header(stream, "400 Bad Request"); }
          catch (PathTooLongException) { Header(stream, "414 URI Too Long"); }
    }
}
'@
}

$server = [IceRivalLocalServer]::new($directory, $Port)
try {
    $url = "http://127.0.0.1:$($server.Port)/"
    if ($Mode -eq 'Training') { $url += 'academy.html?assets=free&era=2026&perf=120&models=r47&lang=ru' }
    elseif ($Mode -eq 'TV') { $url += '?assets=free&era=2026&perf=120&models=r47&watch=1&tv=1&lang=ru' }
    else { $url += '?assets=free&era=2026&perf=120&lang=ru' }
    Write-Host "ICE Rival   $url"
    Write-Host 'Оставьте это окно открытым на время игры. Для остановки нажмите Ctrl+C.'
    if ($server.Port -ne $Port) {
        Write-Warning "Порт $Port недоступен. На другом порту у браузера отдельные сохранения."
    }
    if (-not $NoBrowser) {
        try { Start-Process -FilePath $url }
        catch { Write-Warning "Откройте в браузере $url" }
    }
    while ($true) { $server.Pump() }
} finally {
    $server.Dispose()
}
