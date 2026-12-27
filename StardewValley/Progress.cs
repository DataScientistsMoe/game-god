using System;
using System.Collections.Generic;
using System.Linq;
using StardewValley;

namespace GameGod.Farm;

internal sealed partial class FarmMod
{
    private sealed record Advance(string Id, int Target);
    private sealed record Milestone(string Id, string Group, string Name, string Detail, int Current, int Max, string Blocked);
    private sealed record Step(Milestone Data, Action<int> Run);

    // Build an allowlist from current game objects. Never accept event IDs,
    // arbitrary mail flags, field names, or construction coordinates as commands.
    private static IEnumerable<Step> Progress()
    {
        Farmer p = Game1.player;
        foreach (var step in QuickSteps(p)) yield return step;
        foreach (var step in DailySteps(p)) yield return step;
        yield return new(new("farmer:hp","farmer","生命上限","同时恢复生命",p.maxHealth,Math.Max(p.maxHealth,500),""),n=>p.health=p.maxHealth=n);
        yield return new(new("farmer:energy","farmer","体力上限","同时恢复体力",p.maxStamina.Value,Math.Max(p.maxStamina.Value,1000),""),n=>{p.maxStamina.Value=n;p.Stamina=n;});
        yield return new(new("farmer:qi","farmer","齐钻","补至目标数量",p.QiGems,Math.Max(p.QiGems,9999),""),n=>p.QiGems=n);
        var names = new[] { "农耕", "钓鱼", "采集", "采矿", "战斗" };
        foreach (int i in Enumerable.Range(0, names.Length))
        {
            int level = p.GetUnmodifiedSkillLevel(i);
            int xp = p.experiencePoints[i];
            bool valid = level is >= 0 and <= 10 && xp >= Math.Max(0, Farmer.getBaseExperienceForLevel(level))
                && (level == 10 || xp < Farmer.getBaseExperienceForLevel(level + 1));
            yield return new(new($"skill:{i}", "skill", names[i], $"已有 {xp:N0} 经验", level, 10,
                valid ? "" : "技能等级与经验不一致，请先核对存档。"), target =>
            {
                int amount = Farmer.getBaseExperienceForLevel(target) - xp;
                Require(amount > 0 && p.experiencePoints[i] == xp, "技能经验变化，请刷新。");
                // Preserve vanilla overnight level-up screens, recipes and profession choices.
                p.gainExperience(i, amount);
                Require(p.GetUnmodifiedSkillLevel(i) == target && p.experiencePoints[i] == xp + amount,
                    names[i] + " 经验回读异常。");
            });
        }

        Step Flag(string id, string name, string detail, Func<bool> get, Action set) =>
            new(new("unlock:" + id, "unlock", name, detail, get() ? 1 : 0, 1, ""), _ =>
            {
                set();
                Require(get(), name + " 解锁回读失败。");
            });
        yield return Flag("recipes","全部制作配方","保留已有制作记录",()=>CraftingRecipe.craftingRecipes.Keys.All(p.craftingRecipes.ContainsKey),()=>{
            foreach(var key in CraftingRecipe.craftingRecipes.Keys) if(!p.craftingRecipes.ContainsKey(key)) p.craftingRecipes.Add(key,0);
        });
        yield return Flag("cooking","全部烹饪配方","保留已有烹饪记录",()=>CraftingRecipe.cookingRecipes.Keys.All(p.cookingRecipes.ContainsKey),()=>{
            foreach(var key in CraftingRecipe.cookingRecipes.Keys) if(!p.cookingRecipes.ContainsKey(key)) p.cookingRecipes.Add(key,0);
        });
        yield return Flag("dwarf", "矮人语教程", "与矮人对话和交易。", () => p.canUnderstandDwarves, () => p.canUnderstandDwarves = true);
        yield return Flag("sewer", "生锈的钥匙", "获得下水道入口权限。", () => p.hasRustyKey, () => p.hasRustyKey = true);
        yield return Flag("skull", "骷髅钥匙", "可开启沙漠骷髅洞穴，仍需自行到达沙漠。", () => p.hasSkullKey, () => p.hasSkullKey = true);
        yield return Flag("club", "会员卡", "允许进入沙漠绿洲商店内的赌场。", () => p.hasClubCard, () => p.hasClubCard = true);
        yield return Flag("charm", "特别的魅力", "永久增加每日运气。", () => p.hasSpecialCharm, () => p.hasSpecialCharm = true);
        yield return Flag("town", "城镇钥匙", "可在营业时间外进入多数镇内建筑。", () => p.HasTownKey, () => p.HasTownKey = true);
        yield return Flag("glass", "放大镜", "开始发现秘密纸条。", () => p.hasMagnifyingGlass, () => p.hasMagnifyingGlass = true);
        yield return Flag("junimo", "祝尼魔文字", "可读社区中心卷轴，保留原有献祭进度。", () => p.mailReceived.Contains("canReadJunimoText"), () => p.mailReceived.Add("canReadJunimoText"));

        if (p.daysUntilHouseUpgrade.Value > 0)
            yield return Overnight("house", "住宅升级", p.daysUntilHouseUpgrade);
        if (p.toolBeingUpgraded.Value != null && p.daysLeftForToolUpgrade.Value > 0)
            yield return Overnight("tool", "铁匠铺 · " + p.toolBeingUpgraded.Value.DisplayName, p.daysLeftForToolUpgrade);

        foreach (var b in Game1.getFarm().buildings)
        {
            int build = b.daysOfConstructionLeft.Value, upgrade = b.daysUntilUpgrade.Value;
            if (build <= 0 && upgrade <= 0) continue;
            string type = b.buildingType.Value;
            string destination = upgrade > 0 ? b.upgradeName.Value : type;
            string id = $"building:{b.tileX.Value}:{b.tileY.Value}:{type}:{destination}";
            string detail = $"{(upgrade > 0 ? "升级" : "新建")} · 坐标 ({b.tileX.Value}, {b.tileY.Value})";
            var name = Game1.buildingData.TryGetValue(destination ?? "", out var data)
                ? StardewValley.TokenizableStrings.TokenParser.ParseText(data.Name) : type;
            string blocked = data == null || (build > 0 && upgrade > 0) ? "建筑数据异常，请在游戏里完成。" : "";
            yield return new(new(id, "building", name, detail, Math.Max(build, upgrade), 0, blocked), _ =>
            {
                b.FinishConstruction(false);
                Require(b.daysOfConstructionLeft.Value <= 0 && b.daysUntilUpgrade.Value <= 0 &&
                    b.buildingType.Value == destination, name + " 完工回读异常。");
            });
        }
    }

