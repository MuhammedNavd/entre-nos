using System.Net.WebSockets;
using System.Text.Json;

namespace EntreNos.Api.Game;

/// <summary>
/// One authoritative match. The client is a renderer and an input device; it
/// never decides an outcome. Host settings are clamped in <see cref="RoomSettings"/>.
/// </summary>
public sealed class Room
{
    public const float PlayerRadius = 0.45f;
    public const float BaseSpeed = 4.2f;
    public const float VisionNormal = 8.5f;
    public const float VisionDark = 3.0f;
    public const float ReportRange = 2.2f;
    public const float TaskRange = 2.2f;
    public const float EmergencyRange = 2.6f;
    public const int MaxPlayers = 15;
    public const int MinPlayersToStart = 4;

    private static readonly string[] Palette =
    {
        "red", "blue", "green", "pink", "orange", "yellow",
        "black", "white", "purple", "cyan", "lime", "brown"
    };

    private readonly List<Player> _players = new();
    private readonly List<Body> _bodies = new();
    private readonly List<ChatLine> _chat = new();
    private readonly Dictionary<string, string> _votes = new();
    private readonly Random _rng = new();

    private SabotageState? _sabotage;
    private double _phaseSeconds;
    private bool _voting;
    private double _emergencyCooldown;
    private int _meetingsLeft;
    private string _reporter = "";
    private string _victim = "";
    private bool _emergencyMeeting;
    private string? _lastEjectName;
    private bool _lastEjectWasImpostor;
    private string? _lastEjectColor;
    private int _barDone;
    private int _barTotal;
    private string[] _commonTasks = Array.Empty<string>();

    // The 20 Hz loop and the socket threads touch the same lists. One lock
    // keeps a room consistent: every read and write of room state takes it.
    private readonly object _sync = new();

    public Room(string code, MapData map)
    {
        Code = code;
        Map = map;
    }

    public string Code { get; }
    public MapData Map { get; }
    public RoomSettings Settings { get; } = new();
    public Phase Phase { get; private set; } = Phase.Lobby;
    public int Tick { get; private set; }
    public double Age { get; private set; }
    public bool FillBots { get; set; }
    public string? Winner { get; private set; }
    public string Reason { get; private set; } = "";
    public int LiveConnectionCount
    {
        get { lock (_sync) return _players.Count(p => !p.IsBot && p.Net is { Connected: true }); }
    }
    public double IdleFor { get; private set; }
    public bool LightsOut => Phase == Phase.Play && _sabotage?.Def.Type == "lights";
    public bool CommsDown => Phase == Phase.Play && _sabotage?.Def.Type == "comms";
    public int ImpostorCount => _players.Count(p => p.IsImpostor);
    public int AliveCrew => _players.Count(p => !p.IsImpostor && !p.IsDead);
    public int AliveImpostors => _players.Count(p => p.IsImpostor && !p.IsDead);

    private Player? Host => _players.FirstOrDefault(p => p.IsHost) ?? _players.FirstOrDefault();

    // ---------------------------------------------------------------- membership

    public async Task HandleSocket(NetClient net, string name, CancellationToken ct)
    {
        var player = Join(net, name);
        if (player is null)
        {
            net.Send(new { t = "error", code = "in_progress", message = "This match has started." });
            net.Complete();
            await net.PumpAsync(ct);
            return;
        }

        var pump = net.PumpAsync(ct);
        try
        {
            await ReadLoop(net, player, ct);
        }
        catch (OperationCanceledException) { }
        catch (WebSocketException) { }
        finally
        {
            Leave(player);
            net.Complete();
            try { await pump; } catch { }
            if (net.Socket.State == WebSocketState.Open)
            {
                try { await net.Socket.CloseAsync(WebSocketCloseStatus.NormalClosure, "bye", CancellationToken.None); }
                catch { }
            }
        }
    }

    private Player? Join(NetClient net, string name)
    {
        lock (_sync) return JoinCore(net, name);
    }

    private Player? JoinCore(NetClient net, string name)
    {
        if (Phase != Phase.Lobby || _players.Count >= MaxPlayers) return null;

        var color = Palette.FirstOrDefault(c => _players.All(p => p.Color != c)) ?? "white";
        var spawn = Map.File.Spawns[0];
        var player = new Player
        {
            Id = net.Id,
            Name = Trim(name),
            Color = color,
            IsHost = _players.Count == 0,
            Net = net,
            X = spawn.X,
            Y = spawn.Y
        };
        _players.Add(player);
        net.Send(new { t = "welcome", you = player.Id, room = Code, name = player.Name, color = player.Color });
        BroadcastLobby();
        return player;
    }

    private void Leave(Player player)
    {
        lock (_sync) LeaveCore(player);
    }

    private void LeaveCore(Player player)
    {
        if (Phase is Phase.Play or Phase.Meeting && !player.IsBot)
        {
            player.IsDead = true;
            player.InX = player.InY = 0;
            _bodies.RemoveAll(b => b.Id == player.Id);
            CheckWin();
        }

        _players.Remove(player);
        if (_players.Count > 0 && _players.All(p => !p.IsHost))
            _players[0].IsHost = true;

        BroadcastLobby();
    }

