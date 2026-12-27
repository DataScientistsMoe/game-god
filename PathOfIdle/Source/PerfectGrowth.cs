using System;
using System.Linq;
using System.Collections.Generic;
using System.Text;
using System.Security.Cryptography;
using Il2Cpp;

namespace PathOfIdleMac;

public sealed partial class GameEditor
{
    private sealed record Limits(int Masteries, int Base, int Cap, int Level);
    private static Limits Inspiration()
    {
        var shrine=Town(Game.dataMgr.nowSeasonData).GetHouse(EHouseType.Shrine)?.houseAttrData;
        int Read(EHouseAttrType type)=>(int)(shrine?.GetAttrValue(type,null)??0);
        int level=Lord(Game.dataMgr.nowSeasonData).GetMaxHeroLevel();
        return Read(EHouseAttrType.inspireUnlock)==0 ? new(0,0,0,level) :
            new(Read(EHouseAttrType.inspireMeasteryCount),Read(EHouseAttrType.inspireMeasteryBaseLevel),
                Read(EHouseAttrType.inspireMeasteryMaxLevel),level);
    }

    // In priority order. Pool checks exclude the native job, existing choices and runeword skills.
    private static (int[] Skills,int[] Masteries) Priorities(Plan plan)
    {
        var profile=RuneBuild(plan.Build);
        return profile.Role switch {
            RuneRole.Guard => (new[]{401203,601212,501203,301205},new[]{402012,402006,502002,302012,202012,102003}),
            RuneRole.Dodge => (new[]{101212,401203,301205},new[]{502011,402012,102008,302012,502007,102003}),
            RuneRole.Summon when plan.Build==302 => (new[]{401207,601207,401209},new[]{402002,102012,202011,602006,402004,502006}),
            RuneRole.Summon => (new[]{101202,201212,601208,501208},new[]{102012,202006,402008,202004,102011,202007,602006,502009,102001}),
            RuneRole.Support or RuneRole.Sustain => (new[]{301210,401209,601212,401203,101202},new[]{102005,602009,502003,402005,602010,302002,502008,402007,302008}),
            _ => profile.Damage switch {
                RuneDamage.Lightning => (new[]{401208,301211,601207,301210},new[]{402003,302005,502011,302003,402004,202011,602006,302008,502006}),
                RuneDamage.Frost => (new[]{601201,301207,601207,301205},new[]{302010,202002,602005,302003,402004,202011,602001,602006}),
                RuneDamage.Fire => (new[]{401207,301206,601207,301210},new[]{302004,402002,302003,202011,402004,602006,502006}),
                RuneDamage.Elemental => (new[]{301210,401209,601207},new[]{302009,402007,302003,202011,502006,402004,602006}),
                RuneDamage.Pierce => (new[]{201212,501208,601208,101202},new[]{202008,602004,502005,202004,402008,102011,602012,102007}),
                RuneDamage.Slash => (new[]{501208,601208,201212,101202},new[]{102002,502004,202009,102011,202004,402008,602012,202001}),
                _ => (new[]{601208,101202,501208,201212},new[]{102004,502005,402008,102011,602012,202004,502001,602006,202001})
            }
        };
    }

    private sealed record Growth(HeroData Hero, Plan Plan, Limits Limits, int[] Rows, int[] Skills,
        int[] Masteries, int Levels, string Block, string Stamp)
    {
        public bool Needed => Rows.Length+Masteries.Length+Levels>0 || Hero.saveHeroData.level<Limits.Level;
        public int Team => Hero.IsAdventure()?Hero.saveHeroData.advIndex:-1;
    }