    private static Step Overnight(string id, string title, Netcode.NetInt days) =>
        new(new("overnight:" + id, "building", title, "睡一晚后按游戏流程结算", days.Value, 1, ""), _ =>
        {
            days.Value = 1;
            Require(days.Value == 1, title + " 剩余时间回读异常。");
        });

    private static Milestone[] ProgressData() => Progress().Select(step => step.Data).ToArray();

    private static Action? PlanProgress(Advance[]? changes)
    {
        if (changes == null || changes.Length == 0) return null;
        Require(changes.Length <= 64, "一次最多处理 64 项进度。");
        var available = Progress().ToDictionary(x => x.Data.Id);
        var selected = new List<(Step step, int target)>();
        foreach (var change in changes)
        {
            if (change == null || !available.Remove(change.Id, out var step))
                throw new InvalidOperationException("进度项已过期或重复，请刷新。");
            var x = step.Data;
            Require(x.Blocked == "" && (x.Group is "action" or "stack"
                ? change.Target>=1 && change.Target<=x.Max && change.Target!=x.Current
                : x.Group is "skill" or "friend" or "farmer"
                ? change.Target > x.Current && change.Target <= x.Max
                : change.Target == x.Max && x.Current != x.Max), x.Name + " 的目标无效。");
            Require(x.Group != "weather" || !selected.Any(a=>a.step.Data.Group=="weather"),"只能选择一种天气。");
            selected.Add((step, change.Target));
        }
        return () =>
        {
            foreach (var (step, target) in selected.OrderBy(s => s.step.Data.Group == "building"))
                step.Run(target);
        };
    }
}
