using System;
using System.Collections.Generic;
using System.Linq;
using Il2Cpp;
using RuneSlots = Il2CppSystem.Collections.Generic.List<Il2Cpp.SaveSlotRuneData>;
using RuneItems = Il2CppSystem.Collections.Generic.List<Il2Cpp.ItemData>;

namespace PathOfIdleMac;

public sealed partial class GameEditor
{
    private static int MythBudget()
    {
        // An absent native Nullable cannot be marshalled by Il2CppInterop.
        if (!SeasonDiffSys.HasActiveSpecial(SeasonDiffSys.SpecialTypeMythEquipLimit, 0)) return 2;
        var limit = SeasonDiffSys.GetMythEquipLimitByTaboo();
        return limit != null && limit.HasValue ? Math.Clamp(limit.Value, 0, 2) : 2;
    }

    // Prefer the matching mythic upgrade without breaking a set or a rune word.
    private static Plan Upgrade(Plan plan)
    {
        var table = TEquip.create();
        var gear = (int[])plan.Equipment.Clone();
        // If four-piece bonuses are suppressed, look for a compatible second
        // pair using only the same class and overlapping non-weapon slots.
        if (plan.Set > 0 && SeasonDiffSys.IsFourPieceSetBonusDisabledByTaboo()
            && gear.Count(id => table[id].setsId == plan.Set) == 4)
        {
            foreach (var other in Plans)
            {
                if (other.Build/100 != plan.Build/100 || other.Set == 0 || other.Set == plan.Set) continue;
                var pair = Enumerable.Range(2, gear.Length - 2).Where(i =>
                    table[gear[i]].setsId == plan.Set && table[other.Equipment[i]].setsId == other.Set &&
                    table[gear[i]].part == table[other.Equipment[i]].part).Take(2).ToArray();
                if (pair.Length != 2) continue;
                foreach (int i in pair) gear[i] = other.Equipment[i];
                break;
            }
        }
        int remaining = MythBudget() - gear.Count(id => table[id].baseQuality == 5);
        foreach (var i in Enumerable.Range(0, gear.Length))
        {
            var t = table[gear[i]];
            if (remaining <= 0 || t.baseQuality != 4 || t.upMyth == 0) continue;
            var myth = table[t.upMyth];
            if (myth.part != t.part || myth.baseQuality != 5 || myth.name != t.name) continue;
            gear[i] = myth.id;
            remaining--;
        }
        return plan with { Equipment = gear };
    }

    // Priorities use the game's TAffix IDs. Only choose from this item's rare pool.
    private static int[] Preferred(Plan p)
    {
        int[] core = p.Build switch
        {
            101 or 201 => new[]{10811,10821,10771,10571,10221},
            102 => new[]{10541,10051,10221,10751},
            103 => new[]{10771,10811,10831,10571},
            104 or 106 => new[]{10341,10751,10431,10511},
            105 => new[]{10221,10821,10811,10921,10341,10891},
            202 => new[]{10531,10431,10711,10571,10561},
            203 => new[]{10831,10841,10521,10711},
            204 => new[]{10441,10921,10711,10221},
            207 => new[]{10441,10941,10221,10751},
            301 => new[]{10561,11201,11231,10721,10061},
            302 or 307 => new[]{10541,10761,10361,10721},
            303 => new[]{10651,10551,10761,10721},
            304 or 405 => new[]{10721,10561,10761,10831},
            306 => new[]{10741,10281,10721,10551,10351},
            401 => new[]{10561,10771,10811,10281,10221},
            402 or 403 or 603 => new[]{10911,10811,10771,10821,10221},
            407 => new[]{10641,10541,10751,10341},
            501 => new[]{11231,11201,10711,10521},
            502 => new[]{10831,10841,10531,10751,10351},
            503 => new[]{10921,10711,10531,10221},
            504 => new[]{10711,10561,10571,10351},
            506 => new[]{10531,10751,10841,10051},
            601 => new[]{10551,10721,11231,10761},
            602 => new[]{10811,10821,10911,10771,10361,10281},
            605 => new[]{10751,10541,10711,10061},
            607 => new[]{10241,10281,10761,10721},
            _ => throw new InvalidOperationException("流派词条缺失。")
        };
        bool magic = p.Build / 100 is 3 or 4 or 6;
        return core.Concat(new[]{10381,10771,10591,10111,10791,magic ? 10581 : 10571,
            magic ? 10061 : 10051,10881,10691,10221,10121,10891,10871,10671,10681,10441,10281}).ToArray();
    }