    private static string Trim(string name)
    {
        var clean = new string((name ?? "").Where(c => !char.IsControl(c)).ToArray()).Trim();
        if (clean.Length < 2) clean = "Player";
        return clean.Length > 16 ? clean[..16] : clean;
    }

    // ---------------------------------------------------------------- host actions

    public void Start(string playerId)
    {
        var host = _players.FirstOrDefault(p => p.Id == playerId);
        if (host is null || !host.IsHost || Phase != Phase.Lobby) return;

        if (FillBots)
        {
            var bots = Math.Max(0, 6 - _players.Count);
            for (var i = 0; i < bots; i++) AddBot();
        }

        if (_players.Count < MinPlayersToStart)
        {
            host.Net?.Send(new { t = "error", code = "too_few", message = $"Need {MinPlayersToStart} players. Turn on bots to fill." });
            return;
        }

        _commonTasks = Map.File.Tasks
            .Where(t => t.Category == "common")
            .OrderBy(_ => _rng.Next())
            .Take(Settings.CommonTasks)
            .Select(t => t.Id)
            .ToArray();

        var impostors = Settings.ImpostorCount(_players.Count);
        var order = _players.OrderBy(_ => _rng.Next()).ToList();
        for (var i = 0; i < order.Count; i++)
        {
            var p = order[i];
            p.IsImpostor = i < impostors;
            p.IsDead = false;
            p.TasksDone = 0;
            p.KillCd = Settings.KillCooldown;
            p.SabCd = 0;
            p.VentCd = 0;
            p.InVent = false;
            p.VentIndex = -1;
            p.Tasks = BuildTasks(p);
            if (p.IsBot) p.ThinkTimer = 4 + _rng.Next(4);
            var spawn = Map.File.Spawns[i % Map.File.Spawns.Count];
            p.X = spawn.X;
            p.Y = spawn.Y;
            p.InX = p.InY = 0;
        }

        _bodies.Clear();
        _votes.Clear();
        _chat.Clear();
        _sabotage = null;
        _lastEjectName = null;
        _lastEjectColor = null;
        _lastEjectWasImpostor = false;
        _meetingsLeft = Settings.EmergencyMeetings;
        _emergencyCooldown = Settings.EmergencyCooldown;
        Winner = null;
        Reason = "";
        Phase = Phase.Play;
        _phaseSeconds = 0;
        _barDone = 0;
        _barTotal = CrewTaskTotal();

        foreach (var p in _players)
        {
            p.Net?.Send(new
            {
                t = "start",
                role = p.IsImpostor ? "impostor" : "crewmate",
                tasks = p.Tasks,
                partners = _players.Where(x => x.IsImpostor && x.Id != p.Id).Select(x => x.Name)
            });
        }

        BroadcastLobby();
    }

    private List<TaskState> BuildTasks(Player p)
    {
        var picks = new List<TaskPoint>();
        foreach (var id in _commonTasks)
        {
            var point = Map.File.Tasks.FirstOrDefault(t => t.Id == id);
            if (point is not null) picks.Add(point);
        }
        picks.AddRange(PickTasks("long", Settings.LongTasks));
        picks.AddRange(PickTasks("short", Settings.ShortTasks));

        return picks
            .GroupBy(t => t.Id)
            .Select(g => g.First())
            .Select(t => new TaskState
            {
                Id = t.Id,
                Name = t.Name,
                Kind = t.Kind,
                Category = t.Category,
                Room = t.Room,
                Visual = t.Visual,
                X = t.X,
                Y = t.Y,
                Fake = p.IsImpostor
            })
            .ToList();
    }

    private IEnumerable<TaskPoint> PickTasks(string category, int count) =>
        Map.File.Tasks.Where(t => t.Category == category)
            .OrderBy(_ => _rng.Next())
            .Take(count);

    private void AddBot()
    {
        var color = Palette.FirstOrDefault(c => _players.All(p => p.Color != c)) ?? "white";
        var spawn = Map.File.Spawns[0];
        _players.Add(new Player
        {
            Id = "bot-" + Guid.NewGuid().ToString("n")[..6],
            Name = NonClashingName("Crew " + (_players.Count + 1)),
            Color = color,
            IsBot = true,
            X = spawn.X,
            Y = spawn.Y
        });
    }

    private string NonClashingName(string name)
    {
        var candidate = name;
        var n = 2;
        while (_players.Any(p => p.Name == candidate)) candidate = $"{name} {n++}";
        return candidate;
    }

    public void PlayAgain(string playerId)
    {
        if (_players.FirstOrDefault(p => p.Id == playerId) is not { IsHost: true }) return;
        BackToLobby();
    }

    public void ToggleBots(string playerId, bool on)
    {
        if (_players.FirstOrDefault(p => p.Id == playerId) is not { IsHost: true }) return;
        if (Phase != Phase.Lobby) return;
        FillBots = on;
        if (on)
        {
            while (_players.Count < 6) AddBot();
        }
        else
        {
            _players.RemoveAll(p => p.IsBot);
        }
        BroadcastLobby();
    }

