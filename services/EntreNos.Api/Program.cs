using System.Net.WebSockets;
using EntreNos.Api.Game;
using EntreNos.Api.Realtime;
using Microsoft.Extensions.FileProviders;

var builder = WebApplication.CreateBuilder(args);

// Render and other container hosts give the port in PORT. Local runs use
// ASPNETCORE_URLS from the command line, or the default below.
var port = Environment.GetEnvironmentVariable("PORT");
var explicitUrls = Environment.GetEnvironmentVariable("ASPNETCORE_URLS");
if (!string.IsNullOrWhiteSpace(port) && string.IsNullOrWhiteSpace(explicitUrls))
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

builder.Services.AddSingleton(sp => MapData.Load(
    ResolveMapFile(builder.Environment),
    sp.GetRequiredService<ILoggerFactory>().CreateLogger("Map")));
builder.Services.AddSingleton<RoomRegistry>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<RoomRegistry>());

// Local defaults plus any extra client origins from config, for example the
// Vercel URL when the client is not served by this server.
var extraOrigins = (builder.Configuration["ENTRENOS_ORIGINS"] ?? "")
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(new[] { "http://127.0.0.1:5174", "http://localhost:5174", "http://127.0.0.1:5180" }
        .Concat(extraOrigins)
        .ToArray())
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()));

var app = builder.Build();

app.Use(async (ctx, next) =>
{
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
    ctx.Response.Headers["X-Frame-Options"] = "DENY";
    await next();
});

app.UseCors();
app.UseWebSockets(new WebSocketOptions { KeepAliveInterval = TimeSpan.FromSeconds(20) });

// GET and HEAD: uptime monitors may use either method to wake the service.
app.MapMethods("/api/health", new[] { "GET", "HEAD" }, (RoomRegistry rooms) => Results.Ok(new
{
    status = "ok",
    rooms = rooms.RoomCount,
    tps = Math.Round(rooms.TicksPerSecond, 1),
    version = "1.0.0"
}));

app.MapGet("/api/map", (MapData map) => Results.Json(map.Raw));

app.MapGet("/api/rules", () => Results.Ok(new RoomSettings()));

app.MapPost("/api/rooms", (RoomRegistry rooms) =>
{
    var room = rooms.CreateRoom();
    return Results.Ok(new { code = room.Code });
});

app.MapGet("/api/rooms/{code}", (string code, RoomRegistry rooms) =>
    rooms.Find(code) is { } room
        ? Results.Ok(new
        {
            code = room.Code,
            phase = room.Phase.ToString().ToLowerInvariant(),
            players = room.LiveConnectionCount,
            max = Room.MaxPlayers
        })
        : Results.NotFound(new { code = "not_found", message = "Room not found." }));

app.Map("/ws", async (HttpContext ctx, RoomRegistry rooms, CancellationToken ct) =>
{
    if (!ctx.WebSockets.IsWebSocketRequest)
    {
        ctx.Response.StatusCode = StatusCodes.Status400BadRequest;
        return;
    }

    var code = ctx.Request.Query["room"].ToString();
    var name = ctx.Request.Query["name"].ToString();
    var room = rooms.Find(code);
    if (room is null)
    {
        ctx.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }

    var socket = await ctx.WebSockets.AcceptWebSocketAsync();
    var net = new NetClient(socket, Guid.NewGuid().ToString("n")[..8]);
    await room.HandleSocket(net, name, ct);
});

// Serve the built client when it exists (single-container deployment).
var webDist = Path.GetFullPath(Path.Combine(builder.Environment.ContentRootPath, "..", "..", "apps", "web", "dist"));
if (Directory.Exists(webDist))
{
    var provider = new PhysicalFileProvider(webDist);
    app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = provider });
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = provider,
        OnPrepareResponse = ctx =>
        {
            var path = ctx.Context.Request.Path.Value ?? "";
            if (path.Contains("/assets/", StringComparison.Ordinal))
                ctx.Context.Response.Headers.CacheControl = "public,max-age=31536000,immutable";
        }
    });
    app.MapFallbackToFile("index.html", new StaticFileOptions { FileProvider = provider });
}

app.Run();

static string ResolveMapFile(IWebHostEnvironment env)
{
    var candidates = new[]
    {
        Path.Combine(env.ContentRootPath, "map", "lanave.json"),
        Path.GetFullPath(Path.Combine(env.ContentRootPath, "..", "..", "shared", "lanave.json")),
        Path.Combine(AppContext.BaseDirectory, "map", "lanave.json")
    };
    return candidates.FirstOrDefault(File.Exists) ?? candidates[0];
}
