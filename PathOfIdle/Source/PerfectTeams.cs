using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Il2Cpp;
namespace PathOfIdleMac;

public sealed record FormationSeat(int Build, string Name, string Current, string Match, bool Complete,
    bool Deploy, bool Move, string CurrentBuild);
public sealed record FormationView(int Team, int Size, int Visible, string State, string Guide,
    FormationSeat[] Seats, string? Block, int Returned, int BagFree);

public sealed partial class GameEditor
{
    // Each prefix is a valid party. Names are labels, never the identity used for a write.
    private sealed record Strategy(string Title, int[] Ids, string[] Names, string[] Tips);
    private static readonly Strategy[] Strategies={
        new("破晓 · 物理穿透",new[]{105,202,602,403,506},
            new[]{"不烬","逐星","风歌","曙光","破军"},
            new[]{"血誓战士扛伤，穿透猎人打直线，祭司以风怒图腾加速战技。",
                  "补圣光神官，治疗与光环让前排撑过首轮爆发。",
                  "补火力佣兵，陷阱减速接必暴火力，集中处理高血量目标。"}),
        new("惊雷 · 闪电爆发",new[]{401,301,602,504,103},
            new[]{"圣裁","夜枢","星澜","掠影","鸣山"},
            new[]{"天罚神官开光环，雷法多目标攻击，旋涡图腾强化法术。",
                  "补迅雷佣兵，利用闪电光环强化连斩，兼顾单体收割。",
                  "补战吼战士，聚怪与震波控场，分担神官的近战压力。"}),
        new("长夜 · 召唤削弱",new[]{201,502,602,101,402},
            new[]{"朔月","崩岳","祖灵","鹰扬","长明"},
            new[]{"霜狼分担伤害，巨弩利用死亡标记增伤，祭司以图腾补盾。",
                  "补弓卫战士，召唤护卫、战吼增益，拉近远处目标。",
                  "补祝福神官，群体治疗维持前线，光环支援持久战。"})
    };
    private static string CallSign(int team,int slot) =>
        $"{"一二三"[team]}队{slot+1}·{Strategies[team].Names[slot]}";

    private static bool HasSkills(SaveHeroData s, Plan p)
    {
        int offset=s.jobId*100000+1000;
        if(s.jobId!=p.Build/100 || s.baseSkillId!=offset+p.Basic || s.talentDic==null)return false;
        for(int i=0;i<6;i++){
            int id=offset+p.Skills[i];
            if(!s.talentDic.ContainsKey(id) || s.talentDic[id].posId!=s.jobId*1000+101+i)return false;
        }
        return true;
    }

    private static bool IsComplete(HeroData hero,Plan p)
    {
        var s=hero.saveHeroData;
        if(!HasSkills(s,p)||s.level<100||s.blessLevel<50||s.quality!=5||s.fieldList.Count!=8||
           s.baseAttrDic[EAttrType.STR]<p.Strength||s.baseAttrDic[EAttrType.DEX]<p.Dexterity||
           s.baseAttrDic[EAttrType.INT]<p.Intelligence||!TalentSlotsFull(hero,Inspiration()))return false;
        int baseCount=0;
        foreach(var f in s.fieldList){
            var item=f.saveItemData;
            if(f.index<1||f.index>8||item==null||item.id!=p.Equipment[f.index-1]||
               item.level<120||item.forgeLevel<50||item.mainAttrGrade!=3||
               item.slotCount!=3||item.slotRuneList?.Count!=3)return false;
            foreach(var affix in item.affixList)
                if(affix.IsOperableRareAffix() && SeasonDiffSys.IsRareAffixExcludedByTaboo(affix.id))return false;
            var quality=TEquip.create()[item.id].baseQuality;
            var word=quality==1?(++baseCount==1?p.Word:p.SecondWord):0;
            if(word!=0 ? item.runewordsAffixData?.runewordsId!=word : item.quality!=quality)return false;
            var runes=SocketIds(p,f.index,word);
            foreach(var r in item.slotRuneList)
                if(r.slotIndex<0||r.slotIndex>=3||r.quality!=5||r.runeId!=runes[r.slotIndex]||
                   r.affixList==null||r.affixList.Count==0)return false;
        }
        return true;
    }