    public void UpdateSettings(string playerId, JsonElement patch)
    {
        if (_players.FirstOrDefault(p => p.Id == playerId) is not { IsHost: true }) return;
        if (Phase != Phase.Lobby) return;
        Settings.Apply(patch);
        BroadcastLobby();
    }

    // ---------------------------------------------------------------- input

    private async Task ReadLoop(NetClient net, Player player, CancellationToken ct)
    {
        var buffer = new byte[8 * 1024];
        var sb = new System.Text.StringBuilder();

        while (net.Socket.State == WebSocketState.Open && !ct.IsCancellationRequested)
        {
            var result = await net.Socket.ReceiveAsync(buffer, ct);
            if (result.MessageType == WebSocketMessageType.Close) break;

            sb.Append(System.Text.Encoding.UTF8.GetString(buffer, 0, result.Count));
            if (sb.Length > 16 * 1024) { sb.Clear(); continue; }
            if (!result.EndOfMessage) continue;

            var text = sb.ToString();
            sb.Clear();
            try { HandleMessage(player, text); }
            catch (Exception) { /* a bad frame must never end the socket or the room */ }
        }
    }

    private void HandleMessage(Player p, string text)
    {
        lock (_sync) HandleMessageCore(p, text);
    }

    private void HandleMessageCore(Player p, string text)
    {
        using var doc = JsonDocument.Parse(text);
        var root = doc.RootElement;
        if (!root.TryGetProperty("t", out var t)) return;

        switch (t.GetString())
        {
            case "input":
                p.InX = Clamp(Number(root, "dx"));
                p.InY = Clamp(Number(root, "dy"));
                break;
            case "start":
                Start(p.Id);
                break;
            case "bots":
                ToggleBots(p.Id, root.TryGetProperty("on", out var on) && on.ValueKind == JsonValueKind.True);
                break;
            case "settings":
                if (root.TryGetProperty("patch", out var patch)) UpdateSettings(p.Id, patch);
                break;
            case "playAgain":
                PlayAgain(p.Id);
                break;
            case "kill":
                TryKill(p, out _);
                break;
            case "report":
                TryReport(p);
                break;
            case "emergency":
                TryEmergency(p);
                break;
            case "vent":
                TryVent(p);
                break;
            case "ventMove":
                TryVentMove(p, (int)Number(root, "index"));
                break;
            case "sabotage":
                TrySabotage(p, Text(root, "type"));
                break;
            case "fix":
                TryFix(p, Text(root, "id"));
                break;
            case "taskDone":
                TryTask(p, Text(root, "id"));
                break;
            case "vote":
                CastVote(p, Text(root, "target"));
                break;
            case "chat":
                Chat(p, Text(root, "text"));
                break;
        }
    }

    private static float Clamp(double v) =>
        double.IsFinite(v) ? (float)Math.Clamp(v, -1.0, 1.0) : 0f;

