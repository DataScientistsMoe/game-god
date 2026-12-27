using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Security.Cryptography;
using StardewModdingAPI;
using StardewValley;

namespace GameGod.Farm;

internal sealed partial class FarmMod : Mod
{
    private sealed record Draft(Order[] Orders, int? Money, bool Heal, bool Energy, Advance[]? Progress, string[]? Assists);
    private sealed record Request(string Id, string Run, long Deadline, string? Token, Draft? Draft);
    private readonly JsonSerializerOptions json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private readonly string process = Guid.NewGuid().ToString("N");
    private string channel = "";
    private string lastId = "";
    private int epoch;

    public override void Entry(IModHelper helper)
    {
        InstallTools(helper);
        channel = Path.GetFullPath(Path.Combine(helper.DirectoryPath, "..", "..", "GameGodControl"));
        Directory.CreateDirectory(channel);
        helper.Events.GameLoop.SaveLoaded += (_, _) => ResetAssists();
        helper.Events.GameLoop.DayStarted += (_, _) => epoch++;
        helper.Events.GameLoop.ReturnedToTitle += (_, _) => ResetAssists();
        helper.Events.GameLoop.UpdateTicked += (_, e) =>
        {
            if (assists.Length > 0)
            {
                try { Maintain(e.IsMultipleOf(60)); }
                catch (Exception ex) { ResetAssists(); Monitor.Log("已停用局内辅助 " + ex, LogLevel.Error); }
            }
            if (!Context.IsMainPlayer || !e.IsMultipleOf(6)) return;
            try { Tick(e.IsMultipleOf(30)); }
            catch (Exception ex) { Monitor.LogOnce(ex.Message, LogLevel.Error); }
        };
    }

    private static void Require(bool ok, string message)
    {
        if (!ok) throw new InvalidOperationException(message);
    }

    private static string Blocked()
    {
        if (Game1.version != "1.6.15") return "此版本未验证，请使用星露谷 1.6.15。";
        if (!Context.IsWorldReady || Game1.game1.IsSaving) return "从游戏主菜单选择单人农场，读档或保存结束后刷新。";
        if (Context.IsMultiplayer || Context.IsSplitScreen || !Context.IsMainPlayer || Game1.getAllFarmers().Skip(1).Any())
            return "仅支持单人农场。联机、分屏或含其他农夫的世界已锁定。";
        if (!Context.IsPlayerFree || Game1.eventUp || Game1.player.health <= 0)
            return "请先关闭游戏菜单，等待剧情或当天结算结束后刷新。";
        if (string.IsNullOrEmpty(Constants.CurrentSavePath)) return "首次存盘后才能备份，请在游戏内睡觉保存后刷新。";
        return "";
    }

    private void Write(string file, object value)
    {
        var path = Path.Combine(channel, file);
        File.WriteAllBytes(path + ".tmp", JsonSerializer.SerializeToUtf8Bytes(value, json));
        File.Move(path + ".tmp", path, true);
    }

