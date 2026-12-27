using System;
using System.Collections.Generic;
using System.Linq;
using Il2Cpp;

namespace PathOfIdleMac;

public record OutlandSlot(int Index, string Quality, string Type, bool Locked, bool Filled, int Choices,
    int Grade, int[] Candidates);

public sealed partial class GameEditor
{
    // The game's picker requires an exact (type, quality) pair. Do not select a
    // slot to query it: this would change the open map's selection on refresh.
    private static OutlandSlot[] OutlandSlots(SeasonData s)
    {
        var slots=s.advData.mapData.mapOutlandsData.astrolSlotList;
        var bag=Lord(s).lordBagData?.runeAllFieldList;
        if(slots==null || bag==null)return Array.Empty<OutlandSlot>();
        var owned=new HashSet<(int,int)>();
        foreach(var field in bag){
            var item=field?.itemData?.saveItemData;
            if(item?.type==EItemType.rune && item.count>0)owned.Add((item.id,item.quality));
        }
        var runes=new List<TRune>();
        foreach(var pair in TableData.TRuneDict)runes.Add(pair.Value);
        var result=new List<OutlandSlot>();
        foreach(var slot in slots){
            var rule=slot?.tOutlandAstrolData;
            var save=slot?.saveAstrolData;
            if(rule==null || save==null || slot!.tRuneQualityData==null)return Array.Empty<OutlandSlot>();
            var grade=rule.runeQuality;
            var pool=runes.Where(r=>r.type==rule.runeType && r.baseQuality<=grade)
                .Select(r=>r.id).OrderBy(id=>id).ToArray();
            var missing=pool.Where(id=>!owned.Contains((id,grade))).ToArray();
            result.Add(new(save.index,slot.tRuneQualityData.name,
                rule.runeType==(int)ERuneType.atk?"攻击":"防御",slot.isLock,save.runeId>0,
                pool.Length-missing.Length,grade,missing.Take(3).ToArray()));
        }
        return result.OrderBy(x=>x.Index).ToArray();
    }

    private static void SupplyOutlandRunes(SeasonData s, OutlandSlot[] preview, int target, bool clear)
    {
        var bag=Lord(s).lordBagData;
        var pending=new List<ItemData>();
        var actual=OutlandSlots(s);
        foreach(var slot in preview.Where(x=>!x.Filled && (clear || !x.Locked) && x.Choices<target)){
            var current=actual.SingleOrDefault(x=>x.Index==slot.Index);
            int need=target-slot.Choices;
            Require(current!=null && !current.Locked && !current.Filled && current.Grade==slot.Grade &&
                current.Choices==slot.Choices && slot.Candidates.Length>=need &&
                current.Candidates.SequenceEqual(slot.Candidates),"符石槽或背包已变化，请刷新。");
            foreach(var id in slot.Candidates.Take(need)){
                var item=ItemData.Create(SaveItemData.CreateRune(id,slot.Grade,1),EItemPosType.bag,0);
                Require(item!=null && bag.CanAddItemToBagOrWallet(item),"无法加入符文，请检查背包空间。");
                pending.Add(item!);
            }
        }
        Require(pending.Count>0,"没有需要补齐的异界符文。");
        foreach(var item in pending)Require(bag.addItemToBag(item),"游戏拒绝加入符文，请检查背包空间。");
        var after=OutlandSlots(s);
        Require(after.Length==preview.Length && after.All(x=>x.Filled || x.Locked || x.Choices>=target),
            "异界符文回读未达到目标。");
    }
}