    private sealed record Candidate(HeroData Hero,int Build,bool Complete,int Gear);
    private sealed record Seat(int Team,int Slot,Plan Plan,Candidate? Current,Candidate? Match,bool Deploy,string? KeepName=null)
    {
        public string Name=>KeepName??CallSign(Team,Slot);
        public bool Move=>Deploy && (Match==null || Match!=Current);
    }
    private sealed record Proposal(Row Row,Seat[] Seats);
    private static List<ItemFieldData> EmptyGearSlots(LordData lord)
    {
        var free=new List<ItemFieldData>();
        var bag=BagFields(lord.lordBagData,EItemType.equip);
        if(bag!=null) foreach(var field in bag)
            if(field!=null && field.itemData==null && field.saveItemFieldData?.saveItemData==null)free.Add(field);
        return free;
    }

    private static IEnumerable<Proposal> Proposals(SeasonData season)
    {
        var lord=Lord(season);
        var teams=season.advData?.advFieldList;
        if(teams==null)yield break;
        var roster=new Dictionary<int,Candidate>();
        var plans=Plans.Select(Upgrade).ToDictionary(p=>p.Build);
        var stamp=new StringBuilder();
        var assigned=new HashSet<int>();
        int bagFree=EmptyGearSlots(lord).Count;
        int free=Vacancies(lord);
        stamp.Append($"v1/{free}/{bagFree}/");
        foreach(var field in lord.heroFieldList){
            var hero=field?.heroData;
            if(hero==null)continue;
            var s=hero.saveHeroData;
            var variant=plans.Values.FirstOrDefault(p=>HasSkills(s,p));
            bool perfect=variant!=null && IsComplete(hero,variant);
            int gear=0;
            stamp.Append(JsonSerializer.Serialize(new object[]{s.uniqueId,s.jobId,s.name,s.level,s.quality,s.blessLevel,
                s.baseAttrDic[EAttrType.STR],s.baseAttrDic[EAttrType.DEX],s.baseAttrDic[EAttrType.INT],
                s.baseSkillId,hero.IsAdventureBusy(),variant?.Build??0,perfect}));
            foreach(var f in s.fieldList){
                var item=f.saveItemData;
                if(item==null)continue;
                gear++;
                stamp.Append($"|{item.Pointer}/{item.id}/{item.forgeLevel}/{item.level}");
            }
            roster.Add(s.uniqueId,new Candidate(hero,variant?.Build??0,perfect,gear));
        }
        foreach(var t in teams){
            stamp.Append($"/{t.saveAdvFieldData.index}:{t.saveAdvFieldData.advFieldState}:{t.GetVisibleHeroFieldCount()}");
            foreach(var f in t.heroFieldList){
                var id=f.heroData?.saveHeroData?.uniqueId;
                stamp.Append($"|{id}:{f.isLocked}");
                if(id.HasValue)assigned.Add(id.Value);
            }
        }
        var hash=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(stamp.ToString()))).Substring(0,24);
        // Individual training is also available for non-template builds and reserves.
        foreach(var c in roster.Values){
            var h=c.Hero;
            var save=h.saveHeroData;
            bool deployed=assigned.Contains(save.uniqueId);
            bool locked=h.IsAdventureBusy() || (deployed && (save.advIndex<0 || save.advIndex>=teams.Count ||
                teams[save.advIndex].saveAdvFieldData.advFieldState!=EAdvFieldState.prepare ||
                save.fieldIndex<0 || save.fieldIndex>=teams[save.advIndex].GetVisibleHeroFieldCount() ||
                teams[save.advIndex].heroFieldList[save.fieldIndex].heroData?.Pointer!=h.Pointer));
            string issue=locked?"请先回到备战。":c.Gear>bagFree?$"装备背包还缺 {c.Gear-bagFree} 格。":"";
            foreach(var p in plans.Values.Where(p=>p.Build/100==save.jobId)){
                bool complete=c.Build==p.Build && c.Complete;
                var actions=complete||issue!=""?Array.Empty<RowAction>():new[]{Act("perfect.train","强化为此流派")};
                var r=new Row($"train/{save.uniqueId}/{p.Build}/{hash}",save.name,
                    complete?"已完美":issue,c.Gear.ToString(),actions);
                yield return new Proposal(r,new[]{new Seat(save.advIndex,save.fieldIndex,p,c,c,deployed,save.name)});
            }
        }
        int count=Math.Min(teams.Count,Strategies.Length);
        IEnumerable<Seat> SelectSeats(int target,int size)
        {
            var claimed=new HashSet<int>();
            for(int i=0;i<count;i++){
                if(target>=0 && i!=target)continue;
                var t=teams[i];
                var spec=Strategies[i];
                for(int j=0;j<size;j++){
                    var f=j<t.heroFieldList.Count?t.heroFieldList[j]:null;
                    var p=plans[spec.Ids[j]];
                    var here=f?.heroData==null?null:roster.GetValueOrDefault(f.heroData.saveHeroData.uniqueId);
                    // Keep matching builds in the same team even if the player changed their order.
                    var match=roster.Values.Where(c=>c.Build==p.Build&&!claimed.Contains(c.Hero.saveHeroData.uniqueId))
                        .Where(c=>!assigned.Contains(c.Hero.saveHeroData.uniqueId)
                            ? !c.Hero.IsAdventureBusy() && !c.Hero.IsAdventure() &&
                              !Enumerable.Range(0,3).Any(other=>other!=i&&c.Hero.saveHeroData.name.StartsWith("一二三"[other]+"队"))
                            : c.Hero.saveHeroData.advIndex==t.saveAdvFieldData.index)
                        .OrderByDescending(c=>c==here).ThenByDescending(c=>c.Hero.IsAdventure())
                        .ThenByDescending(c=>c.Hero.saveHeroData.name==CallSign(i,j))
                        .ThenByDescending(c=>c.Complete).ThenBy(c=>c.Hero.saveHeroData.uniqueId).FirstOrDefault();
                    if(match!=null)claimed.Add(match.Hero.saveHeroData.uniqueId);
                    bool open=f!=null && j<t.GetVisibleHeroFieldCount() && !f.isLocked;
                    bool prepared=t.saveAdvFieldData.advFieldState==EAdvFieldState.prepare;
                    yield return new Seat(i,j,p,here,match,open && (prepared || (here!=null && match==here)));
                }
            }
        }
        string Name(Candidate? c)=>c?.Hero.saveHeroData.name??"";
        var table=TBuilds.create();
        for(int size=3;size<=5;size++)
        for(int i=0;i<=count;i++){
            bool every=i==count;
            if(every && count<3)continue;
            var selected=SelectSeats(every?-1:i,size).ToArray();
            int missing=selected.Count(s=>s.Match==null);
            int returned=selected.Sum(s=>s.Match is { Complete:false } c?c.Gear:0);
            int improve=selected.Count(s=>s.Match is { Complete:false });
            var changes=selected.Any(s=>s.Move||s.Match==null||Name(s.Match)!=s.Name);
            string? block=null;
            foreach(var a in selected){
                var t=teams[a.Team];
                if(t.saveAdvFieldData.advFieldState!=EAdvFieldState.prepare || a.Current?.Hero.IsAdventureBusy()==true||
                    a.Match?.Hero.IsAdventureBusy()==true){
                    block=$"请先让{"一二三"[a.Team]}队完成结算并回到备战。";break;
                }
                if(a.Match!=null && a.Match.Hero.IsAdventure() && a.Match!=a.Current &&
                    (!a.Deploy||!selected.Any(v=>v.Current==a.Match&&v.Deploy))){
                    block="队员顺序与选择的人数冲突，请按当前人数编队或先手动下阵。";break;
                }
            }
            if(block==null && missing>free)block=$"名册还缺 {missing-free} 个空位。";
            var actions=new List<RowAction>();
            if(block==null && changes)actions.Add(Act("perfect.fill","按方案补齐"));
            if(block==null && improve>0 && returned<=bagFree)actions.Add(Act("perfect.upgrade","重配流派"));
            if(block==null && size*(every?3:1)<=free)actions.Add(Act("perfect.recruit","全员新招"));
            var state=every?"":teams[i].saveAdvFieldData.advFieldState switch{
                EAdvFieldState.prepare=>"备战",EAdvFieldState.end=>"待结算",_=>"冒险中"};
            string title=every?"三支队伍":Strategies[i].Title;
            var view=new FormationView(every?-1:i,size,every?0:teams[i].GetVisibleHeroFieldCount(),state,
                every?"":Strategies[i].Tips[size-3],selected.Select(s=>new FormationSeat(s.Plan.Build,
                    s.Name,Name(s.Current),Name(s.Match),s.Match?.Complete==true,s.Deploy,s.Move,
                    s.Current==null?"":s.Current.Build==0?THeroJob.create()[s.Current.Hero.saveHeroData.jobId].name+" · 自定义":table[s.Current.Build].name)).ToArray(),
                block,returned,bagFree);
            var row=new Row($"squad/{view.Team}/{size}/{hash}",title,$"缺 {missing} 人 · 可强化 {improve} 人","",actions.ToArray()){Formation=view};
            yield return new Proposal(row,selected);
        }
    }
    private static IEnumerable<Row> FormationRows(SeasonData season)=>Proposals(season).Select(p=>p.Row);
}
