using System;
using System.Collections.Generic;
using System.Linq;
using Il2Cpp;

namespace PathOfIdleMac;
public sealed partial class GameEditor
{
    // The replacement is prepared off the roster. Keep the original identity, appearance,
    // arena progress and mental state. Do not recycle the old equipment or its sockets.
    private static void PreserveIdentity(SaveHeroData from, SaveHeroData to)
    {
        Require(from.jobId==to.jobId,"强化职业不匹配。");
        Require(from.level<=to.level && from.blessLevel<=to.blessLevel,"原等级或赐福高于方案，已取消强化。");
        to.uniqueId=from.uniqueId;
        to.id=from.id;
        to.raceId=from.raceId;
        to.hairId=from.hairId;
        to.faceId=from.faceId;
        to.nameId=from.nameId;
        to.isRecruit=from.isRecruit;
        to.recruitLevel=from.recruitLevel;
        to.advIndex=from.advIndex;
        to.fieldIndex=from.fieldIndex;
        to.transmogScheme=from.transmogScheme;
        to.transmogPresetIndex=from.transmogPresetIndex;
        to.arenaSpiritId=from.arenaSpiritId;
        to.arenaSpiritLevelDic=from.arenaSpiritLevelDic;
        to.sanityPoint=from.sanityPoint;
        to.maxSanityPoint=from.maxSanityPoint;
        to.minSanityPoint=from.minSanityPoint;
        to.isDoomFear=from.isDoomFear;
        to.tortureCount=from.tortureCount;
        to.torturePriceUpCount=from.torturePriceUpCount;
        to.changeSanityCount=from.changeSanityCount;
        to.costBlood=from.costBlood;
        if(from.level==to.level)to.exp=from.exp;
    }

