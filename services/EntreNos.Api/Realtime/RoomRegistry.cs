using System.Collections.Concurrent;
using System.Diagnostics;
using EntreNos.Api.Game;

namespace EntreNos.Api.Realtime;

/// <summary>
/// Owns every live room and the single 20 Hz loop. One loop for all rooms keeps
/// ordering simple and makes the per-room cost obvious.
/// </summary>
public sealed class RoomRegistry : BackgroundService
{
    private const string CodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private readonly ConcurrentDictionary<string, Room> _rooms = new();
    private readonly MapData _map;
    private readonly ILogger<RoomRegistry> _log;
    private readonly Stopwatch _clock = Stopwatch.StartNew();
    private double _lastSecond;
    private int _ticks;

    public RoomRegistry(MapData map, ILogger<RoomRegistry> log)
    {
        _map = map;
        _log = log;
    }

    public int RoomCount => _rooms.Count;
    public double TicksPerSecond { get; private set; }

    public Room CreateRoom()
    {
        while (true)
        {
            var code = new string(Enumerable.Range(0, 6)
                .Select(_ => CodeAlphabet[Random.Shared.Next(CodeAlphabet.Length)]).ToArray());
            var room = new Room(code, _map);
            if (_rooms.TryAdd(code, room)) return room;
        }
    }

    public Room? Find(string? code) =>
        code is not null && _rooms.TryGetValue(code.Trim().ToUpperInvariant(), out var room) ? room : null;

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        _lastSecond = _clock.Elapsed.TotalSeconds;
        var last = _lastSecond;
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(50));

        while (!ct.IsCancellationRequested)
        {
            var now = _clock.Elapsed.TotalSeconds;
            var dt = (float)Math.Min(0.1, now - last);
            last = now;

            foreach (var room in _rooms.Values)
            {
                try { room.Step(dt); }
                catch (Exception ex) { _log.LogError(ex, "room {Code} tick failed", room.Code); }
            }

            _ticks++;
            if (now - _lastSecond >= 1)
            {
                TicksPerSecond = _ticks / (now - _lastSecond);
                _ticks = 0;
                _lastSecond = now;

                foreach (var room in _rooms.Values)
                {
                    // Any phase: a room with no live socket for a minute is dead weight.
                    if (room.IdleFor > 60)
                    {
                        _rooms.TryRemove(room.Code, out _);
                        _log.LogInformation("room {Code} closed", room.Code);
                    }
                }
            }

            if (!await timer.WaitForNextTickAsync(ct)) break;
        }
    }
}