    private void Tick(bool heartbeat)
    {
        var path = Path.Combine(channel, "request.json");
        if (!heartbeat && !File.Exists(path)) return;
        string issue = Blocked();
        string run = $"{process}/{epoch}/{(issue == "" ? "ready" : "wait")}";
        string save = issue == "" ? Constants.SaveFolderName ?? "" : "";
        if (heartbeat) Write("status.json", new { run, save, message = issue });
        if (!File.Exists(path)) return;
        Request? request;
        // Claim once, before parsing. A request left behind by a crashed process
        // cannot apply in another session or after the short deadline.
        string claimed = Path.Combine(channel, "claimed.json");
        File.Move(path, claimed, true);
        try { request = JsonSerializer.Deserialize<Request>(File.ReadAllBytes(claimed), json); }
        finally { File.Delete(claimed); }
        if (request is null || request.Id == lastId) return;
        lastId = request.Id;
        bool applied = false;
        try
        {
            Require(request.Run == run && issue == "", issue == "" ? "农场或日期已变化，请刷新。" : issue);
            Require(request.Deadline > DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), "请求已过期，请刷新。");
            if (request.Draft != null)
            {
                Require(request.Token == Stamp(run), "农场、背包或玩家数据已改变，请刷新后重新选择。");
                Apply(request.Draft);
                applied = true;
            }
            var p = Game1.player;
            var snapshot = new {
                workshopTools = true, farmTools = true, assists, token = Stamp(run), farm = p.farmName.Value, player = p.Name,
                year = Game1.year, season = Game1.currentSeason, day = Game1.dayOfMonth,
                capacity = p.MaxItems, money = p.Money, health = p.health, maxHealth = p.maxHealth,
                stamina = p.Stamina, maxStamina = p.MaxStamina,
                skills = new[] { "农耕", "钓鱼", "采集", "采矿", "战斗" }
                    .Select((name, i) => new { name, level = p.GetUnmodifiedSkillLevel(i) }).ToArray(),
                slots = Backpack(), catalog = Catalog(), progress = ProgressData()
            };
            Write("response.json", new { request.Id, run, save, snapshot });
        }
        catch (Exception ex)
        {
            Monitor.Log(ex.ToString(), LogLevel.Warn);
            Write("response.json", new { request.Id, error = applied ? "已执行但回读失败，请刷新核对，勿重复提交。" : ex.Message });
        }
    }

    private string Stamp(string run)
    {
        var p = Game1.player;
        var bytes = JsonSerializer.SerializeToUtf8Bytes(new {
            run, assists, Constants.SaveFolderName, Game1.uniqueIDForThisGame, p.UniqueMultiplayerID,
            Game1.year, Game1.currentSeason, Game1.dayOfMonth, p.MaxItems, p.Money,
            p.health, p.maxHealth, p.Stamina, p.MaxStamina, slots = Backpack(), progress = ProgressData(),
            xp = p.experiencePoints.ToArray(), levels = p.newLevels.ToArray()
        }, json);
        return Convert.ToHexString(SHA256.HashData(bytes));
    }

    private void Apply(Draft draft)
    {
        var p = Game1.player;
        if (draft.Assists != null)
            Require(draft.Assists.Distinct().Count() == draft.Assists.Length &&
                draft.Assists.All(id => id is "health" or "stamina" or "clock" or "water" or "fishing" or "animals" or "machines" or "bite" or "can" or "grow" or "speed" or "phase" or "chop" or "craft" or "chest" or "wallet" or "stack"), "局内辅助选项无效。");
        var orders = draft.Orders ?? throw new InvalidOperationException("缺少物品清单。");
        Require(orders.Length <= 36 && draft.Money is null or >= 0 and <= 99999999, "清单过长或金额超出范围。");
        var before = Backpack();
        var inventory = p.Items.ToArray();
        var counts = inventory.Select(item => item?.Stack ?? 0).ToArray();
        var money = p.Money;
        var earned = p.totalMoneyEarned;
        var health = p.health;
        var stamina = p.Stamina;
        var add = orders.Length == 0 ? null : Plan(orders);
        if (draft.Progress?.Any(a=>a.Id.StartsWith("warp:",StringComparison.Ordinal)) == true)
            Require(draft.Progress.Length == 1 && draft.Assists == null && draft.Money == null && !draft.Heal &&
                !draft.Energy && orders.Length == 0, "瞬移需要单独提交。");
        if(draft.Progress?.Any(x=>x.Id.StartsWith("action:") || x.Id.StartsWith("pack:") || x.Id.StartsWith("chest:"))==true)
            Require(draft.Progress.Length==1 && draft.Assists==null && draft.Money==null &&
                !draft.Heal && !draft.Energy && orders.Length==0,"快捷操作需单独提交。");
        var advance = PlanProgress(draft.Progress);
        int Count(Slot[] slots, Order order) => slots.Where(s => s.Id == order.Id && s.Quality == order.Quality).Sum(s => s.Count);
        try
        {
            add?.Invoke();
            if (draft.Money.HasValue) p._money = draft.Money.Value; // Wallet only. Money setter also grants lifetime earnings and achievements.
            if (draft.Heal && health < p.maxHealth) p.health = p.maxHealth;
            if (draft.Energy && stamina < p.MaxStamina) p.Stamina = p.MaxStamina;
            var result = Backpack();
            foreach (var order in orders)
            {
                var n = Count(before, order);
                var want = order.Mode == "target" ? Math.Max(n, order.Count) : n + order.Count;
                Require(Count(result, order) == want, "物品数量校验失败。");
            }
            Require(p.totalMoneyEarned == earned && p.Money == (draft.Money ?? money) && (!draft.Heal || p.health >= p.maxHealth)
                && (!draft.Energy || p.Stamina >= p.MaxStamina), "玩家属性校验失败。");
            Require((draft.Assists != null && !assists.OrderBy(x=>x).SequenceEqual(draft.Assists.OrderBy(x=>x))) || advance != null || !before.SequenceEqual(result) || p.Money != money || p.health != health || p.Stamina != stamina,
                "目标已经满足，未添加物品。");
        }
        catch
        {
            for (int i = 0; i < inventory.Length; i++)
            {
                if (inventory[i] != null && inventory[i].Stack != counts[i]) inventory[i].Stack = counts[i];
                if (p.Items[i] != inventory[i]) p.Items[i] = inventory[i];
            }
            p._money = money;
            p.totalMoneyEarned = earned;
            p.health = health;
            p.Stamina = stamina;
            throw;
        }
        // Native construction callbacks and level-up events are not reversible.
        // Validate the full batch first and report any partial result explicitly.
        try
        {
            advance?.Invoke();
            if (draft.Assists != null) { Phase(null); assists = draft.Assists; }
        }
        catch (Exception ex)
        {
            throw new InvalidOperationException("可能已部分应用，请勿重复提交。核对后再保存，或退出不保存并读档。" + ex.Message, ex);
        }
    }
}
