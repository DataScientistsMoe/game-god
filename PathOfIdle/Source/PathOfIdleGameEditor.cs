using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using Il2Cpp;
using Il2CppInterop.Runtime;
using MelonLoader;
using UnityEngine;
using UnityEngine.Events;

[assembly: MelonInfo(typeof(PathOfIdleMac.GameEditor), "Path of Idle Game Editor", "2.8.0", "Local")]

namespace PathOfIdleMac;

public sealed partial class GameEditor : MelonMod
{
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, PropertyNameCaseInsensitive = true };
    private static readonly EAttrType[] Attributes = { EAttrType.STR, EAttrType.DEX, EAttrType.INT };
    private static readonly EItemType[] BagGroups = { EItemType.res, EItemType.rune, EItemType.curio };
    private static readonly (EResType Type, string Name)[] Currencies = { (EResType.gold, "金币"), (EResType.blood, "血液"), (EResType.bone, "白骨") };
    private readonly BattleMultipliers multipliers = new();
    private readonly Stopwatch clock = Stopwatch.StartNew();
    private readonly string runId = Guid.NewGuid().ToString("N");
    private string directory = "";
    private string lastRequest = "";
    private string legacyRequest = "";
    private string speedDirectory = "";
    private long nextSpeedStatus;
    private long nextPoll;
    private long nextHeartbeat;
    private UnityAction? renderCallback;

    public override void OnInitializeMelon()
    {
        speedDirectory = Path.Combine(Environment.GetEnvironmentVariable("PATH_OF_IDLE_MOD_HOME") ?? Environment.CurrentDirectory, "Control");
        directory = Path.Combine(speedDirectory, "Editor");
        Directory.CreateDirectory(directory);
        legacyRequest = ReadLegacySpeedRequest()?.Split(' ')[0] ?? "";
        try { lastRequest = ReadRequest()?.Id ?? ""; }
        catch (Exception error) when (error is JsonException or IOException) { LoggerInstance.Warning(error.Message); }
        try
        {
            renderCallback = DelegateSupport.ConvertDelegate<UnityAction>((Action)Poll);
            Application.add_onBeforeRender(renderCallback);
        }
        catch (Exception error) { LoggerInstance.Warning($"Renderer callback unavailable: {error.Message}"); }
        LoggerInstance.Msg("Path of Idle Game Editor ready.");
    }

    public override void OnUpdate() => Poll();

    public override void OnDeinitializeMelon()
    {
        if (renderCallback != null) Application.remove_onBeforeRender(renderCallback);
    }

    private void Poll()
    {
        var now = clock.ElapsedMilliseconds;
        if (directory.Length == 0 || now < nextPoll) return;
        nextPoll = now + 175;
        try
        {
            if (now >= nextHeartbeat)
            {
                nextHeartbeat = now + 750;
                Write("online.json", new { runId });
            }
            PollLegacySpeed(now);
            if (multipliers.HasDamageChanges)
            {
                try { multipliers.UpdateDamage(Game.dataMgr?.nowSeasonData); }
                catch (Exception error)
                {
                    LoggerInstance.Warning($"Stopping damage multiplier: {error.Message}");
                    try { multipliers.Set("damage", 1, null); }
                    catch (Exception restoreError) { LoggerInstance.Warning($"Damage restore failed: {restoreError.Message}"); }
                }
            }
            var request = ReadRequest();
            if (request == null || request.Id == lastRequest || !Guid.TryParse(request.Id, out _)) return;
            lastRequest = request.Id;
            try
            {
                var season = Game.dataMgr?.nowSeasonData;
                var token = GetToken(season);
                #if EDITOR_LAB
                if (request.Operation == "initialize-local-fixture")
                {
                    if (!Application.persistentDataPath.EndsWith("/PathOfTest", StringComparison.Ordinal))
                        throw new InvalidOperationException("Fixture initialization requires the isolated test application.");
                    if (season == null) throw new InvalidOperationException("No season fixture is loaded.");
                    season.Init();
                    season.GameInit();
                    Write("response.json", new Reply(request.Id, true, "Isolated game objects initialized.", GetToken(season), Array.Empty<Row>()));
                    return;
                }
#endif
                if (request.Operation == "list")
                {
                    Write("response.json", new Reply(request.Id, true, GetNotice(season), token, ListRows(request.Category, season)));
                    return;
                }
                if (request.Token != token || request.Operation != "apply")
                    throw new InvalidOperationException("游戏或存档已切换，请刷新后重试。");
                var result = Apply(request, season);
                LoggerInstance.Msg($"Applied {request.Category}/{request.Action}.");
                Row[]? updatedRows;
                try { updatedRows = ListRows(request.Category, season); }
                catch (Exception error)
                {
                    updatedRows = null;
                    result += "请手动刷新列表。";
                    LoggerInstance.Warning($"Refresh after applied operation: {error.Message}");
                }
                Write("response.json", new Reply(request.Id, true, result, token, updatedRows));
            }
            catch (Exception error)
            {
                LoggerInstance.Warning($"{request.Category}/{request.Action}: {error.Message}");
                Write("response.json", new Reply(request.Id, false, error.Message, "", Array.Empty<Row>()));
            }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException)
        {
            nextPoll = now + 1000;
        }
    }

    private string? ReadLegacySpeedRequest()
    {
        var file = Path.Combine(speedDirectory, "request.txt");
        return File.Exists(file) ? File.ReadAllText(file).Trim() : null;
    }

    private void PollLegacySpeed(long now)
    {
        var parts = ReadLegacySpeedRequest()?.Split(' ');
        var changed = false;
        if (parts is { Length: 2 } && parts[0] != legacyRequest && Guid.TryParse(parts[0], out _))
        {
            legacyRequest = parts[0];
            if (parts[1] is "1" or "2" or "4")
            {
                Time.timeScale = float.Parse(parts[1], CultureInfo.InvariantCulture);
                changed = true;
            }
        }
        if (!changed && now < nextSpeedStatus) return;
        nextSpeedStatus = now + 900;
        var path = Path.Combine(speedDirectory, "state.txt");
        File.WriteAllText(path + ".next", $"{legacyRequest}\n{Number(Time.timeScale)}\n");
        File.Move(path + ".next", path, true);
    }

    private Request? ReadRequest()
    {
        var file = Path.Combine(directory, "request.json");
        return File.Exists(file) ? JsonSerializer.Deserialize<Request>(File.ReadAllText(file), Json) : null;
    }

    private void Write<T>(string name, T value)
    {
        var destination = Path.Combine(directory, name);
        var temp = destination + ".tmp";
        File.WriteAllText(temp, JsonSerializer.Serialize(value, Json));
        File.Move(temp, destination, true);
    }

    private string GetToken(SeasonData? season) => season == null ? runId : $"{runId}/{season.seasonId}/{season.saveSlotId}/{season.nativeSeasonData?.diffId}";
    private static string SaveLabel(SeasonData season) =>
        $"{TSeason.create()[season.seasonId].name} · 槽位 {season.saveSlotId} · {SeasonDiffSys.GetDiffName(SeasonDiffSys.GetNowDiffId())}";
    private static string GetNotice(SeasonData? season) => season?.lordData == null ? "进入游戏存档后可编辑进度。" : SaveLabel(season);
    private static bool IsPlaying(SeasonData? season) =>
        season?.nativeSeasonData != null && Game.gameScene?.activeSave?.Pointer == season.nativeSeasonData.Pointer;
    private static bool CanContinue(SeasonData? season) =>
        season?.nativeSeasonData != null && !IsPlaying(season) && Game.mainScene?.hasDataArea?.activeInHierarchy == true;

    private static LordData Lord(SeasonData? season) => season?.lordData ?? throw new InvalidOperationException("请先进入游戏存档。");
    private static TownData Town(SeasonData? season) => season?.townData ?? throw new InvalidOperationException("请先进入游戏城镇。");

    private Row MultiplierRow(string id, string title, string detail)
    {
        var value = multipliers.Get(id).ToString("0.#######", CultureInfo.InvariantCulture);
        return new Row(id, title, detail, $"{value}×", new[] { Act(id, "应用倍率", new Field("multiplier", "倍率（0.1～10）", value, Array.Empty<Option>())) });
    }

    private Row[] ListRows(string category, SeasonData? season) => category switch
    {
        "play" => new[]
        {
            new Row("speed", "游戏速度", "Unity 时间倍率", Number(Time.timeScale), new[] { Act("speed", "应用倍速", Choice("speed", "倍速", Number(Time.timeScale), new[] { new Option("0.5", "0.5×"), new Option("1", "1×"), new Option("2", "2×"), new Option("3", "3×"), new Option("4", "4×") })) }),
            MultiplierRow("drop", "敌人掉率", "调整敌人战利品的掉落规则"),
            MultiplierRow("damage", "己方伤害", "调整冒险中的己方战斗伤害加成"),
            MultiplierRow("xp", "击杀经验", "角色击败普通敌人和首领获得的经验")
        },
        "progress" => ProgressRows(season),
        "currency" => CurrencyRows(Town(season)).ToArray(),
        "inventory" => InventoryRows(Lord(season), false).ToArray(),
        "items" => ItemTemplates().ToArray(),
        "gear" => InventoryRows(Lord(season), true).ToArray(),
        "equipment" => EquipmentTemplates().ToArray(),
        "perfect" when CanContinue(season) =>
            new[] { new Row("continue","继续游戏",$"赛季 {season!.seasonId} · 槽位 {season.saveSlotId}", "", new[]{Act("perfect.continue","继续游戏")}) },
        "perfect" when IsPlaying(season) => PerfectRows(season!).ToArray(),
        "perfect" => throw new InvalidOperationException("请在主菜单选择继续游戏，进入城镇后刷新。"),
        "heroes" => HeroRows(Lord(season)).Concat(IsPlaying(season)
            ? GrowthBatches(season!).Where(b=>b.Row.Id.StartsWith("growth/hero")).Select(b=>b.Row)
            : Array.Empty<Row>()).ToArray(),
        "lord" when IsPlaying(season) => LordRows(Lord(season)).Append(JobLevels(season!)).ToArray(),
        "lord" => throw new InvalidOperationException("请先进入游戏城镇。"),
        _ => throw new InvalidOperationException("未知的编辑分类。")
    };

    private static IEnumerable<Row> CurrencyRows(TownData town)
    {
        foreach (var (type, name) in Currencies)
        {
            var current = town.GetRes(type);
            var max = town.GetResMax(type);
            yield return new Row(((int)type).ToString(), name, $"上限 {max:N0}", current.ToString("N0"), new[] {
                Act("set", "设为指定数量", FieldOf("count", "目标数量", current)),
                Act("add", "增加数量", FieldOf("count", "增加", 1000)),
                Act("fill", "补到游戏上限") });
        }
    }

    // The in-game rune tab can be filtered. Use the same full list for display and slot validation.
    private static Il2CppSystem.Collections.Generic.List<ItemFieldData>? BagFields(LordBagData bag, EItemType type) =>
        type == EItemType.rune && bag.runeAllFieldList != null ? bag.runeAllFieldList : bag.GetFieldList(type);

    private static string? Label(string? name, string kind, int id) =>
        string.IsNullOrWhiteSpace(name) ? (id > 0 ? $"{kind} #{id}" : null) : name;

    private static string? Subtype(EItemType type, int value) => type switch
    {
        EItemType.rune => (ERuneType)value switch { ERuneType.atk => "攻击", ERuneType.def => "防御", _ => null },
        EItemType.tool => (EToolType)value switch
        {
            EToolType.equipBox => "装备箱", EToolType.runeBox => "符文箱", EToolType.randomRune => "随机符文",
            _ => "其他道具"
        },
        _ => null
    };

    // Load localized labels once per snapshot, rather than crossing the game bridge per field.
    private sealed class ItemLabels
    {
        private readonly Dictionary<int, string> item = new();
        private readonly Dictionary<int, string> rune = new();

        public ItemLabels()
        {
            foreach (var pair in TItemQuality.create())
                if (pair.Value?.name is string name) item[pair.Key] = name;
            foreach (var pair in TRuneQuality.create())
                if (pair.Value?.name is string name) rune[pair.Key] = name;
        }

        public ItemFilter Info(EItemType type, int quality, int subtype)
        {
            var name = (type == EItemType.rune ? rune : item).GetValueOrDefault(quality);
            return new ItemFilter(ItemType(type), Subtype(type, subtype), Label(name, "品质", quality), quality);
        }
    }

    private sealed class GearLabels
    {
        private readonly Dictionary<int, string> parts = new();
        private readonly Dictionary<int, string> sets = new();
        private readonly Dictionary<int, string> qualities = new();
        private readonly Dictionary<int, string> weapons = new();
        private readonly Dictionary<int, string> grades = new();

        public GearLabels()
        {
            foreach (var pair in TEquipPart.create())
                if (pair.Value?.name is string name) parts[pair.Key] = name;
            foreach (var pair in TEquipSets.create())
                if (pair.Value?.name is string name) sets[pair.Key] = name;
            foreach (var pair in TEquipQuality.create())
                if (pair.Value?.name is string name) qualities[pair.Key] = name;
            foreach (var pair in TWeaponType.create())
                if (pair.Value?.name is string name) weapons[pair.Key] = name;
            foreach (var pair in TEquipGrade.create())
                if (pair.Value?.name is string name) grades[pair.Key] = name;
        }

        public ItemFilter Info(TEquip? template, int quality, int? grade = null)
        {
            var part = template?.part ?? 0;
            var set = template?.setsId ?? 0;
            var kind = template != null && part == (int)EEquipPart.weapon ? weapons.GetValueOrDefault(template.minType) : null;
            var gradeName = grade.HasValue ? grades.GetValueOrDefault(grade.Value) : null;
            return new ItemFilter("装备", kind, Label(qualities.GetValueOrDefault(quality), "品质", quality), quality,
                Label(parts.GetValueOrDefault(part), "部位", part), part,
                set > 0 ? Label(sets.GetValueOrDefault(set), "套装", set) : null, gradeName, grade);
        }
    }

    private static IEnumerable<Row> InventoryRows(LordData lord, bool gearOnly)
    {
        var bag = lord.lordBagData ?? throw new InvalidOperationException("请先继续游戏，等背包加载后刷新。");
        var gear = gearOnly ? new GearLabels() : null;
        var items = gearOnly ? null : new ItemLabels();
        var groups = gearOnly ? new[] { EItemType.equip } : BagGroups;
        foreach (var group in groups)
            foreach (var row in BagRows(BagFields(bag, group), (int)group, false, gear, items)) yield return row;
        if (!gearOnly)
            foreach (var row in BagRows(lord.lordWalletData?.fieldList, 0, true, null, items)) yield return row;
    }

    private static IEnumerable<Row> BagRows(Il2CppSystem.Collections.Generic.List<ItemFieldData>? fields, int group, bool wallet, GearLabels? gear, ItemLabels? items)
    {
        var gearOnly = gear != null;
        if (fields == null) yield break;
        for (var index = 0; index < fields.Count; index++)
        {
            var field = fields[index];
            var item = field?.itemData;
            var data = item?.saveItemData;
            if (field?.saveItemFieldData == null || item == null || data == null || (data.type == EItemType.equip) != gearOnly || data.type == EItemType.none) continue;
            var key = $"{(wallet ? 1 : 0)}/{group}/{field.saveItemFieldData.index}/{(int)data.type}/{data.id}/{data.quality}/{data.level}";
            var title = item.GetName() ?? $"物品 {data.id}";
            var description = $"{(wallet ? "道具袋" : "背包")} · {ItemType(data.type)} · #{data.id}";
            if (gearOnly)
            {
                var info = gear!.Info(item.itemEquipData?.tEquipData, data.quality, data.mainAttrGrade);
                yield return new Row(key, title, $"{description} · 锻造 +{data.forgeLevel}", $"等级 {data.level}", new[] {
                    Act("gear.level", "调整装备等级", FieldOf("level", "装备等级", data.level)),
                    Act("gear.reroll", "重随机稀有词条效果"),
                    Act("gear.forge", "锻造提升一级") }) { Filter = info };
                if (data.affixList != null && item.itemEquipData != null)
                {
                    var table = TAffix.create();
                    for (var affixIndex = 0; affixIndex < data.affixList.Count; affixIndex++)
                    {
                        var affix = data.affixList[affixIndex];
                        if (affix == null || !affix.IsOperableRareAffix()) continue;
                        var label = table.ContainsKey(affix.id) ? table[affix.id].des : null;
                        var cap = Math.Max(affix.level, item.itemEquipData.tFiniallEquipLevelData?.affixMaxLevel ?? affix.level);
                        var actions = cap > 1 ? new[] { Act("gear.affix", "调整词条等级并保留随机值", FieldOf("level", $"词条等级（1–{cap}）", affix.level)) } : Array.Empty<RowAction>();
                        yield return new Row($"{key}/{affixIndex}/{affix.id}/{affix.quality}", label ?? $"词条 #{affix.id}", $"{title} · 已有稀有词条 · 等级上限 {cap}", $"等级 {affix.level}", actions) { Parent = key };
                    }
                }
            }
            else
            {
                var subtype = item.itemRuneData?.tRuneData?.type ?? item.itemToolData?.tToolData?.type ?? -1;
                var quality = item.itemRuneData?.tRuneQualityData?.id ?? item.tItemQualityData?.id ?? data.quality;
                yield return new Row(key, title, description, $"×{data.count}", new[] { Act("stack", "修改堆叠数量", FieldOf("count", "数量（0 为移除）", data.count)) }) { Filter = items!.Info(data.type, quality, subtype) };
            }
        }
    }

    private static IEnumerable<Row> ItemTemplates()
    {
        var labels = new ItemLabels();
        var latest = Game.dataMgr?.nowVersionData?.equipBoxMaxLevel ?? 0;
        var boxOptions = new List<Option>();
        foreach (var pair in TBoxLevel.create())
            if (pair.Key <= latest && pair.Value != null) boxOptions.Add(new Option(pair.Key.ToString(), $"等级 {pair.Key}"));
        var boxLevels = OrderOptions(boxOptions);
        var runeOptions = new List<Option>();
        foreach (var pair in TRuneQuality.create())
            if (pair.Value != null) runeOptions.Add(new Option(pair.Key.ToString(), pair.Value.name ?? $"品级 {pair.Key}"));
        var qualities = OrderOptions(runeOptions);
        foreach (var pair in TRes.create())
            if (pair.Value != null && !Currencies.Any(entry => (int)entry.Type == pair.Key)) yield return NewItem(labels, EItemType.res, pair.Key, pair.Value.name, pair.Value.quality);
        foreach (var pair in TTool.create())
        {
            if (pair.Value == null) continue;
            var box = pair.Value.type == (int)EToolType.equipBox;
            if (box && boxLevels.Length == 0) continue;
            yield return NewItem(labels, EItemType.tool, pair.Key, pair.Value.name, pair.Value.quality, pair.Value.type, box ? Choice("level", "宝箱等级", boxLevels[0].Value, boxLevels) : null);
        }
        foreach (var pair in TRune.create()) if (pair.Value != null && qualities.Length > 0) yield return NewItem(labels, EItemType.rune, pair.Key, pair.Value.name, pair.Value.baseQuality, pair.Value.type, Choice("quality", "符文品级", qualities[0].Value, qualities));
        foreach (var pair in TCurio.create()) if (pair.Value != null) yield return NewItem(labels, EItemType.curio, pair.Key, pair.Value.name, pair.Value.quality);
    }

    private static Row NewItem(ItemLabels labels, EItemType type, int id, string? name, int quality, int subtype = -1, Field? extra = null)
    {
        var count = FieldOf("count", "添加数量", 1);
        return new Row($"{(int)type}/{id}", name ?? $"物品 {id}", $"{ItemType(type)} · #{id}", "", new[] { extra == null ? Act("item.add", "加入背包", count) : Act("item.add", "加入背包", count, extra) }) { Filter = labels.Info(type, quality, subtype) };
    }

    private static IEnumerable<Row> EquipmentTemplates()
    {
        var labels = new GearLabels();
        var gearOptions = new List<Option>();
        foreach (var pair in TEquipQuality.create())
            if (pair.Value != null) gearOptions.Add(new Option(pair.Key.ToString(), pair.Value.name ?? $"品级 {pair.Key}"));
        var qualities = OrderOptions(gearOptions);
        var groups = new Dictionary<(int Quality, int Part, int Type, int Source, int Level), HashSet<int>>();
        foreach (var pair in TEquip.create())
        {
            if (pair.Value is not { } template || template.name == null) continue;
            var allowed = qualities.Where(option => SupportsQuality(template, int.Parse(option.Value), groups)).ToArray();
            if (allowed.Length == 0) continue;
            var defaultQuality = allowed.FirstOrDefault(option => option.Value == template.baseQuality.ToString())?.Value ?? allowed[0].Value;
            yield return new Row(pair.Key.ToString(), template.name, $"装备模板 #{pair.Key}", "", new[] { Act("gear.create", "生成并加入背包", FieldOf("level", "装备等级", 1), Choice("quality", "装备品级", defaultQuality, allowed)) }) { Filter = labels.Info(template, template.baseQuality) };
        }
    }

    private static bool SupportsQuality(TEquip template, int quality, Dictionary<(int, int, int, int, int), HashSet<int>> groups)
    {
        if (quality == template.baseQuality) return true;
        var group = (quality, template.part, template.minType, template.specialGet, template.boxLevel);
        if (!groups.TryGetValue(group, out var available))
        {
            available = new HashSet<int>();
            var ids = EquipSys.CollectRandomEquipIds(quality, template.part, template.minType, template.specialGet, template.boxLevel);
            if (ids != null) foreach (var id in ids) available.Add(id);
            groups.Add(group, available);
        }
        return available.Contains(template.id);
    }

    private static IEnumerable<Row> HeroRows(LordData lord)
    {
        var qualities = new List<Option>();
        foreach (var pair in THeroQuality.create())
        {
            var quality = pair.Value;
            if (quality == null || pair.Key < 1 || pair.Key > 99) continue;
            var title = string.IsNullOrWhiteSpace(quality.name) ? $"品级 {pair.Key}" : quality.name;
            qualities.Add(new Option(pair.Key.ToString(), title,
                $"初始天赋点 {quality.talentPoint} · 每级主属性池 +{quality.mainAttrGrow} · 每级基础属性池 +{quality.baseAttrGrow}"));
        }
        var options = OrderOptions(qualities);
        foreach (var field in lord.heroFieldList)
        {
            var hero = field?.heroData;
            var save = hero?.saveHeroData;
            if (hero == null || save == null) continue;
            var id = save.uniqueId.ToString();
            var name = string.IsNullOrWhiteSpace(save.name) ? $"角色 #{id}" : save.name;
            yield return new Row(id, name, $"{hero.jobName} · 等级 {save.level} · 品级 {save.quality} · 赐福 {save.blessLevel}", $"天赋点 {save.talentRemainPoint}", new[] {
                Act("hero.exp", "增加经验", FieldOf("count", "经验", 1000)),
                Act("hero.points", "增加可用天赋点", FieldOf("count", "天赋点", 1)),
                Act("hero.name", "改名", new Field("name", "名字", name, Array.Empty<Option>())),
                Act("hero.bless", "提升一级赐福"),
                Act("hero.attributes", "编辑力量、敏捷和智力", HeroStatFields(save)),
                Act("hero.quality", "调整品级", Choice("quality", "目标品级", save.quality.ToString(), options)) })
                { Busy = hero.IsAdventureBusy() };
            if (hero.heroTalentData?.talentDic == null) continue;
            foreach (var pair in hero.heroTalentData.talentDic)
            {
                var talent = pair.Value;
                if (talent?.saveTalentData == null || Disabled(talent.tTalentData)) continue;
                var data = talent.saveTalentData;
                var level = data.isInspired ? talent.GetLevel() : data.level;
                var levelField = FieldOf("level", "目标技能等级", level) with {
                    Min = data.isInspired ? talent.baseLevel : 0, Max = talent.GetTalentLevelCap()
                };
                var prefix = data.isInspired ? "启发 · " : data.isAlien ? "跨职 · " : "";
                yield return new Row($"{id}/{pair.Key}", prefix+(talent.tTalentData?.name ?? $"技能 #{pair.Key}"), $"{name} · 天赋 #{pair.Key}", $"等级 {level}", new[] { Act("hero.talent", "调整已存在的技能等级", levelField) });
            }
        }
    }

    private static Field[] HeroStatFields(SaveHeroData save) => Attributes.Select(type =>
        new Field(type.ToString(), AttrName(type), Number(save.baseAttrDic != null && save.baseAttrDic.ContainsKey(type) ? save.baseAttrDic[type] : 0), Array.Empty<Option>())).ToArray();

    private static Field[] JobStatFields(SaveLordJobData save) => Attributes.Select(type => FieldOf(type.ToString(), AttrName(type),
        save.attrUpDic != null && save.attrUpDic.ContainsKey((int)type) ? save.attrUpDic[(int)type] : 0)).ToArray();

    private static string AttrName(EAttrType type) => type switch { EAttrType.STR => "力量", EAttrType.DEX => "敏捷", EAttrType.INT => "智力", _ => type.ToString() };

    private static IEnumerable<Row> LordRows(LordData lord)
    {
        var save = lord.saveLordData;
        yield return new Row("lord", "崇拜者", $"经验与等级 · 升级还需 {Math.Max(0, lord.GetRequiredExp()-save.exp)} 经验", $"等级 {save.level}", new[] { Act("lord.exp", "增加经验", FieldOf("count", "经验", 1000)) });
        if (lord.jobDic == null) yield break;
        foreach (var pair in lord.jobDic)
        {
            var job = pair.Value;
            if (job?.saveLordJobData == null) continue;
            var budget = JobAttributeBudget(job.saveLordJobData);
            var actions = new List<RowAction>();
            if (budget > 0) actions.Add(Act("lord.attributes", "分配魔偶属性点", JobStatFields(job.saveLordJobData)));
            yield return new Row(pair.Key.ToString(), job.tHeroJobData?.name ?? $"魔偶 #{pair.Key}", $"职业魔偶 · 属性点上限 {budget}", $"等级 {job.saveLordJobData.level}", actions.ToArray());
        }
    }

    private string Apply(Request request, SeasonData? season)
    {
        if (request.Category == "play" && request.Action == "speed")
        {
            var speed = request.Text("speed") switch { "0.5" => 0.5f, "1" => 1f, "2" => 2f, "3" => 3f, "4" => 4f, _ => throw new InvalidOperationException("请选择一个有效的倍速。") };
            Time.timeScale = speed;
            return $"已应用 {Number(Time.timeScale)}×。";
        }
        if (request.Category == "play")
        {
            if (!float.TryParse(request.Text("multiplier"), NumberStyles.Float, CultureInfo.InvariantCulture, out var value)
                || !float.IsFinite(value) || value < 0.1f || value > 10f)
                throw new InvalidOperationException("请输入 0.1 到 10 之间的倍率。");
            multipliers.Set(request.Action, value, season);
            return $"已应用 {value.ToString("0.#######", CultureInfo.InvariantCulture)}×。";
        }
        if (request.Category == "perfect" && request.Row == "continue" && request.Action == "perfect.continue")
        {
            Require(CanContinue(season), "请在游戏主菜单继续游戏。");
            Game.mainScene!.OnContinueBtnClick();
            return "正在载入游戏，进入城镇后请刷新。";
        }
        if (Lord(season).lordBagData == null)
            throw new InvalidOperationException("请先继续游戏，等城镇加载后再修改。");
        return request.Category switch
        {
            "progress" when request.Action == "progress.apply" => ApplyProgress(request,season!),
            "currency" => EditCurrency(request, Town(season)),
            "items" when request.Action == "item.add" => AddItem(request, Lord(season)),
            "equipment" when request.Action == "gear.create" => CreateEquipment(request, Lord(season)),
            "inventory" when request.Action == "stack" => EditStack(request, Lord(season)),
            "gear" => EditGear(request, Lord(season)),
            "perfect" when request.Action is "perfect.fill" or "perfect.upgrade" or "perfect.recruit" or "perfect.train" => ApplyFormation(request, season!),
            "heroes" when request.Action == "perfect.optimize" && request.Row.StartsWith("growth/hero") => Optimize(request,season!),
            "perfect" when request.Action == "perfect.optimize" => Optimize(request,season!),
            "perfect" when request.Action == "perfect.add" => AddPerfect(request.Row, season!),
            "heroes" => EditHero(request, Lord(season)),
            "lord" when request.Action == "lord.jobs" => SetJobLevels(request,season!),
            "lord" => EditLord(request, Lord(season)),
            _ => throw new InvalidOperationException("当前操作不可用。")
        };
    }

    private static string EditCurrency(Request request, TownData town)
    {
        var type = (EResType)int.Parse(request.Row);
        var entry = Currencies.First(x => x.Type == type);
        var current = town.GetRes(type);
        var max = town.GetResMax(type);
        if (max < 1) throw new InvalidOperationException("游戏还未加载该资源。");
        var target = request.Action switch
        {
            "fill" => max,
            "set" => request.Int("count", 0, max),
            "add" => (int)Math.Min(max, (long)current + request.Int("count", 1, int.MaxValue)),
            _ => throw new InvalidOperationException("未知的资源操作。")
        };
        if (target != current) town.AddRes(type, target - current);
        var result = town.GetRes(type);
        if (result != target) throw new InvalidOperationException($"游戏返回的{entry.Name}为 {result:N0}，与目标 {target:N0} 不一致。");
        return $"{entry.Name}：{current:N0} → {result:N0}。";
    }

    private static string AddItem(Request request, LordData lord)
    {
        var keys = GetKeys(request.Row, 2);
        var type = (EItemType)keys[0];
        var id = keys[1];
        var count = request.Int("count", 1, 100000);
        SaveItemData? save = null;
        if (type == EItemType.res && TRes.create().ContainsKey(id)) save = SaveItemData.CreateRes(id, count);
        else if (type == EItemType.tool && TTool.create().ContainsKey(id))
        {
            var box = TTool.create()[id].type == (int)EToolType.equipBox;
            var level = box ? request.Int("level", 1, Game.dataMgr.nowVersionData.equipBoxMaxLevel) : 1;
            if (!box || TBoxLevel.create().ContainsKey(level)) save = SaveItemData.CreateTool(id, count, level);
        }
        else if (type == EItemType.rune && TRune.create().ContainsKey(id))
        {
            var quality = request.Int("quality", 0, 99);
            if (TRuneQuality.create().ContainsKey(quality)) save = SaveItemData.CreateRune(id, quality, count);
        }
        else if (type == EItemType.curio && TCurio.create().ContainsKey(id)) save = SaveItemData.CreateCurio(id, count);
        return AddToBag(lord, save);
    }

    private static string CreateEquipment(Request request, LordData lord)
    {
        var id = int.Parse(request.Row);
        var templates = TEquip.create();
        if (!templates.ContainsKey(id)) throw new InvalidOperationException("该装备模板已变更，请刷新。");
        var template = templates[id];
        var level = request.Int("level", 1, 9999);
        var quality = request.Int("quality", 0, 99);
        if (!TEquipLevel.create().ContainsKey(level) || !TEquipQuality.create().ContainsKey(quality))
            throw new InvalidOperationException("当前装备等级或品级不在游戏表中。");
        if (!SupportsQuality(template, quality, new Dictionary<(int, int, int, int, int), HashSet<int>>()))
            throw new InvalidOperationException("该模板不支持所选品级，请刷新装备库。");
        return AddToBag(lord, SaveItemData.CreateEquip(id, quality, level, 0, false));
    }

    private static string AddToBag(LordData lord, SaveItemData? save)
    {
        var bag = lord.lordBagData ?? throw new InvalidOperationException("请先继续游戏并进入城镇，等背包加载后重试。");
        var item = save == null ? null : ItemData.Create(save, EItemPosType.bag, 0);
        if (item == null) throw new InvalidOperationException("游戏没有生成该物品。");
        if (!bag.CanAddItemToBagOrWallet(item) || !bag.addItemToBag(item))
            throw new InvalidOperationException("游戏拒绝加入物品，可能是对应背包已满。");
        return $"已加入「{item.GetName()}」。";
    }

    private static (ItemFieldData Field, bool Wallet) FindItem(LordData lord, string key)
    {
        var k = GetKeys(key, 7);
        var fields = k[0] == 1 ? lord.lordWalletData.fieldList : BagFields(lord.lordBagData, (EItemType)k[1]);
        if (fields != null)
            foreach (var field in fields)
            {
                var data = field?.itemData?.saveItemData;
                if (field?.saveItemFieldData?.index == k[2] && data != null && (int)data.type == k[3] && data.id == k[4] && data.quality == k[5] && data.level == k[6])
                    return (field, k[0] == 1);
            }
        throw new InvalidOperationException("原物品已经移动或发生变化，请刷新背包。");
    }

    private static string EditStack(Request request, LordData lord)
    {
        var (field, wallet) = FindItem(lord, request.Row);
        var data = field.itemData.saveItemData;
        if (data.type == EItemType.equip) throw new InvalidOperationException("装备不支持堆叠编辑。");
        var name = field.itemData.GetName();
        var count = request.Int("count", 0, 100000);
        var difference = count - data.count;
        if (difference > 0)
        {
            if (wallet) lord.lordWalletData.StackItem(field, difference);
            else lord.lordBagData.StackItem(field, difference);
        }
        if (difference < 0)
        {
            if (wallet) lord.lordWalletData.ReduceItem(field, -difference);
            else lord.lordBagData.ReduceItem(field, -difference);
        }
        var actual = field.itemData?.saveItemData?.count ?? 0;
        return $"「{name}」当前堆叠：{actual}。";
    }

    private static string EditGear(Request request, LordData lord)
    {
        var parts = request.Row.Split('/');
        var itemKey = parts.Length == 10 ? string.Join("/", parts.Take(7)) : request.Row;
        var (field, _) = FindItem(lord, itemKey);
        var item = field.itemData;
        var equip = item.itemEquipData ?? throw new InvalidOperationException("该物品不是装备。");
        var save = item.saveItemData;
        switch (request.Action)
        {
            case "gear.level":
                var level = request.Int("level", 1, 9999);
                if (!TEquipLevel.create().ContainsKey(level)) throw new InvalidOperationException("当前版本没有这个装备等级。");
                equip.ChangeEquipLevel(level - save.level);
                return $"已按游戏规则重算装备，等级 {save.level}。";
            case "gear.reroll":
                if (!equip.HasRareAffix() || !equip.TryRerollRareAffixEffectKeepLevel())
                    throw new InvalidOperationException("此装备没有可重随的稀有词条，或游戏拒绝了本次操作。");
                return "已用原生重随规则更新稀有词条，保留原词条等级。";
            case "gear.affix":
                if (parts.Length != 10 || save.affixList == null) throw new InvalidOperationException("请选择一个现有词条。");
                var index = int.Parse(parts[7]);
                if (index < 0 || index >= save.affixList.Count) throw new InvalidOperationException("词条已变更，请刷新装备。");
                var affix = save.affixList[index];
                if (affix == null || affix.id != int.Parse(parts[8]) || affix.quality != int.Parse(parts[9]) || !affix.IsOperableRareAffix())
                    throw new InvalidOperationException("词条已变更或不支持该操作。");
                var maxAffixLevel = equip.tFiniallEquipLevelData?.affixMaxLevel ?? affix.level;
                var targetAffixLevel = request.Int("level", 1, Math.Max(affix.level, maxAffixLevel));
                affix.SetLevelPreserveRoll(targetAffixLevel);
                equip.Init();
                return $"词条当前等级 {affix.level}。";
            case "gear.forge":
                if (!TEquipForge.create().ContainsKey(save.forgeLevel + 1) || equip.GetForgePrice() <= 0)
                    throw new InvalidOperationException("当前装备没有可用的下一级锻造。");
                var before = save.forgeLevel;
                equip.AddForgeLevel(1);
                if (save.forgeLevel == before) throw new InvalidOperationException("游戏未提升该装备的锻造等级。");
                return $"当前锻造 +{save.forgeLevel}。";
            default: throw new InvalidOperationException("未知的装备操作。");
        }
    }

    private static string EditHero(Request request, LordData lord)
    {
        var keys = request.Row.Split('/');
        var id = int.Parse(keys[0]);
        HeroData? hero = null;
        foreach (var field in lord.heroFieldList)
        {
            if (field?.heroData?.saveHeroData?.uniqueId != id) continue;
            hero = field.heroData;
            break;
        }
        if (hero == null) throw new InvalidOperationException("角色已变更，请刷新。");
        if (hero.IsAdventureBusy()) throw new InvalidOperationException("该角色正在冒险，请先返回城镇。");
        var save = hero.saveHeroData;
        switch (request.Action)
        {
            case "hero.exp": hero.AddExp(request.Int("count", 1, 1000000)); return $"当前等级 {save.level}，经验 {save.exp:N0}。";
            case "hero.points": hero.heroTalentData.GetTalentPoint(request.Int("count", 1, 1000)); return $"可用天赋点：{save.talentRemainPoint}。";
            case "hero.name":
                var name = request.Text("name").Trim();
                if (name.Length is < 1 or > 32 || name.Any(char.IsControl)) throw new InvalidOperationException("请填写 1–32 个可显示字符的角色名。");
                hero.SetName(name);
                return $"角色名：{save.name}。";
            case "hero.bless":
                if (!THeroBlessLevel.create().ContainsKey(save.blessLevel + 1)) throw new InvalidOperationException("该角色已达赐福表上限。");
                var bless = save.blessLevel;
                hero.BlessLevelUp();
                if (save.blessLevel <= bless) throw new InvalidOperationException("游戏没有提升赐福等级。");
                return $"当前赐福等级 {save.blessLevel}。";
            case "hero.quality":
                var target = request.Int("quality", 1, 99);
                var qualityTable = THeroQuality.create();
                if (!qualityTable.ContainsKey(target)) throw new InvalidOperationException("所选品级不在游戏表中。");
                for (var step = 0; step < qualityTable.Count && save.quality != target; step++)
                {
                    var before = save.quality;
                    var direction = Math.Sign(target - before);
                    if (!qualityTable.ContainsKey(before + direction)) break;
                    hero.ChangeQuality(direction > 0 ? 100 : 0);
                    if (save.quality != before + direction) break;
                }
                return save.quality == target ? $"当前品级 {save.quality}。" : $"游戏实际调整到品级 {save.quality}，未达到目标。";
            case "hero.attributes":
                var next = Attributes.Select(type => request.Decimal(type.ToString(), 0, 100000)).ToArray();
                var previous = Attributes.Select(type => save.baseAttrDic.ContainsKey(type) ? save.baseAttrDic[type] : 0).ToArray();
                try
                {
                    for (var i = 0; i < Attributes.Length; i++) save.baseAttrDic[Attributes[i]] = next[i];
                    hero.Init();
                    Game.eventMgr?.sendEvent(EEvent.heroLevelUp, hero);
                }
                catch
                {
                    for (var i = 0; i < Attributes.Length; i++) save.baseAttrDic[Attributes[i]] = previous[i];
                    hero.Init();
                    throw;
                }
                return "已应用角色三维属性，并重新计算派生属性。";
            case "hero.talent":
                if (keys.Length != 2) throw new InvalidOperationException("请选择一项现有天赋。");
                var talentId = int.Parse(keys[1]);
                var talent = hero.heroTalentData.talentDic[talentId];
                Require(!Disabled(talent.tTalentData), "当前难度已禁用此专精。");
                int DisplayLevel() => talent.saveTalentData.isInspired ? talent.GetLevel() : talent.saveTalentData.level;
                var desired = request.Int("level", talent.saveTalentData.isInspired ? talent.baseLevel : 0, talent.GetTalentLevelCap());
                var delta = desired - DisplayLevel();
                if (delta > 0) hero.heroTalentData.AddTalentPoint(talent, delta);
                if (delta < 0) hero.heroTalentData.RemoveTalentPoint(talent, -delta);
                return $"天赋实际等级：{DisplayLevel()}。";
            default: throw new InvalidOperationException("未知的角色操作。");
        }
    }

    private static string EditLord(Request request, LordData lord)
    {
        if (request.Action == "lord.exp")
        {
            lord.AddExp(request.Int("count", 1, 1000000), true);
            return $"崇拜者等级 {lord.saveLordData.level}，经验 {lord.saveLordData.exp:N0}。";
        }
        if (request.Action == "lord.attributes")
        {
            var job = lord.jobDic[int.Parse(request.Row)];
            var save = job.saveLordJobData;
            var existing = save.attrUpDic;
            var next = Attributes.Select(type => request.Int(type.ToString(), 0, 100000)).ToArray();
            var budget = JobAttributeBudget(save);
            if (next.Sum() > budget) throw new InvalidOperationException($"三个属性的总和不能超过当前可用的 {budget} 点。");
            var data = existing ?? new Il2CppSystem.Collections.Generic.Dictionary<int, int>();
            var previous = Attributes.Select(type => data.ContainsKey((int)type) ? data[(int)type] : 0).ToArray();
            try
            {
                save.attrUpDic = data;
                for (var i = 0; i < Attributes.Length; i++) data[(int)Attributes[i]] = next[i];
                job.RebuildAttributeBonuses();
                lord.RefreshJobTalentBonuses(job.saveLordJobData.jobId);
            }
            catch
            {
                for (var i = 0; i < Attributes.Length; i++) data[(int)Attributes[i]] = previous[i];
                save.attrUpDic = existing;
                job.RebuildAttributeBonuses();
                throw;
            }
            return "已重新分配魔偶属性点。";
        }
        throw new InvalidOperationException("未知的崇拜者操作。");
    }

    private static int JobAttributeBudget(SaveLordJobData save)
    {
        var total = 0;
        foreach (var row in TJobLevel.create())
            if (row.Key < save.level && row.Value != null) total = checked(total + Math.Max(0, row.Value.totalAttr));
        return total;
    }

    private static int[] GetKeys(string key, int length)
    {
        var parts = key.Split('/');
        if (parts.Length != length) throw new InvalidOperationException("选择已失效，请刷新后重试。");
        return parts.Select(int.Parse).ToArray();
    }

    private static string ItemType(EItemType type) => type switch { EItemType.res => "资源", EItemType.tool => "道具／宝箱", EItemType.rune => "符文", EItemType.curio => "奇物", EItemType.equip => "装备", _ => "物品" };
    private static Option[] OrderOptions(List<Option> values) => values.OrderBy(x => int.Parse(x.Value)).ToArray();
    private static string Number(float value) => value.ToString("0.##", CultureInfo.InvariantCulture);
    private static Field FieldOf(string id, string label, int value) => new(id, label, value.ToString(CultureInfo.InvariantCulture), Array.Empty<Option>());
    private static Field Choice(string id, string label, string value, Option[] options) => new(id, label, value, options);
    private static RowAction Act(string key, string label, params Field[] fields) => new(key, label, fields);
}

