using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;

namespace EntreNos.Api.Game;

public enum Phase { Lobby, Play, Meeting, Over }

public static class Json
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);
}

public sealed class TaskState
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string Kind { get; set; } = "hold";
    public string Category { get; set; } = "short";
    public string Room { get; set; } = "";
    public bool Visual { get; set; }
    public float X { get; set; }
    public float Y { get; set; }
    public bool Done { get; set; }
    public bool Fake { get; set; }
}

public sealed class Body
{
    public string Id { get; set; } = "";
    public string Color { get; set; } = "";
    public float X { get; set; }
    public float Y { get; set; }
}

public sealed class ChatLine
{
    public string From { get; set; } = "";
    public string Color { get; set; } = "";
    public string Text { get; set; } = "";
    public bool Dead { get; set; }
}

public sealed class Player
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string Color { get; set; } = "";
    public bool IsHost { get; set; }
    public bool IsBot { get; set; }

    public float X { get; set; }
    public float Y { get; set; }
    public float InX { get; set; }
    public float InY { get; set; }

    public bool IsImpostor { get; set; }
    public bool IsDead { get; set; }
    public bool InVent { get; set; }
    public int VentIndex { get; set; } = -1;

    public double KillCd { get; set; }
    public double SabCd { get; set; }
    public double VentCd { get; set; }
    public int TasksDone { get; set; }
    public List<TaskState> Tasks { get; set; } = new();

    public NetClient? Net { get; set; }
    public bool IsConnected => IsBot || Net is { Connected: true };

    // Bot brain
    public float GoalX { get; set; }
    public float GoalY { get; set; }
    public double Dwell { get; set; }
    public double ThinkTimer { get; set; }
    public string? GoalTaskId { get; set; }
}

/// <summary>One socket. Messages are queued so the tick loop never blocks on a slow peer.</summary>
public sealed class NetClient
{
    private readonly Channel<string> _out = Channel.CreateUnbounded<string>(
        new UnboundedChannelOptions { SingleReader = true });

    public NetClient(WebSocket socket, string id)
    {
        Socket = socket;
        Id = id;
    }

    public string Id { get; }
    public WebSocket Socket { get; }
    public bool Connected => Socket.State == WebSocketState.Open;

    public void Send(object payload) =>
        _out.Writer.TryWrite(JsonSerializer.Serialize(payload, Json.Options));

    public void Complete() => _out.Writer.TryComplete();

    public async Task PumpAsync(CancellationToken ct)
    {
        try
        {
            await foreach (var message in _out.Reader.ReadAllAsync(ct))
            {
                if (Socket.State != WebSocketState.Open) break;
                var bytes = Encoding.UTF8.GetBytes(message);
                await Socket.SendAsync(bytes, WebSocketMessageType.Text, true, ct);
            }
        }
        catch (OperationCanceledException) { }
        catch (WebSocketException) { }
    }
}
