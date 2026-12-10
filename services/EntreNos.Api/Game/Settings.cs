using System.Text.Json;

namespace EntreNos.Api.Game;

/// <summary>
/// Every host setting from the lobby. The server clamps every value, so a bad
/// or hostile client can never make an unplayable match.
/// </summary>
public sealed class RoomSettings
{
    public int Impostors { get; set; }
    public bool ConfirmEjects { get; set; } = true;
    public int EmergencyMeetings { get; set; } = 1;
    public double EmergencyCooldown { get; set; } = 15;
    public double DiscussionTime { get; set; } = 30;
    public double VotingTime { get; set; } = 60;
    public double PlayerSpeed { get; set; } = 1;
    public double CrewVision { get; set; } = 1;
    public double ImpostorVision { get; set; } = 1;
    public double KillCooldown { get; set; } = 25;
    public string KillDistance { get; set; } = "medium";
    public string TaskBarUpdates { get; set; } = "always";
    public bool VisualTasks { get; set; } = true;
    public int CommonTasks { get; set; } = 1;
    public int LongTasks { get; set; } = 1;
    public int ShortTasks { get; set; } = 2;
    public bool AnonymousVotes { get; set; }

    public double KillRange => KillDistance switch
    {
        "short" => 1.2,
        "long" => 2.6,
        _ => 1.8
    };

    public int ImpostorCount(int players)
    {
        if (Impostors > 0) return Math.Min(Impostors, Math.Max(1, players / 3));
        return players <= 6 ? 1 : players <= 10 ? 2 : 3;
    }

    public int TaskCount => CommonTasks + LongTasks + ShortTasks;

    public void Apply(JsonElement patch)
    {
        if (patch.ValueKind != JsonValueKind.Object) return;

        Impostors = Int(patch, "impostors", 0, 3, Impostors);
        ConfirmEjects = Bool(patch, "confirmEjects", ConfirmEjects);
        EmergencyMeetings = Int(patch, "emergencyMeetings", 0, 3, EmergencyMeetings);
        EmergencyCooldown = Num(patch, "emergencyCooldown", 10, 60, EmergencyCooldown);
        DiscussionTime = Num(patch, "discussionTime", 15, 120, DiscussionTime);
        VotingTime = Num(patch, "votingTime", 15, 120, VotingTime);
        PlayerSpeed = Num(patch, "playerSpeed", 0.5, 2, PlayerSpeed);
        CrewVision = Num(patch, "crewVision", 0.25, 2, CrewVision);
        ImpostorVision = Num(patch, "impostorVision", 0.25, 2, ImpostorVision);
        KillCooldown = Num(patch, "killCooldown", 10, 60, KillCooldown);
        KillDistance = Choice(patch, "killDistance", new[] { "short", "medium", "long" }, KillDistance);
        TaskBarUpdates = Choice(patch, "taskBarUpdates", new[] { "always", "meetings", "never" }, TaskBarUpdates);
        VisualTasks = Bool(patch, "visualTasks", VisualTasks);
        CommonTasks = Int(patch, "commonTasks", 0, 2, CommonTasks);
        LongTasks = Int(patch, "longTasks", 0, 3, LongTasks);
        ShortTasks = Int(patch, "shortTasks", 0, 5, ShortTasks);
        AnonymousVotes = Bool(patch, "anonymousVotes", AnonymousVotes);

        // A match needs at least one task per crewmate.
        if (TaskCount == 0) ShortTasks = 1;
    }

    private static int Int(JsonElement e, string name, int min, int max, int fallback) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var n)
            ? Math.Clamp(n, min, max) : fallback;

    private static double Num(JsonElement e, string name, double min, double max, double fallback) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var n)
            && double.IsFinite(n) ? Math.Clamp(n, min, max) : fallback;

    private static bool Bool(JsonElement e, string name, bool fallback) =>
        e.TryGetProperty(name, out var v) && v.ValueKind is JsonValueKind.True or JsonValueKind.False
            ? v.GetBoolean() : fallback;

    private static string Choice(JsonElement e, string name, string[] allowed, string fallback)
    {
        if (!e.TryGetProperty(name, out var v) || v.ValueKind != JsonValueKind.String) return fallback;
        var text = v.GetString();
        return text is not null && allowed.Contains(text, StringComparer.OrdinalIgnoreCase)
            ? text.ToLowerInvariant() : fallback;
    }
}
