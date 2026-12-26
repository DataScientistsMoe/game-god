using System;
using System.Collections.Generic;
using Il2Cpp;

namespace PathOfIdleMac;

internal sealed class BattleMultipliers
{
    private const EAttrType DamageAttribute = EAttrType.extraDmgUp;
    private const float PercentagePoints = 100;
    private readonly Dictionary<int, (TDrop Rule, int Minimum, int Maximum)> dropDefaults = new();
    private readonly Dictionary<int, (TEnemyLevel Level, float Rate)> experienceDefaults = new();
    private readonly Dictionary<int, (AttrData Attributes, float Adjustment)> damageAdjustments = new();
    private readonly HashSet<int> activeDamageAttributes = new();
    private float drop = 1;
    private float damage = 1;
    private float xp = 1;

    internal float Get(string id) => id switch
    {
        "drop" => drop,
        "damage" => damage,
        "xp" => xp,
        _ => throw new InvalidOperationException("未知的玩法倍率。")
    };

    internal void Set(string id, float value, SeasonData? season)
    {
        switch (id)
        {
            case "drop":
                SetDrop(value);
                break;
            case "damage":
                damage = value;
                UpdateDamage(season);
                break;
            case "xp":
                SetExperience(value);
                break;
            default:
                throw new InvalidOperationException("未知的玩法倍率。");
        }
    }

    private void SetDrop(float multiplier)
    {
        if (dropDefaults.Count == 0 && multiplier != 1)
        {
            var rules = TableData.TDropDict;
            foreach (var pair in TableData.TEnemyDict)
            {
                var dropIds = pair.Value?.dropArr;
                if (dropIds == null) continue;
                foreach (var id in dropIds)
                {
                    if (!dropDefaults.ContainsKey(id) && rules.ContainsKey(id))
                    {
                        var rule = rules[id];
                        if (rule != null) dropDefaults.Add(id, (rule, rule.minRate, rule.maxRate));
                    }
                }
            }
            if (dropDefaults.Count == 0)
                throw new InvalidOperationException("未找到敌人掉落规则，请进入存档后重试。");
        }
        foreach (var (rule, minimum, maximum) in dropDefaults.Values)
        {
            rule.minRate = ScaleRate(minimum, multiplier);
            rule.maxRate = ScaleRate(maximum, multiplier);
        }
        drop = multiplier;
    }

    private static int ScaleRate(int rate, float multiplier) => rate <= 0 || multiplier == 1
        ? rate
        : (int)Math.Min(int.MaxValue, Math.Round(rate * (double)multiplier, MidpointRounding.AwayFromZero));

    private void SetExperience(float multiplier)
    {
        if (experienceDefaults.Count == 0 && multiplier != 1)
        {
            foreach (var pair in TableData.TEnemyLevelDict)
            {
                var level = pair.Value;
                if (level != null) experienceDefaults.Add(pair.Key, (level, level.expRate));
            }
            if (experienceDefaults.Count == 0)
                throw new InvalidOperationException("未找到敌人经验表，请进入存档后重试。");
        }
        foreach (var (level, rate) in experienceDefaults.Values)
            level.expRate = rate * multiplier;
        xp = multiplier;
    }

    internal bool HasDamageChanges => damage != 1 || damageAdjustments.Count != 0;

    internal void UpdateDamage(SeasonData? season)
    {
        if (!HasDamageChanges) return;

        activeDamageAttributes.Clear();
        var fields = season?.advData?.advFieldList;
        if (damage != 1 && fields != null)
        {
            foreach (var field in fields)
            {
                var battle = field?.advBattleData;
                var party = battle?.comPlayerList;
                if (party == null || battle!.advType == EAdvType.arena) continue;
                foreach (var actor in party)
                {
                    var attrs = actor?.attrData;
                    if (actor?.campType != ECampType.player || attrs?.attrDic == null
                        || !activeDamageAttributes.Add(attrs.index)) continue;
                    ApplyDamageMultiplier(attrs);
                }
            }
        }

        foreach (var key in new List<int>(damageAdjustments.Keys))
        {
            if (activeDamageAttributes.Contains(key)) continue;
            var (attributes, adjustment) = damageAdjustments[key];
            attributes.ChangeAttr(DamageAttribute, -adjustment);
            damageAdjustments.Remove(key);
        }
    }

    private void ApplyDamageMultiplier(AttrData attrs)
    {
        var previous = damageAdjustments.TryGetValue(attrs.index, out var applied) ? applied.Adjustment : 0;
        var basePoints = attrs.GetUncappedAttrValue(DamageAttribute) - previous;
        // The game converts a negative bonus to the reciprocal of a positive one.
        var baseRate = basePoints >= 0 ? 1 + basePoints / PercentagePoints : 1 / (1 - basePoints / PercentagePoints);
        var targetRate = baseRate * damage;
        var targetPoints = targetRate >= 1 ? PercentagePoints * (targetRate - 1) : PercentagePoints * (1 - 1 / targetRate);
        var adjustment = targetPoints - basePoints;
        if (Math.Abs(adjustment - previous) < 0.0001f) return;
        attrs.ChangeAttr(DamageAttribute, adjustment - previous);
        damageAdjustments[attrs.index] = (attrs, adjustment);
    }
}