    private static Growth Inspect(HeroData h, Plan plan, Limits limits, bool fresh=false)
    {
        var s=h.saveHeroData;
        var ht=h.heroTalentData;
        var rows=s.GetAlienSkillRows().ToArray().Where(r=>s.GetAlienSkillOnRow(r)==null).ToArray();
        var count=Math.Max(0,limits.Masteries-ht.GetInspiredMasteryCount());
        var excluded=new HashSet<int>();
        foreach(var slot in s.fieldList){
            var word=slot.saveItemData?.runewordsAffixData?.runewordsId??0;
            if(word>0)excluded.Add(TRunewords.create()[word].talentId);
        }
        var stamp=new StringBuilder();
        stamp.Append(Loadout(h));
        stamp.Append($"{h.Pointer}/{s.uniqueId}/{s.name}/{s.advIndex}/{s.fieldIndex}/{s.quality}/{s.level}/{plan.Build}/{limits}/");
        int levels=0;
        foreach(var pair in ht.talentDic){
            var t=pair.Value;
            var v=t.saveTalentData;
            excluded.Add(pair.Key);
            if(Disabled(t.tTalentData))continue;
            if(t.GetLevel()<t.GetTalentLevelCap() || v.isInspired && (v.inspireBaseLevel<limits.Base || v.inspireMaxLevel<limits.Cap)) levels++;
            stamp.Append($"{pair.Key},{v.level},{t.GetTalentLevelCap()},{v.isAlienLocked},{v.isInspiredLocked},{v.inspireRow},{v.inspireCol},{v.inspireBaseLevel},{v.inspireMaxLevel}|");
        }
        var priorities=Priorities(plan);
        int[] Pick(int[] preferred,Il2CppSystem.Collections.Generic.List<TTalent> pool,int needed)
        {
            var ids=pool.ToArray().Where(t=>t!=null && !Disabled(t)).Select(t=>t.id).Where(id=>!excluded.Contains(id)).ToHashSet();
            return preferred.Concat(new[]{602006,302001,402012,102003,202007,502001})
                .Concat(ids.OrderBy(id=>id)).Where(ids.Remove).Take(needed).ToArray();
        }
        var skills=rows.Length==0 ? Array.Empty<int>() : Pick(priorities.Skills,s.GetOtherJobSkillPool(),rows.Length);
        var masteries=count==0 ? Array.Empty<int>() : Pick(priorities.Masteries,ht.GetUnownedInspireMasteries(),count);
        var busy=!fresh && (h.IsAdventureBusy() || h.IsAdventure() && !InPreparation(h));
        string block=busy?"冒险中或待结算":skills.Length!=rows.Length || masteries.Length!=count ||
            rows.Length+ht.GetAlienSkillCount()<s.GetNeededAlienSkillCount() ||
            count>0 && (limits.Base<0 || limits.Cap<1 || !ht.CanAddInspiredMasteryCount(count)) ? "需核对天赋位置":"";
        stamp.Append($"{block}/{levels}/{string.Join(",",rows)}/{string.Join(",",skills)}/{string.Join(",",masteries)}");
        return new(h,plan,limits,rows,skills,masteries,levels,block,stamp.ToString());
    }

    private static bool InPreparation(HeroData h)
    {
        var teams=Game.dataMgr.nowSeasonData.advData?.advFieldList;
        var s=h.saveHeroData;
        if(teams==null || s.advIndex<0 || s.advIndex>=teams.Count)return false;
        var team=teams[s.advIndex];
        return team.saveAdvFieldData.advFieldState==EAdvFieldState.prepare && s.fieldIndex>=0 &&
            s.fieldIndex<team.GetVisibleHeroFieldCount() && team.heroFieldList[s.fieldIndex].heroData?.Pointer==h.Pointer;
    }

    private static string Loadout(HeroData h)
    {
        var s=h.saveHeroData;
        var state=new StringBuilder($"{s.uniqueId}/{s.name}/{s.jobId}/{s.baseSkillId}/{s.advIndex}/{s.fieldIndex}");
        foreach(var f in s.fieldList)state.Append($"|{f.index}:{f.saveItemData?.Pointer}");
        return state.ToString();
    }