public sealed class Request
{
    public string Id { get; set; } = "";
    public string Operation { get; set; } = "";
    public string Category { get; set; } = "";
    public string Row { get; set; } = "";
    public string Action { get; set; } = "";
    public string Token { get; set; } = "";
    public Dictionary<string, string> Values { get; set; } = new();
    public string Text(string key) => Values.TryGetValue(key, out var value) ? value : "";
    public float Decimal(string key, float low, float high)
    {
        if (float.TryParse(Text(key), NumberStyles.Float, CultureInfo.InvariantCulture, out var value) && value >= low && value <= high) return value;
        throw new InvalidOperationException($"请输入 {low:0.##} 到 {high:0.##} 之间的数值。");
    }
    public int Int(string key, int low, int high)
    {
        if (int.TryParse(Text(key), NumberStyles.Integer, CultureInfo.InvariantCulture, out var value) && value >= low && value <= high) return value;
        throw new InvalidOperationException($"请输入 {low:N0} 到 {high:N0} 之间的整数。");
    }
}

public sealed record Option(string Value, string Label, string? Detail = null);
public sealed record Field(string Id, string Label, string DefaultValue, Option[] Options, int? Max = null, int Min = 0);
public sealed record RowAction(string Id, string Label, Field[] Fields);
public sealed record ItemFilter(string Group, string? Subtype, string? Quality, int QualityId,
    string? Part = null, int? PartId = null, string? Set = null, string? Grade = null, int? GradeId = null);
public sealed record BuildProfile(int JobId, string Role, string Description, string Skills, string Equipment, string Runes);
public sealed record Row(string Id, string Title, string Detail, string Value, RowAction[] Actions)
{
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public ProgressView? Progress { get; init; }
    public bool Busy { get; init; }
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public FormationView? Formation { get; init; }
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public BuildProfile? Profile { get; init; }
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public ItemFilter? Filter { get; init; }
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public string? Parent { get; init; }
}
public sealed record Reply(string Id, bool Ok, string Message, string Token, Row[]? Rows);