    private static double Number(JsonElement root, string name) =>
        root.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var d)
            ? d : 0;

    private static string Text(JsonElement root, string name) =>
        root.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String
            ? v.GetString() ?? "" : "";

    // ---------------------------------------------------------------- rules

    private void TryKill(Player killer, out string error)
    {
        error = "";
        if (Phase != Phase.Play || !killer.IsImpostor || killer.IsDead || killer.InVent)
        {
            error = "not_allowed";
            return;
        }
        if (killer.KillCd > 0)
        {
            error = "cooldown";
            return;
        }

        Player? target = null;
        var best = Settings.KillRange + 0.15f;
        foreach (var other in _players)
        {
            if (other == killer || other.IsDead || other.IsImpostor || other.InVent) continue;
            var d = Dist(killer, other);
            if (d > best) continue;
            if (!Map.HasLineOfSight(killer.X, killer.Y, other.X, other.Y)) continue;
            best = d;
            target = other;
        }

        if (target is null)
        {
            error = "out_of_range";
            return;
        }

        target.IsDead = true;
        target.InX = target.InY = 0;
        target.InVent = false;
        target.VentIndex = -1;
        _bodies.Add(new Body { Id = target.Id, Color = target.Color, X = target.X, Y = target.Y });
        killer.KillCd = Settings.KillCooldown;

        // A kill is private. Only the killer and the victim learn about it here;
        // everyone else must find the body.
        killer.Net?.Send(new { t = "event", kind = "kill", victim = target.Name, color = target.Color });
        target.Net?.Send(new { t = "event", kind = "dead", by = killer.Name });
        CheckWin();
    }

    private void TryReport(Player reporter)
    {
        if (Phase != Phase.Play || reporter.IsDead || reporter.InVent) return;
        var body = _bodies.FirstOrDefault(b => Dist(reporter.X, reporter.Y, b.X, b.Y) <= ReportRange);
        if (body is null) return;

        _bodies.Remove(body);
        _reporter = reporter.Name;
        _victim = _players.FirstOrDefault(p => p.Id == body.Id)?.Name ?? "Unknown";
        _emergencyMeeting = false;
        StartMeeting();
    }

    private void TryEmergency(Player player)
    {
        if (Phase != Phase.Play || player.IsDead || player.InVent) return;
        if (_meetingsLeft <= 0 || _emergencyCooldown > 0) return;
        if (!Near(player, Map.File.Emergency, EmergencyRange)) return;

        _meetingsLeft--;
        _reporter = player.Name;
        _victim = "";
        _emergencyMeeting = true;
        StartMeeting();
    }

    private void StartMeeting()
    {
        Phase = Phase.Meeting;
        _phaseSeconds = 0;
        _voting = false;
        _votes.Clear();
        _bodies.Clear();
        _chat.Clear();
        _sabotage = null;
        _lastEjectName = null;
        _lastEjectColor = null;
        _lastEjectWasImpostor = false;

        _barDone = CrewTaskDone();
        _barTotal = CrewTaskTotal();

        var spawns = Map.File.Spawns;
        var i = 0;
        foreach (var p in _players.Where(p => !p.IsDead))
        {
            var s = spawns[i++ % spawns.Count];
            p.X = s.X;
            p.Y = s.Y;
            p.InX = p.InY = 0;
            p.InVent = false;
            p.VentIndex = -1;
        }

        Broadcast(new
        {
            t = "event",
            kind = "meeting",
            emergency = _emergencyMeeting,
            reporter = _reporter,
            victim = _victim
        });
    }

    private void CastVote(Player voter, string target)
    {
        if (Phase != Phase.Meeting || !_voting || voter.IsDead) return;
        if (_votes.ContainsKey(voter.Id)) return;
        if (target == "skip")
        {
            _votes[voter.Id] = target;
            return;
        }
        if (target == voter.Id) return;
        if (_players.All(p => p.Id != target || p.IsDead)) return;
        _votes[voter.Id] = target;
    }

    private void ResolveVotes()
    {
        var counts = new Dictionary<string, int>();
        foreach (var target in _votes.Values)
            counts[target] = counts.GetValueOrDefault(target) + 1;

        var top = counts.OrderByDescending(kv => kv.Value).ToList();
        string? ejected = null;
        if (top.Count > 0 && (top.Count == 1 || top[1].Value < top[0].Value) && top[0].Key != "skip")
            ejected = top[0].Key;

        if (ejected is not null)
        {
            var p = _players.FirstOrDefault(x => x.Id == ejected);
            if (p is not null)
            {
                p.IsDead = true;
                p.InX = p.InY = 0;
                p.InVent = false;
                _lastEjectName = p.Name;
                _lastEjectColor = p.Color;
                _lastEjectWasImpostor = p.IsImpostor;
            }
        }

        _votes.Clear();
        _voting = false;
        Phase = Phase.Play;
        _phaseSeconds = 0;
        _emergencyCooldown = Settings.EmergencyCooldown;

        foreach (var p in _players.Where(x => !x.IsDead && x.IsImpostor))
            p.KillCd = Math.Max(p.KillCd, 10);

        Broadcast(new
        {
            t = "event",
            kind = "eject",
            name = _lastEjectName,
            color = _lastEjectColor,
            wasImpostor = Settings.ConfirmEjects ? _lastEjectWasImpostor : (bool?)null,
            known = Settings.ConfirmEjects,
            skipped = ejected is null
        });
        CheckWin();
    }

    private void TryVent(Player p)
    {
        if (Phase != Phase.Play || !p.IsImpostor || p.IsDead) return;

        if (p.InVent)
        {
            p.InVent = false;
            p.VentIndex = -1;
            p.VentCd = 1;
            return;
        }

        if (p.VentCd > 0) return;
        for (var n = 0; n < Map.File.Vents.Count; n++)
        {
            var network = Map.File.Vents[n];
            var point = network.Points.FirstOrDefault(v => Dist(p.X, p.Y, v.X, v.Y) <= 1.5f);
            if (point is null) continue;

            p.InVent = true;
            p.VentIndex = n;
            p.X = point.X;
            p.Y = point.Y;
            p.InX = p.InY = 0;
            return;
        }
    }

    private void TryVentMove(Player p, int index)
    {
        if (Phase != Phase.Play || !p.IsImpostor || p.IsDead || !p.InVent) return;
        if (p.VentIndex < 0 || p.VentIndex >= Map.File.Vents.Count) return;
        var network = Map.File.Vents[p.VentIndex];
        if (index < 0 || index >= network.Points.Count) return;
        var point = network.Points[index];
        p.X = point.X;
        p.Y = point.Y;
    }

    private void TrySabotage(Player p, string type)
    {
        if (Phase != Phase.Play || !p.IsImpostor || p.IsDead || p.SabCd > 0) return;
        if (_sabotage is not null) return;

        var def = Map.File.Sabotages.FirstOrDefault(s => s.Type == type);
        if (def is null) return;

        _sabotage = new SabotageState { Def = def };
        p.SabCd = 30;
        Broadcast(new
        {
            t = "event",
            kind = "sabotage",
            sabotage = def.Type,
            name = def.Name,
            critical = def.Critical,
            seconds = def.Seconds
        });
    }

    private void TryFix(Player p, string fixId)
    {
        if (Phase != Phase.Play || p.IsDead || _sabotage is null) return;

        var fix = _sabotage.Def.Fixes.FirstOrDefault(f => f.Id == fixId);
        if (fix is null || !Near(p, fix, TaskRange)) return;

        if (_sabotage.Def.Fixes.Count == 1)
        {
            ResolveSabotage(p.Name);
            return;
        }

        _sabotage.Holds[fixId] = new FixHold { PlayerId = p.Id, Until = _phaseSeconds + 10 };
        var active = _sabotage.Holds.Where(kv => kv.Value.Until > _phaseSeconds).ToList();
        var distinct = active.Select(kv => kv.Value.PlayerId).Distinct().Count();
        if (active.Count >= _sabotage.Def.Fixes.Count && distinct >= _sabotage.Def.Fixes.Count)
            ResolveSabotage(p.Name);
    }

    private void ResolveSabotage(string by)
    {
        var def = _sabotage?.Def;
        _sabotage = null;
        foreach (var p in _players.Where(x => x.IsImpostor && !x.IsDead))
            p.SabCd = Math.Max(p.SabCd, 5);
        Broadcast(new { t = "event", kind = "sabotageFixed", sabotage = def?.Type ?? "", by });
    }

    private void TryTask(Player p, string taskId)
    {
        if (Phase != Phase.Play || p.IsDead) return;
        if (CommsDown) return;

        var task = p.Tasks.FirstOrDefault(t => t.Id == taskId);
        if (task is null || task.Done) return;
        if (Dist(p.X, p.Y, task.X, task.Y) > TaskRange) return;

        task.Done = true;
        p.TasksDone = p.Tasks.Count(t => t.Done);

        if (p.IsImpostor)
        {
            p.Net?.Send(new { t = "taskOk", id = task.Id, done = p.TasksDone, fake = true });
            return;
        }

        p.Net?.Send(new { t = "taskOk", id = task.Id, done = p.TasksDone });
        if (task.Visual && Settings.VisualTasks)
        {
            foreach (var other in _players)
            {
                if (other == p || other.IsDead) continue;
                if (Dist(other, p) <= 10)
                    other.Net?.Send(new { t = "event", kind = "visual", name = p.Name, color = p.Color, task = task.Name });
            }
        }
        CheckWin();
    }

    private void Chat(Player p, string text)
    {
        var clean = new string(text.Where(c => !char.IsControl(c)).ToArray()).Trim();
        if (clean.Length == 0) return;
        if (clean.Length > 200) clean = clean[..200];
        if (Phase != Phase.Meeting) return;

        _chat.Add(new ChatLine { From = p.Name, Color = p.Color, Text = clean, Dead = p.IsDead });
        if (_chat.Count > 60) _chat.RemoveAt(0);

        foreach (var other in _players)
        {
            if (other.Net is null) continue;
            if (p.IsDead && !other.IsDead) continue; // the dead talk to the dead
            other.Net.Send(new { t = "chat", from = p.Name, color = p.Color, text = clean, dead = p.IsDead });
        }
    }

    // ---------------------------------------------------------------- tick

    public void Step(float dt)
    {
        lock (_sync) StepCore(dt);
    }

    private void StepCore(float dt)
    {
        Age += dt;
        IdleFor = LiveConnectionCount == 0 ? IdleFor + dt : 0;

        if (Phase == Phase.Lobby)
        {
            if (Tick % 2 == 0) BroadcastSnapshots();
            Tick++;
            return;
        }

        Tick++;
        _phaseSeconds += dt;
        _emergencyCooldown = Math.Max(0, _emergencyCooldown - dt);

        if (Phase == Phase.Play)
        {
            StepSabotage(dt);

            foreach (var p in _players)
            {
                p.KillCd = Math.Max(0, p.KillCd - dt);
                p.SabCd = Math.Max(0, p.SabCd - dt);
                p.VentCd = Math.Max(0, p.VentCd - dt);
                if (p.IsBot) Think(p, dt);
                Move(p, dt);
            }
        }
        else if (Phase == Phase.Meeting)
        {
            if (!_voting && _phaseSeconds >= Settings.DiscussionTime)
            {
                _voting = true;
                Broadcast(new { t = "event", kind = "voting" });
            }
            if (_voting && _phaseSeconds >= Settings.DiscussionTime + Settings.VotingTime)
            {
                ResolveVotes();
            }
            else if (_voting)
            {
                foreach (var p in _players.Where(x => x.IsBot && !x.IsDead))
                {
                    if (_phaseSeconds > Settings.DiscussionTime + 5 && !_votes.ContainsKey(p.Id))
                        _votes[p.Id] = BotVote(p);
                }

                // Everyone voted: no need to stare at the timer.
                var aliveVoters = _players.Count(p => !p.IsDead);
                if (aliveVoters > 0 && _votes.Count >= aliveVoters && _phaseSeconds >= Settings.DiscussionTime + 1.5)
                    ResolveVotes();
            }
        }
        else if (Phase == Phase.Over && _phaseSeconds >= 25)
        {
            BackToLobby();
        }

        if (Phase != Phase.Lobby && Tick % 2 == 0) BroadcastSnapshots();
    }

    private void StepSabotage(float dt)
    {
        if (_sabotage is null) return;

        _sabotage.Elapsed += dt;
        foreach (var stale in _sabotage.Holds.Where(kv => kv.Value.Until <= _phaseSeconds).Select(kv => kv.Key).ToList())
            _sabotage.Holds.Remove(stale);

        var def = _sabotage.Def;
        if (def.Critical && def.Seconds > 0 && _sabotage.Elapsed >= def.Seconds)
        {
            var reason = def.Type == "o2" ? "The crew ran out of oxygen" : "The reactor melted down";
            _sabotage = null;
            End("impostor", reason);
        }
    }

    private string BotVote(Player bot)
    {
        var targets = _players.Where(p => p.Id != bot.Id && !p.IsDead).ToList();
        if (targets.Count == 0) return "skip";
        return _rng.NextDouble() < 0.55 ? targets[_rng.Next(targets.Count)].Id : "skip";
    }

    private void Move(Player p, float dt)
    {
        if (p.IsDead)
        {
            // Ghosts pass through walls.
            var gx = p.InX;
            var gy = p.InY;
            var glen = MathF.Sqrt(gx * gx + gy * gy);
            if (glen < 0.01f) return;
            p.X = Math.Clamp(p.X + gx / glen * BaseSpeed * dt, 0.5f, Map.File.Width - 0.5f);
            p.Y = Math.Clamp(p.Y + gy / glen * BaseSpeed * dt, 0.5f, Map.File.Height - 0.5f);
            return;
        }
        if (p.InVent || Phase != Phase.Play) return;

        var len = MathF.Sqrt(p.InX * p.InX + p.InY * p.InY);
        if (len < 0.01f) return;

        var speed = BaseSpeed * (float)Settings.PlayerSpeed;
        var vx = p.InX / len * speed * dt;
        var vy = p.InY / len * speed * dt;
        if (Map.CanOccupy(p.X + vx, p.Y, PlayerRadius)) p.X += vx;
        if (Map.CanOccupy(p.X, p.Y + vy, PlayerRadius)) p.Y += vy;
    }

    // ---------------------------------------------------------------- bots

    private void Think(Player bot, float dt)
    {
        if (bot.IsDead) return;

        bot.ThinkTimer -= dt;

        if (bot.IsImpostor)
        {
            var prey = _players
                .Where(p => !p.IsImpostor && !p.IsDead && !p.InVent)
                .OrderBy(p => Dist(bot, p))
                .FirstOrDefault();

            if (_sabotage is null && bot.SabCd <= 0 && bot.ThinkTimer <= 0 && _phaseSeconds > 12 && _rng.NextDouble() < 0.3)
            {
                var def = Map.File.Sabotages[_rng.Next(Map.File.Sabotages.Count)];
                TrySabotage(bot, def.Type);
                bot.ThinkTimer = 4;
            }

            if (prey is not null && Dist(bot, prey) < 9)
            {
                MoveToward(bot, prey.X, prey.Y, dt);
                if (Dist(bot, prey) <= Settings.KillRange && bot.KillCd <= 0) TryKill(bot, out _);
            }
            else
            {
                Wander(bot, dt);
            }
            return;
        }

        var body = _bodies.FirstOrDefault(b => Dist(bot.X, bot.Y, b.X, b.Y) <= ReportRange);
        if (body is not null)
        {
            TryReport(bot);
            return;
        }

        if (_sabotage is not null && _sabotage.Def.Fixes.Count > 0)
        {
            var fix = _sabotage.Def.Fixes[_players.IndexOf(bot) % _sabotage.Def.Fixes.Count];
            if (Dist(bot.X, bot.Y, fix.X, fix.Y) > 1.2f)
            {
                MoveToward(bot, fix.X, fix.Y, dt);
                return;
            }
            if (bot.ThinkTimer <= 0)
            {
                TryFix(bot, fix.Id);
                bot.ThinkTimer = 1.5;
            }
        }

        var task = bot.Tasks.FirstOrDefault(t => !t.Done);
        if (task is null) return;

        if (bot.GoalTaskId != task.Id)
        {
            bot.GoalTaskId = task.Id;
            bot.GoalX = task.X;
            bot.GoalY = task.Y;
            bot.Dwell = 0;
        }

        if (Dist(bot.X, bot.Y, task.X, task.Y) < 0.7f)
        {
            bot.Dwell += dt;
            if (bot.Dwell >= 2.5) TryTask(bot, task.Id);
            return;
        }

        MoveToward(bot, task.X, task.Y, dt);
    }

    private void Wander(Player bot, float dt)
    {
        if (bot.ThinkTimer <= 0)
        {
            bot.ThinkTimer = 3;
            var room = Map.File.Areas.Where(a => a.Kind == "room").ElementAt(_rng.Next(Map.File.Areas.Count(a => a.Kind == "room")));
            bot.GoalX = room.CenterX;
            bot.GoalY = room.CenterY;
        }
        if (Dist(bot.X, bot.Y, bot.GoalX, bot.GoalY) < 0.8f)
        {
            bot.ThinkTimer = 0;
            return;
        }
        MoveToward(bot, bot.GoalX, bot.GoalY, dt);
    }

    private void MoveToward(Player p, float tx, float ty, float dt)
    {
        var dx = tx - p.X;
        var dy = ty - p.Y;
        var len = MathF.Sqrt(dx * dx + dy * dy);
        if (len < 0.001f) return;
        var speed = BaseSpeed * (float)Settings.PlayerSpeed;
        var vx = dx / len * speed * dt;
        var vy = dy / len * speed * dt;
        if (Map.CanOccupy(p.X + vx, p.Y, PlayerRadius)) p.X += vx;
        else if (Map.CanOccupy(p.X, p.Y + vy, PlayerRadius)) p.Y += vy;
    }

    // ---------------------------------------------------------------- results

    private int CrewTaskDone() =>
        _players.Where(p => !p.IsImpostor).Sum(p => p.Tasks.Count(t => t.Done));

    private int CrewTaskTotal() =>
        _players.Where(p => !p.IsImpostor).Sum(p => p.Tasks.Count);

    private void CheckWin()
    {
        if (Phase is Phase.Over) return;

        if (ImpostorCount > 0 && AliveImpostors == 0)
        {
            End("crew", "Every impostor was ejected");
            return;
        }
        if (AliveImpostors > 0 && AliveImpostors >= AliveCrew)
        {
            End("impostor", "The impostors outnumber the crew");
            return;
        }

        var crew = _players.Where(p => !p.IsImpostor).ToList();
        if (crew.Count > 0 && crew.All(p => p.Tasks.Count > 0 && p.Tasks.All(t => t.Done)))
            End("crew", "Every task is complete");
    }

    private void End(string winner, string reason)
    {
        Winner = winner;
        Reason = reason;
        Phase = Phase.Over;
        _phaseSeconds = 0;
        _sabotage = null;
        BroadcastSnapshots();
    }

    private void BackToLobby()
    {
        Phase = Phase.Lobby;
        _phaseSeconds = 0;
        _bodies.Clear();
        _votes.Clear();
        _chat.Clear();
        _sabotage = null;
        Winner = null;
        Reason = "";
        FillBots = false;
        _players.RemoveAll(p => p.IsBot);
        foreach (var p in _players)
        {
            p.IsDead = false;
            p.IsImpostor = false;
            p.InVent = false;
            p.VentIndex = -1;
            p.Tasks.Clear();
            p.KillCd = 0;
            p.SabCd = 0;
            p.VentCd = 0;
            p.TasksDone = 0;
            p.X = Map.File.Spawns[0].X;
            p.Y = Map.File.Spawns[0].Y;
        }
        BroadcastLobby();
        BroadcastSnapshots();
    }

    // ---------------------------------------------------------------- messages

    private void Broadcast(object payload)
    {
        foreach (var p in _players) p.Net?.Send(payload);
    }

    private void BroadcastLobby()
    {
        var payload = new
        {
            t = "lobby",
            code = Code,
            host = Host?.Id,
            phase = Phase.ToString().ToLowerInvariant(),
            fillBots = FillBots,
            canStart = _players.Count >= MinPlayersToStart,
            players = _players.Select(p => new
            {
                id = p.Id,
                name = p.Name,
                color = p.Color,
                host = p.IsHost,
                bot = p.IsBot,
                dead = p.IsDead
            }),
            settings = Settings,
            max = MaxPlayers,
            min = MinPlayersToStart
        };
        Broadcast(payload);
    }

    private void BroadcastSnapshots()
    {
        foreach (var p in _players)
        {
            if (p.Net is null) continue;
            p.Net.Send(BuildSnapshot(p));
        }
    }

    private object BuildSnapshot(Player viewer)
    {
        var crewVision = VisionNormal * (float)Settings.CrewVision;
        var impostorVision = VisionNormal * (float)Settings.ImpostorVision;
        var vision = viewer.IsDead ? 999f
            : viewer.IsImpostor ? impostorVision
            : LightsOut ? VisionDark * (float)Settings.CrewVision
            : crewVision;
        var canSeeRoles = viewer.IsDead || viewer.IsImpostor || Phase == Phase.Over;
        var meeting = Phase == Phase.Meeting;
        var revealAll = meeting || Phase == Phase.Over;

        var seen = new List<object>();
        foreach (var p in _players)
        {
            if (p.Id != viewer.Id)
            {
                if (!revealAll && p.IsDead) continue;
                if (!revealAll && p.InVent) continue;
                if (!revealAll && Dist(viewer, p) > vision) continue;
                if (Phase == Phase.Play && !Map.HasLineOfSight(viewer.X, viewer.Y, p.X, p.Y)) continue;
            }

            seen.Add(new
            {
                id = p.Id,
                name = p.Name,
                color = p.Color,
                x = Round(p.X),
                y = Round(p.Y),
                dead = p.IsDead,
                imp = canSeeRoles && p.IsImpostor,
                bot = p.IsBot
            });
        }

        var bodies = _bodies
            .Where(b => meeting || viewer.IsDead || Dist(viewer.X, viewer.Y, b.X, b.Y) <= vision)
            .Select(b => new { id = b.Id, color = b.Color, x = Round(b.X), y = Round(b.Y) });

        var alive = _players.Where(p => !p.IsDead).Select(p => p.Id).ToList();

        var admin = Array.Empty<object>();
        var showAdmin = !viewer.IsDead && !CommsDown
                        && Map.File.Admin is { } adminPoint && Near(viewer, adminPoint, 2.6f);
        if (showAdmin)
        {
            admin = Map.File.Areas
                .Where(a => a.Kind == "room")
                .Select(a => new
                {
                    id = a.Id,
                    name = a.Name,
                    count = _players.Count(p => !p.IsDead && !p.InVent && a.Contains(p.X, p.Y))
                })
                .ToArray();
        }

        object? vitals = null;
        if (!viewer.IsDead && !CommsDown && Map.File.Vitals is { } vitalsPoint && Near(viewer, vitalsPoint, 2.6f))
        {
            vitals = _players.Select(p => new { id = p.Id, name = p.Name, color = p.Color, dead = p.IsDead }).ToArray();
        }

        object? sabotage = _sabotage is null ? null : new
        {
            type = _sabotage.Def.Type,
            name = _sabotage.Def.Name,
            critical = _sabotage.Def.Critical,
            endsIn = _sabotage.Def.Critical ? Math.Max(0, _sabotage.Def.Seconds - _sabotage.Elapsed) : 0,
            fixes = _sabotage.Def.Fixes.Select(f => new
            {
                id = f.Id,
                label = f.Label,
                x = f.X,
                y = f.Y,
                engaged = _sabotage.Holds.ContainsKey(f.Id)
            })
        };

        var barDone = Settings.TaskBarUpdates == "always" ? CrewTaskDone() : _barDone;
        var barTotal = Settings.TaskBarUpdates == "always" ? CrewTaskTotal() : _barTotal;
        if (Settings.TaskBarUpdates == "always")
        {
            _barDone = barDone;
            _barTotal = barTotal;
        }

        var chat = _chat.Where(c => viewer.IsDead || !c.Dead).ToList();

        return new
        {
            t = "snap",
            tick = Tick,
            phase = Phase.ToString().ToLowerInvariant(),
            you = new
            {
                id = viewer.Id,
                name = viewer.Name,
                color = viewer.Color,
                role = viewer.IsImpostor ? "impostor" : "crewmate",
                dead = viewer.IsDead,
                host = viewer.IsHost,
                killCd = Math.Round(viewer.KillCd, 1),
                sabCd = Math.Round(viewer.SabCd, 1),
                ventCd = Math.Round(viewer.VentCd, 1),
                inVent = viewer.InVent,
                vent = viewer.VentIndex,
                emergencyReady = Phase == Phase.Play && !viewer.IsDead && _meetingsLeft > 0
                                  && _emergencyCooldown <= 0 && Near(viewer, Map.File.Emergency, EmergencyRange),
                tasks = viewer.Tasks.Select(t => new
                {
                    id = t.Id,
                    name = t.Name,
                    kind = t.Kind,
                    category = t.Category,
                    room = t.Room,
                    x = t.X,
                    y = t.Y,
                    done = t.Done,
                    fake = t.Fake,
                    visual = t.Visual
                })
            },
            settings = Settings,
            players = seen,
            bodies,
            alive,
            sabotage,
            lightsOut = LightsOut,
            comms = CommsDown,
            taskBar = new { done = barDone, total = barTotal, hidden = Settings.TaskBarUpdates == "never" },
            emergency = new
            {
                x = Map.File.Emergency.X,
                y = Map.File.Emergency.Y,
                left = _meetingsLeft,
                cooldown = Math.Round(_emergencyCooldown, 1)
            },
            admin,
            vitals,
            meeting = meeting ? new
            {
                reporter = _reporter,
                victim = _victim,
                emergency = _emergencyMeeting,
                voting = _voting,
                endsIn = Math.Max(0, (_voting ? Settings.DiscussionTime + Settings.VotingTime : Settings.DiscussionTime) - _phaseSeconds),
                voted = _votes.Keys.ToList(),
                votes = Settings.AnonymousVotes ? null : _votes,
                anonymous = Settings.AnonymousVotes,
                chat
            } : null,
            result = Phase == Phase.Over ? new { winner = Winner, reason = Reason } : null,
            lastEject = _lastEjectName is null ? null : new
            {
                name = _lastEjectName,
                color = _lastEjectColor,
                wasImpostor = Settings.ConfirmEjects ? _lastEjectWasImpostor : (bool?)null
            }
        };
    }

    public string? HostId => Host?.Id;

    private sealed class SabotageState
    {
        public required SabotageDef Def { get; init; }
        public double Elapsed { get; set; }
        public Dictionary<string, FixHold> Holds { get; } = new();
    }

    private sealed class FixHold
    {
        public string PlayerId { get; init; } = "";
        public double Until { get; init; }
    }

    private static double Round(float v) => Math.Round(v, 2);
    private static float Dist(Player a, Player b) => Dist(a.X, a.Y, b.X, b.Y);
    private static float Dist(Player p, FixPoint f) => Dist(p.X, p.Y, f.X, f.Y);
    private static float Dist(Player p, Point f) => Dist(p.X, p.Y, f.X, f.Y);
    private static bool Near(Player p, FixPoint f, float range) => Dist(p, f) <= range;
    private static bool Near(Player p, Point f, float range) => Dist(p, f) <= range;
    private static float Dist(float x0, float y0, float x1, float y1)
    {
        var dx = x1 - x0;
        var dy = y1 - y0;
        return MathF.Sqrt(dx * dx + dy * dy);
    }
}
