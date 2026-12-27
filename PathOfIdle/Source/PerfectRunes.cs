using System;
using System.Collections.Generic;
using System.Linq;
using Il2Cpp;

namespace PathOfIdleMac;

public sealed partial class GameEditor
{
    private enum RuneDamage { Impact = 20511, Slash = 20521, Pierce = 20531, Fire = 20541, Frost = 20551,
        Lightning = 20561, Physical = 20571, Elemental = 20581 }

    private enum RuneRole { Damage, Guard, Dodge, Sustain, Support, Summon }

    private readonly record struct RuneProfile(int Attribute, RuneDamage Damage, RuneRole Role);

    private static RuneProfile RuneBuild(int build) => build switch
    {
        101 => new(20341, RuneDamage.Pierce, RuneRole.Summon),
        102 => new(20341, RuneDamage.Fire, RuneRole.Damage),
        103 => new(20341, RuneDamage.Impact, RuneRole.Guard),
        104 => new(20341, RuneDamage.Slash, RuneRole.Damage),
        105 => new(20341, RuneDamage.Physical, RuneRole.Guard),
        106 => new(20341, RuneDamage.Impact, RuneRole.Damage),
        201 => new(20351, RuneDamage.Physical, RuneRole.Summon),
        202 => new(20351, RuneDamage.Pierce, RuneRole.Damage),
        203 => new(20351, RuneDamage.Slash, RuneRole.Damage),
        204 => new(20351, RuneDamage.Physical, RuneRole.Dodge),
        207 => new(20351, RuneDamage.Pierce, RuneRole.Dodge),
        301 => new(20361, RuneDamage.Lightning, RuneRole.Damage),
        302 => new(20361, RuneDamage.Fire, RuneRole.Summon),
        303 => new(20361, RuneDamage.Frost, RuneRole.Damage),
        304 => new(20361, RuneDamage.Lightning, RuneRole.Damage),
        306 => new(20361, RuneDamage.Elemental, RuneRole.Sustain),
        307 => new(20361, RuneDamage.Fire, RuneRole.Damage),
        401 => new(20361, RuneDamage.Lightning, RuneRole.Damage),
        402 => new(20341, RuneDamage.Impact, RuneRole.Sustain),
        403 => new(20361, RuneDamage.Elemental, RuneRole.Support),
        405 => new(20361, RuneDamage.Lightning, RuneRole.Support),
        407 => new(20361, RuneDamage.Fire, RuneRole.Damage),
        501 => new(20351, RuneDamage.Slash, RuneRole.Damage),
        502 => new(20351, RuneDamage.Pierce, RuneRole.Summon),
        503 => new(20351, RuneDamage.Pierce, RuneRole.Sustain),
        504 => new(20351, RuneDamage.Slash, RuneRole.Damage),
        506 => new(20351, RuneDamage.Pierce, RuneRole.Damage),
        601 => new(20361, RuneDamage.Frost, RuneRole.Damage),
        602 => new(20361, RuneDamage.Elemental, RuneRole.Support),
        603 => new(20361, RuneDamage.Elemental, RuneRole.Support),
        605 => new(20361, RuneDamage.Fire, RuneRole.Damage),
        607 => new(20361, RuneDamage.Elemental, RuneRole.Damage),
        _ => throw new InvalidOperationException($"流派 {build} 缺少符文配置。")
    };

    private static int OffensiveRuneCount(RuneProfile profile, int index)
    {
        var protective = profile.Role is RuneRole.Guard or RuneRole.Support or RuneRole.Dodge;
        return index switch
        {
            1 => 3,
            2 => protective ? 1 : 3,
            3 or 4 => protective ? 1 : 2,
            5 or 6 or 8 => 0,
            7 => protective ? 1 : 2,
            _ => throw new ArgumentOutOfRangeException(nameof(index))
        };
    }