    private static void OptimizeAffixes(SaveItemData save, TEquip template, Plan p)
    {
        var chosen = new HashSet<int>();
        var pool = new HashSet<int>();
        foreach (var id in template.rareAffixArr) if (!SeasonDiffSys.IsRareAffixExcludedByTaboo(id)) pool.Add(id);
        var ranked = Preferred(p).Concat(template.suggestPreferenceAffixArr ?? Array.Empty<int>())
            .Concat(pool.OrderBy(id => id)).Where(pool.Contains).Distinct().ToArray();
        var cap = TEquipLevel.create()[save.level + save.forgeLevel].affixMaxLevel;
        foreach (var a in save.affixList)
        {
            if (a.IsOperableRareAffix())
            {
                var id = ranked.FirstOrDefault(chosen.Add);
                Require(id != 0, $"装备 {template.name} 的词条池不足。");
                a.id = id;
                a.level = cap;
            }
            else if (a.quality is 1 or 2 && a.id > 0)
                a.level = save.GetBaseAffixLevelCap();
        }
        save.RecalculateEquipAffixValuesByGrade();
    }

    // Table data stays constant for the running game. Reuse only ID arrays, never native objects.
    private static readonly Dictionary<(int Build, int Slot),int[]> RuneChoices = new();

    private static int[] SocketIds(Plan p, int index, int word)
    {
        if (word == 0)
        {
            if (!RuneChoices.TryGetValue((p.Build,index),out var ids))
                RuneChoices[(p.Build,index)] = ids = LooseRunes(p.Build,index);
            return ids;
        }
        return TRunewords.create()[word].runeArr.ToArray();
    }

    private static SaveItemData MakeGear(Plan plan, int index, int wordId)
    {
        int id = plan.Equipment[index-1];
        var template = TEquip.create()[id];
        Require(template.part == TEquipField.create()[index].part, $"装备 {id} 与部位不匹配。");
        var save = SaveItemData.CreateEquip(id,template.baseQuality,120,0,false);
        save.mainAttrGrade = 3;
        save.forgeLevel = 50;
        OptimizeAffixes(save, template, plan);
        var quality = TEquipLevel.create()[save.level + save.forgeLevel].inlayRuneQuality;
        var ids = SocketIds(plan,index,wordId);
        Require(quality == 5 && ids.Length == 3, "当前版本的符文品质或孔数不匹配。");
        Require((wordId != 0) == (template.baseQuality == 1), "符文之语需要普通底材。");
        var table = TRune.create();
        save.slotRuneList = new RuneSlots();
        var runes = new RuneItems();
        foreach (var runeId in ids)
        {
            var type = (ERuneSlotType)table[runeId].type;
            save.slotRuneList.Add(SaveSlotRuneData.Create(runes.Count,type,quality));
            runes.Add(ItemData.Create(SaveItemData.CreateRune(runeId,quality,1),EItemPosType.bag,0));
        }
        save.slotCount = ids.Length;
        var item = ItemData.Create(save,EItemPosType.equipField,0);
        item.itemEquipData.InlayRune(runes,wordId == 0 ? null : RunewordsData.Create(wordId,quality));
        Require(save.isInlay && (wordId == 0 ? save.quality == template.baseQuality :
            save.runewordsAffixData?.runewordsId == wordId), $"{template.name} 镶嵌后品质或符文之语异常。");
        foreach (var slot in save.slotRuneList)
        {
            OptimizeRune(slot,plan.Build,index);
            Require(slot.runeId == ids[slot.slotIndex] && slot.quality == 5 && slot.affixList.Count > 0,
                $"{template.name} 符文属性未生效。");
        }
        return save;
    }
}