    private static string ApplyFormation(Request request,SeasonData season)
    {
        Require(IsPlaying(season),"请进入城镇后编队。");
        var proposal=Proposals(season).FirstOrDefault(p=>p.Row.Id==request.Row)
            ?? throw new InvalidOperationException("名册或出战状态已经变化，请刷新。");
        Require(proposal.Row.Actions.Any(a=>a.Id==request.Action),"当前无法执行，请核对队伍状态与空位。");
        bool rank=request.Action is "perfect.upgrade" or "perfect.train", recruit=request.Action=="perfect.recruit";
        var seats=proposal.Seats;
        var lord=Lord(season);
        var teams=season.advData.advFieldList;
        int count=lord.GetHeroCount();
        var free=EmptyGearSlots(lord);
        var staged=new List<(Seat seat,HeroData hero,bool fresh,bool upgrade)>();
        foreach(var s in seats){
            var fresh=recruit||s.Match==null;
            var upgrade=!fresh && rank && (!s.Match!.Complete || s.Match.Build!=s.Plan.Build);
            var hero=fresh||upgrade?MakeHero(s.Plan,s.Name):s.Match!.Hero;
            if(upgrade)PreserveIdentity(s.Match!.Hero.saveHeroData,hero.saveHeroData);
            staged.Add((s,hero,fresh,upgrade));
        }
        var undo=new Stack<Action>();
        var moved=new List<(AdvFieldData team,int slot,HeroData? old)>();
        int added=0,upgraded=0,reserve=0,stored=0;
        try{
            foreach(var entry in staged){
                var s=entry.seat;
                if(!s.Deploy){reserve++;continue;}
                if(!entry.fresh && !entry.upgrade && !s.Move)continue;
                var team=teams[s.Team];
                var target=team.heroFieldList[s.Slot];
                Require(team.saveAdvFieldData.advFieldState==EAdvFieldState.prepare &&
                    team.GetVisibleHeroFieldCount()>s.Slot&&!target.isLocked,"可用位置已变化，请刷新。");
                moved.Add((team,s.Slot,target.heroData));
                if(target.heroData!=null)Place(team,s.Slot,null);
            }
            foreach(var (seat,hero,fresh,upgrade) in staged){
                if(fresh){
                    lord.AddHero(hero);
                    undo.Push(()=>lord.RemoveHero(hero));
                    FinishHero(hero,seat.Plan);
                    added++;
                }else if(upgrade){
                    var old=seat.Match!.Hero;
                    var field=old.heroFieldData;
                    Require(field!=null && field.heroData?.Pointer==old.Pointer,"名册位置已变动。");
                    var source=old.saveHeroData;
                    foreach(var prev in source.fieldList){
                        if(prev.saveItemData==null)continue;
                        Require(stored<free.Count,"装备背包空间不足。");
                        var dst=free[stored++];
                        var item=ItemData.Create(prev.saveItemData,EItemPosType.bag,dst.saveItemFieldData.index);
                        dst.addItem(item);
                        undo.Push(()=>dst.removeItem());
                        Require(dst.saveItemFieldData.saveItemData?.Pointer==prev.saveItemData.Pointer,"原装备未能存入背包。");
                    }
                    var save=hero.saveHeroData;
                    // CancelHero above clears the old adventure association.
                    PreserveIdentity(source,save);
                    bool selected=lord.nowHeroData?.Pointer==old.Pointer;
                    undo.Push(()=>{
                        field!.heroData=old;
                        field.saveHeroFieldData.saveHeroData=source;
                        if(selected)lord.nowHeroData=old;
                    });
                    hero.heroFieldData=field;
                    field!.heroData=hero;
                    field.saveHeroFieldData.saveHeroData=save;
                    if(selected)lord.nowHeroData=hero;
                    // Replacing an existing member skips LordData.AddHero. Apply job
                    // bonuses before computing talent caps, including mastery bonuses.
                    hero.AddJobAttr();
                    hero.heroTalentData.RefreshJobTalentBonuses();
                    FinishHero(hero,seat.Plan);
                    upgraded++;
                }else if(hero.saveHeroData.name!=seat.Name){
                    string previous=hero.saveHeroData.name;
                    undo.Push(()=>hero.SetName(previous));
                    hero.SetName(seat.Name);
                }
            }
            foreach(var (s,h,fresh,upgrade) in staged)
                if(s.Deploy && (fresh||upgrade||s.Move))Place(teams[s.Team],s.Slot,h);
            if(moved.Count!=0)season.advData.SyncHeronField();
            Require(lord.GetHeroCount()==count+added,"名册人数异常。");
            var unique=new HashSet<int>();
            foreach(var field in lord.heroFieldList){
                var h=field.heroData;
                if(h==null)continue;
                Require(unique.Add(h.saveHeroData.uniqueId) && field.saveHeroFieldData.saveHeroData?.Pointer==h.saveHeroData.Pointer,
                    "佣兵编号或名册存档不一致。");
            }
            foreach(var (s,h,_,_) in staged){
                Require(h.saveHeroData.name==s.Name&&unique.Contains(h.saveHeroData.uniqueId),"名册核对失败。");
                if(s.Deploy)Require(teams[s.Team].heroFieldList[s.Slot].heroData?.saveHeroData.uniqueId==h.saveHeroData.uniqueId,
                    "出战位置核对失败。");
            }
            NativeSeasonData.isSave=true;
            Require(season.nativeSeasonData.TrySaveData(true),"保存未能确认，请刷新检查。");
            return (request.Action=="perfect.train"?$"已强化 {seats[0].Name}，姓名和所在位置已保留。":
                $"已安排 {seats.Length} 人，新增 {added} 人，强化 {upgraded} 人。{seats.Length-reserve} 人出战，{reserve} 人待命。")+
                (stored==0?"":$"原装备 {stored} 件已放入装备背包。");
        }
        catch{
            // Remove all new occupants first so swaps can be undone in either order.
            foreach(var m in moved)Place(m.team,m.slot,null);
            while(undo.Count>0)undo.Pop()();
            foreach(var m in moved)if(m.old!=null)Place(m.team,m.slot,m.old);
            if(moved.Count!=0)season.advData.SyncHeronField();
            throw;
        }
    }
}
