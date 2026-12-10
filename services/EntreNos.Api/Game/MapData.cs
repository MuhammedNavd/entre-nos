using System.Text.Json;

namespace EntreNos.Api.Game;

/// <summary>One walkable rectangle. Rooms and corridors are the same type.</summary>
public sealed class Area
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string Kind { get; set; } = "room";
    public float X { get; set; }
    public float Y { get; set; }
    public float W { get; set; }
    public float H { get; set; }

    public bool Contains(float x, float y, float pad = 0f) =>
        x >= X + pad && x <= X + W - pad && y >= Y + pad && y <= Y + H - pad;

    public float CenterX => X + W / 2f;
    public float CenterY => Y + H / 2f;
}

public sealed class TaskPoint
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string Kind { get; set; } = "hold";
    public string Category { get; set; } = "short";
    public string Room { get; set; } = "";
    public bool Visual { get; set; }
    public float X { get; set; }
    public float Y { get; set; }
}

public sealed class VentNetwork
{
    public string Id { get; set; } = "";
    public List<Point> Points { get; set; } = new();
}

public sealed class Point
{
    public float X { get; set; }
    public float Y { get; set; }
}

public sealed class FixPoint
{
    public string Id { get; set; } = "";
    public string Label { get; set; } = "";
    public float X { get; set; }
    public float Y { get; set; }
}

public sealed class SabotageDef
{
    public string Type { get; set; } = "";
    public string Name { get; set; } = "";
    public bool Critical { get; set; }
    public double Seconds { get; set; }
    public List<FixPoint> Fixes { get; set; } = new();
}

public sealed class MapFile
{
    public string Name { get; set; } = "La Nave";
    public float Width { get; set; } = 72;
    public float Height { get; set; } = 52;
    public Point Emergency { get; set; } = new();
    public Point? Admin { get; set; }
    public Point? Vitals { get; set; }
    public List<Area> Areas { get; set; } = new();
    public List<Point> Spawns { get; set; } = new();
    public List<TaskPoint> Tasks { get; set; } = new();
    public List<VentNetwork> Vents { get; set; } = new();
    public List<SabotageDef> Sabotages { get; set; } = new();
}

/// <summary>
/// The map is the only geometry the server trusts. Clients receive the same file
/// and draw it, but collision is decided here.
/// </summary>
public sealed class MapData
{
    public MapFile File { get; }
    private readonly JsonElement _raw;

    private MapData(MapFile file, JsonElement raw)
    {
        File = file;
        _raw = raw;
    }

    public static MapData Load(string path, ILogger? logger = null)
    {
        var json = System.IO.File.ReadAllText(path);
        var opts = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };
        var file = JsonSerializer.Deserialize<MapFile>(json, opts)
                   ?? throw new InvalidOperationException("map/lanave.json is empty");
        using var doc = JsonDocument.Parse(json);

        logger?.LogInformation(
            "Map {Name}: {Rooms} areas, {Tasks} task points, {Vents} vent networks, {Sabotages} sabotages",
            file.Name, file.Areas.Count, file.Tasks.Count, file.Vents.Count, file.Sabotages.Count);

        return new MapData(file, doc.RootElement.Clone());
    }

    public JsonElement Raw => _raw;

    /// <summary>True when the point is inside the walkable union, inset by pad.</summary>
    public bool IsWalkable(float x, float y, float pad = 0f)
    {
        foreach (var a in File.Areas)
            if (a.Contains(x, y, pad)) return true;
        return false;
    }

    /// <summary>A body of the given radius fits at this point.</summary>
    public bool CanOccupy(float x, float y, float r)
    {
        const float sample = 0.7f; // 70% of the radius; roomy but no corner clipping
        float d = r * sample;
        return IsWalkable(x, y) && IsWalkable(x - d, y - d) && IsWalkable(x + d, y - d)
            && IsWalkable(x - d, y + d) && IsWalkable(x + d, y + d);
    }

    /// <summary>Approximate line of sight: sample the segment every 0.4 units.</summary>
    public bool HasLineOfSight(float x0, float y0, float x1, float y1)
    {
        var dx = x1 - x0;
        var dy = y1 - y0;
        var dist = MathF.Sqrt(dx * dx + dy * dy);
        var steps = Math.Max(2, (int)(dist / 0.4f));
        for (var i = 1; i < steps; i++)
        {
            var t = i / (float)steps;
            if (!IsWalkable(x0 + dx * t, y0 + dy * t, 0.1f)) return false;
        }
        return true;
    }

    /// <summary>Name of the room that contains the point, or the first nearby room.</summary>
    public string RoomAt(float x, float y)
    {
        foreach (var a in File.Areas)
            if (a.Kind == "room" && a.Contains(x, y)) return a.Name;
        return "the ship";
    }
}