    private static void Grow(Growth g)
    {
        Require(g.Block=="",g.Block);
        var h=g.Hero;
        var s=h.saveHeroData;
        var ht=h.heroTalentData;
        var beforeGear=Loadout(h);
        var existing=new List<(int Id,int Position,int Row,int Col,bool Locked)>();
        foreach(var pair in s.talentDic){
            var old=pair.Value;
            existing.Add((pair.Key,old.posId,old.inspireRow,old.inspireCol,old.isAlienLocked||old.isInspiredLocked));
        }
        while(s.level<g.Limits.Level){
            int before=s.level;
            h.AddExp(Math.Max(1,h.tHeroLevelData.exp-s.exp));
            Require(s.level>before,"佣兵等级未提升。");
        }
        for(int i=0;i<g.Rows.Length;i++){
            int row=g.Rows[i],col=0;
            Require(s.GetAlienSkillOnRow(row)==null && s.PickAlienSkillSlot(row,out col),"跨职业技能位置不可用。");
            var v=SaveTalentData.Create(g.Skills[i],0,0,false);
            v.isAlien=true;
            v.inspireRow=row;
            v.inspireCol=col;
            s.talentDic.Add(v.id,v);
            // ReCreateTalent rerolls the original six skills. Register only this new node.
            ht.talentDic.Add(v.id,TalentData.Create(v,h));
        }
        foreach(var pair in ht.talentDic){
            var t=pair.Value;
            var v=t.saveTalentData;
            if(!v.isInspired || Disabled(t.tTalentData))continue;
            v.inspireBaseLevel=Math.Max(v.inspireBaseLevel,g.Limits.Base);
            v.inspireMaxLevel=Math.Max(v.inspireMaxLevel,g.Limits.Cap);
            t.RefreshInspiredLevel();
        }
        foreach(int id in g.Masteries)
            Require(ht.AddInspiredMasteryById(id,g.Limits.Base,g.Limits.Cap)==id,"未能添加所选专精。");
        MaxTalents(h);
        Require(beforeGear==Loadout(h),"名册、站位或装备发生变化。");
        foreach(var t in existing){
            var v=s.talentDic[t.Id];
            Require(v.posId==t.Position && v.inspireRow==t.Row && v.inspireCol==t.Col &&
                (v.isAlienLocked||v.isInspiredLocked)==t.Locked,"原天赋位置或锁定状态变化。");
        }
        Require(HasSkills(s,g.Plan) && g.Skills.All(id=>ht.talentDic.ContainsKey(id) && ht.talentDic[id].saveTalentData.isAlien) &&
            g.Masteries.All(id=>ht.talentDic.ContainsKey(id) && ht.talentDic[id].saveTalentData.isInspired) &&
            TalentSlotsFull(h,g.Limits),"技能或专精未完整生效。");
    }

    private static bool TalentSlotsFull(HeroData h,Limits limits)
    {
        var ht=h.heroTalentData;
        var s=h.saveHeroData;
        int aliens=ht.GetAlienSkillCount(), inspired=ht.GetInspiredMasteryCount();
        if(s.level<limits.Level || aliens<s.GetNeededAlienSkillCount() || inspired<limits.Masteries ||
           ht.talentDic.Count!=s.talentDic.Count || ht.talentDic.Count-aliens-inspired!=
               s.GetSkillPosList().Count+s.GetMasteryPosList().Count+3)return false;
        foreach(var pair in ht.talentDic){
            var t=pair.Value;
            var v=t.saveTalentData;
            if(Disabled(t.tTalentData))continue;
            if(t.GetLevel()<t.GetTalentLevelCap() || v.isInspired &&
                (v.inspireBaseLevel<limits.Base || v.inspireMaxLevel<limits.Cap))return false;
        }
        return true;
    }