    private static int RuneAffixScore(RuneProfile profile, int index, int id)
    {
        var physical = profile.Damage <= RuneDamage.Pierce || profile.Damage == RuneDamage.Physical;
        var guarding = profile.Role is RuneRole.Guard or RuneRole.Sustain;
        var support = profile.Role is RuneRole.Support or RuneRole.Summon;
        return id switch
        {
            var value when value == (int)profile.Damage => 15,
            var value when value == profile.Attribute => 11,
            var value when value == profile.Attribute - 30 => 5,
            20571 when physical => 12,
            20581 when !physical => 12,
            20591 => 13,
            20051 when physical => 9,
            20061 when !physical => 9,
            20011 when physical => 4,
            20021 when !physical => 4,
            20091 => 5,
            20111 => 11,
            20371 => 7,
            20381 => 12,
            20411 or 20431 => profile.Role == RuneRole.Damage ? 8 : 3,
            20421 or 20441 => profile.Role == RuneRole.Dodge ? 15 : index == 8 ? 9 : 5,
            20691 => index is 5 or 6 ? 21 : 15,
            20671 or 20681 => index is 5 or 6 ? 13 : 9,
            20611 or 20621 or 20631 or 20641 or 20651 or 20661 => 4,
            20071 or 20081 or 20121 => index is 5 or 6 ? 12 : 7,
            20031 or 20041 or 20101 => index is 5 or 6 ? 6 : 4,
            20221 => guarding ? 16 : 10,
            20211 => guarding ? 8 : 5,
            20251 or 20261 => guarding ? 12 : 5,
            20241 or 20281 => support ? 13 : physical ? 4 : 8,
            20231 or 20271 => support ? 8 : physical ? 3 : 5,
            _ => 0
        };
    }

    private static int[] LooseRunes(int build, int index)
    {
        var profile = RuneBuild(build);
        var attackCount = OffensiveRuneCount(profile, index);
        var candidates = new List<(int Id, bool Offensive, int Score)>();
        foreach (var pair in TableData.TRuneDict)
        {
            var rune = pair.Value;
            if (rune.type is (int)ERuneType.atk or (int)ERuneType.def)
                candidates.Add((pair.Key, rune.type == (int)ERuneType.atk,
                    rune.affixArr.Sum(id => RuneAffixScore(profile, index, id))));
        }

        var words = new HashSet<(int, int, int)>();
        foreach (var pair in TableData.TRunewordsDict)
        {
            var recipe = pair.Value.runeArr;
            if (recipe == null || recipe.Length != 3) continue;
            var sorted = recipe.OrderBy(id => id).ToArray();
            words.Add((sorted[0], sorted[1], sorted[2]));
        }

        var ranked = candidates.OrderBy(rune => rune.Id).ToArray();
        var best = Array.Empty<int>();
        var bestScore = int.MinValue;
        for (var a = 0; a < ranked.Length - 2; a++)
        for (var b = a + 1; b < ranked.Length - 1; b++)
        for (var c = b + 1; c < ranked.Length; c++)
        {
            var first = ranked[a];
            var second = ranked[b];
            var third = ranked[c];
            var offense = (first.Offensive ? 1 : 0) + (second.Offensive ? 1 : 0) + (third.Offensive ? 1 : 0);
            var score = first.Score + second.Score + third.Score;
            if (offense != attackCount || score <= bestScore || words.Contains((first.Id, second.Id, third.Id)))
                continue;
            best = new[] { first.Id, second.Id, third.Id };
            bestScore = score;
        }

        if (best.Length == 0) throw new InvalidOperationException("无法为该部位找到可用的散装符文组合。");
        return best;
    }

    private static void OptimizeRune(SaveSlotRuneData rune, int build, int index)
    {
        var affixes = rune.affixList;
        if (rune.quality != 5 || affixes == null || affixes.Count == 0) return;
        var template = TableData.getTRuneData(rune.runeId);
        if (template?.affixArr == null || affixes.Count >= template.affixArr.Length) return;

        var profile = RuneBuild(build);
        var pool = template.affixArr.ToArray();
        var strongest = pool.OrderByDescending(id => RuneAffixScore(profile, index, id))
            .ThenBy(id => id).Take(affixes.Count).ToHashSet();
        var existing = new HashSet<int>();
        foreach (var affix in affixes)
        {
            if (affix == null || affix.quality != rune.quality || affix.level != rune.quality ||
                !pool.Contains(affix.id) || !existing.Add(affix.id))
                return;
        }

        // The native slot refresh derives attribute values from item grade. Keep the native scaling.
        var replacements = strongest.Except(existing).OrderBy(id => id).Select(id =>
            SaveAffixData.CreateEquipmentAffix(id, rune.quality, rune.quality, 1f, 3, false, false)).ToArray();
        if (replacements.Length == 0 || replacements.Any(affix => affix == null)) return;

        var next = 0;
        for (var i = 0; i < affixes.Count; i++)
            if (!strongest.Contains(affixes[i].id)) affixes[i] = replacements[next++];
    }
}