    private sealed record GrowthBatch(Row Row,Growth[] Changes);
    private static IEnumerable<GrowthBatch> GrowthBatches(SeasonData season)
    {
        var limits=Inspiration();
        var list=new List<Growth>();
        foreach(var f in Lord(season).heroFieldList){
            var hero=f.heroData;
            if(hero?.heroTalentData?.talentDic==null)continue;
            var p=Plans.FirstOrDefault(p=>HasSkills(hero.saveHeroData,p));
            if(p!=null)list.Add(Inspect(hero,p,limits));
        }
        var talents=TTalent.create();
        string Names(int[] ids)=>string.Join("、",ids.Select(id=>talents![id].name));
        string Detail(Growth g){
            var parts=new List<string>();
            if(g.Hero.saveHeroData.level<g.Limits.Level)parts.Add($"等级 {g.Hero.saveHeroData.level} → {g.Limits.Level}");
            if(g.Skills.Length>0)parts.Add("技能 +"+Names(g.Skills));
            if(g.Masteries.Length>0)parts.Add("专精 +"+Names(g.Masteries));
            if(g.Levels>0)parts.Add($"提升 {g.Levels} 项天赋");
            return string.Join(" · ",parts);
        }
        GrowthBatch Batch(string key,string title,Growth[] group){
            var changes=group.Where(g=>g.Needed && g.Block=="").ToArray();
            int busy=group.Count(g=>g.Block!="");
            int levelUps=changes.Count(g=>g.Hero.saveHeroData.level<limits.Level);
            int skills=changes.Sum(g=>g.Skills.Length),masteries=changes.Sum(g=>g.Masteries.Length),levels=changes.Sum(g=>g.Levels);
            var note=changes.Length==0 ? group.Length==0?"暂未识别预设流派":busy==group.Length?"暂无可优化成员":"可优化成员均已达当前上限" :
                $"可优化 {changes.Length} 人";
            if(levelUps>0)note+=$" · {levelUps} 人升至 {limits.Level} 级";
            if(skills>0)note+=$" · 补 {skills} 个技能";
            if(masteries>0)note+=$" · 补 {masteries} 个专精";
            if(levels>0)note+=$" · 提升 {levels} 项天赋";
            if(busy>0)note+=$" · 跳过 {busy} 人";
            var lines=group.Where(g=>g.Needed || g.Block!="").OrderBy(g=>g.Block!="")
                .Select(g=>g.Hero.saveHeroData.name.Replace("　"," ").Replace("\n"," ")+"　"+(g.Block==""?Detail(g):"跳过 · "+g.Block));
            var hash=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join("\n",group.Select(g=>g.Stamp))))).Substring(0,24);
            return new(new Row($"growth/{key}/{hash}",title,note,string.Join("\n",lines),
                changes.Length>0?new[]{Act("perfect.optimize","一键优化")}:Array.Empty<RowAction>()),changes);
        }
        yield return Batch("all","全部预设佣兵",list.ToArray());
        foreach(var group in list.GroupBy(g=>g.Team))
            yield return Batch("team"+group.Key,group.Key<0?"待命佣兵":$"第 {group.Key+1} 队出战",group.ToArray());
        foreach(var g in list)yield return Batch("hero"+g.Hero.saveHeroData.uniqueId,g.Hero.saveHeroData.name,new[]{g});
    }

    private string Optimize(Request request, SeasonData season)
    {
        Require(IsPlaying(season),"请进入城镇后优化。");
        var batch=GrowthBatches(season).FirstOrDefault(b=>b.Row.Id==request.Row);
        Require(batch!=null && batch.Changes.Length>0,"可优化内容已变更，请刷新后重新确认。");
        var backup=ProgressBackup(season,"优化前");
        try{
            foreach(var g in batch!.Changes)Grow(g);
            NativeSeasonData.isSave=true;
            Require(season.nativeSeasonData.TrySaveData(true),"游戏未确认保存。");
            return $"已优化 {batch.Changes.Length} 人，保留装备与编队。备份：{backup}";
        }catch(Exception ex){
            throw new InvalidOperationException(ex.Message.Split('\n')[0]+" 部分修改可能已生效，请刷新核对。备份："+backup);
        }
    }
}
