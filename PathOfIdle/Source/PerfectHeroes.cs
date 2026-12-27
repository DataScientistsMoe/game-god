using System;
using System.Collections.Generic;
using System.Linq;
using Il2Cpp;
namespace PathOfIdleMac;

public sealed partial class GameEditor
{
    // Table IDs from 2.0.2. Equipment order follows TEquipField (two weapons, neck, ring, head, chest, hands, feet).
    private sealed record Plan(int Build, string Name, int Basic, int[] Skills, int[] Equipment,
        int Set, int Strength, int Dexterity, int Intelligence, int Word, int SecondWord = 0);
    private static readonly Plan[] TeamPlans = {
        new(105, "铁壁", 102, new[]{203,202,204,212,207,209}, new[]{12603,13402,20405,30602,43101,51601,61602,73402},
            102,3000,1400,1600,34),
        new(201, "霜狼", 101, new[]{210,203,212,202,204,211}, new[]{12602,11401,20603,30406,42601,52601,62801,72102},
            202,2200,2500,1300,7),
        new(202, "破阵", 102, new[]{201,212,203,204,207,205}, new[]{14601,14404,20402,30605,42602,52602,62403,72102},
            203,1900,3000,1100,56),
        new(301, "雷霆", 102, new[]{211,210,205,208,203,204}, new[]{16601,16403,20402,30106,43601,53601,62402,73601},
            301,1400,1500,3100,12),
        new(401, "裁决", 102, new[]{205,208,207,202,203,211}, new[]{12604,16403,20101,30608,43101,53403,61603,71603},
            402,2300,1100,2600,24,7),
        new(502, "机弩", 103, new[]{210,212,208,211,206,204}, new[]{14602,11401,20610,30101,41604,51402,63402,71604},
            502,2000,2600,1400,2),
        new(602, "先祖", 103, new[]{207,208,203,211,212,210}, new[]{13604,16603,20611,30612,43604,53101,62604,72401},
            602,1700,1200,3100,51)
    };
    private static readonly Plan[] Plans = TeamPlans.Concat(ExtraPlans()).OrderBy(p => p.Build).ToArray();
    private static readonly int[] Lineup = {105,202,602,401,301,602,201,502,602};

    // Front to back. Each totem priest takes a distinct name for the squad.
    private static readonly string[] TeamNames = {
        "血誓·不烬", "穿云·逐星", "图腾·风歌",
        "天罚·圣裁", "雷霆·夜枢", "图腾·星澜",
        "霜狼·朔月", "巨弩·崩岳", "图腾·祖灵"
    };

    private static string? TeamBlock(SeasonData season)
    {
        var teams = season.advData?.advFieldList;
        if (teams == null || teams.Count < 3) return "需先解锁三支冒险队。";
        for (var i=0; i<3; i++)
        {
            var team = teams[i];
            if (team.saveAdvFieldData.advFieldState != EAdvFieldState.prepare ||
                team.GetVisibleHeroFieldCount()!=3 || team.heroFieldList.Count<3)
                return "请将三支队伍切回三人冒险并返回备战状态。";
            for (var slot=0; slot<3; slot++)
                if (team.heroFieldList[slot].isLocked || team.heroFieldList[slot].heroData?.IsAdventureBusy()==true)
                    return "有未解锁的位置或正在冒险的佣兵。";
        }
        return null;
    }

    private static int Vacancies(LordData lord) => lord.tLordLevelData.fieldCount - lord.GetHeroCount();

    private static IEnumerable<Row> PerfectRows(SeasonData season)
    {
        var lord = Lord(season);
        var free = Vacancies(lord);
        var blocked = TeamBlock(season) ?? (free < 9 ? $"需要 9 个空位，还差 {9-free} 个。原佣兵和装备会保留。" : null);
        var builds = TBuilds.create();
        var jobs = THeroJob.create();
        var sets = TEquipSets.create();
        var words = TRunewords.create();
        RowAction[] Action(bool enabled, string label) => enabled ? new[] { Act("perfect.add",label) } : Array.Empty<RowAction>();
        yield return new Row("teams", "三支终局队",
            blocked ?? "新增 9 名佣兵并调整出战位置，原佣兵及装备保留。", $"佣兵 {lord.GetHeroCountText()} · 空位 {free}", Action(blocked==null,"组建三队"));
        var items = TEquip.create();
        var skills = TTalent.create();
        var runesTable = TRune.create();
        foreach (var original in Plans)
        {
            var plan = Upgrade(original);
            var build = builds[plan.Build];
            var (role,description) = Profile(plan.Build);
            var set = plan.Set == 0 ? "散件" : sets[plan.Set].name;
            var priorities = Preferred(plan).Take(4).Select(id => TAffix.create()[id].des.Split('{')[0].Trim());
            var detail = $"力 {plan.Strength} · 敏 {plan.Dexterity} · 智 {plan.Intelligence}　词条优先 {string.Join("、", priorities)}";
            var skillNames = new[]{plan.Basic}.Concat(plan.Skills).Select(id => skills[build.jobId*100000+1000+id].name);
            var gearNames = new List<string>();
            var gems = new List<string>();
            int count = 0;
            for (int i = 0; i < plan.Equipment.Length; i++)
            {
                var t = items[plan.Equipment[i]];
                int word = t.baseQuality == 1 ? (++count == 1 ? plan.Word : plan.SecondWord) : 0;
                gearNames.Add((t.baseQuality == 5 ? "神话·" : "") + t.name + (word == 0 ? "" : $"（{words[word].name}）"));
                foreach (int rune in SocketIds(plan,i+1,word)) gems.Add(runesTable[rune].name);
            }
            var summary = string.Join("、", gems.GroupBy(x=>x).Select(g=>$"{g.Key}×{g.Count()}"));
            yield return new Row(plan.Build.ToString(), jobs[build.jobId].name, detail, build.name,
                Action(free>0,"添加佣兵"))
            {
                Profile = new BuildProfile(build.jobId,role,description,string.Join("、",skillNames),
                    set+" · "+string.Join("、",gearNames),"神话 24 孔 · "+summary)
            };
        }
        if (season.advData?.advFieldList == null) yield break;
        foreach (var team in season.advData.advFieldList)
        foreach (var field in team.heroFieldList)
        {
            var hero=field.heroData;
            if(hero?.heroTalentData?.talentDic==null)continue;
            var save=hero.saveHeroData;
            var gear=new List<string>();
            int full=0, mythRunes=0, totalSlots=0, mythGear=0;
            foreach(var t in hero.heroTalentData.talentDic)
                if(t.Value.GetLevel()>=t.Value.GetTalentLevelCap()) full++;
            foreach(var slot in save.fieldList)
            {
                var e=slot.saveItemData;
                if(e==null)continue;
                totalSlots+=e.slotCount;
                if(e.quality==5) mythGear++;
                var rw=e.runewordsAffixData;
                var runes=new List<string>();
                if(e.slotRuneList!=null)
                    foreach(var r in e.slotRuneList)
                        if(r.runeId>0 && runesTable.ContainsKey(r.runeId))
                        {
                            if(r.quality==5 && r.affixList?.Count>0) mythRunes++;
                            runes.Add(runesTable[r.runeId].name);
                        }
                var spell=rw!=null && words.ContainsKey(rw.runewordsId) ? " · "+words[rw.runewordsId].name : "";
                if(TEquip.create().ContainsKey(e.id))
                    gear.Add(TEquip.create()[e.id].name+spell+(runes.Count==0?"":"（"+string.Join("、",runes)+"）"));
            }
            var line=$"{jobs[save.jobId].name} · 等级 {save.level} · 赐福 {save.blessLevel} · 天赋满级 {full}/{hero.heroTalentData.talentDic.Count} · 装备 {gear.Count}/8 · 神话散件 {mythGear} · 神话符文 {mythRunes}/{totalSlots}";
            yield return new Row($"member/{team.saveAdvFieldData.index}/{field.saveHeroFieldData.index}/{save.uniqueId}",save.name,line,string.Join(" / ",gear),Array.Empty<RowAction>());
        }
    }

    private static void Require(bool ok,string message)
    {
        if (!ok) throw new InvalidOperationException(message);
    }

    private static HeroData MakeHero(Plan plan,string name)
    {
        plan = Upgrade(plan);
        var build=TBuilds.create()[plan.Build];
        var job=plan.Build/100;
        Require(build.jobId==job && Game.dataMgr.nowVersionData.heroMaxLevel>=100, "当前版本不支持该流派。");
        var s=SaveHeroData.Create(0,100,job,5,false);
        Require(s.jobId==job && s.quality==5 && s.level==100, "未能创建神话佣兵。");
        s.recruitLevel=s.level;
        s.name=name;
        s.blessLevel=50;
        s.baseSkillId=job*100000+1000+plan.Basic;
        var old = new List<int>();
        foreach(var pair in s.talentDic)
            if (pair.Value.posId/100 == job*10+1 && !pair.Value.isAlien) old.Add(pair.Key);
        Require(old.Count==6, "技能栏结构已变化，请核对版本。");
        foreach(var key in old) s.talentDic.Remove(key);
        for(int i=0;i<6;i++)
        {
            var skill=job*100000+1000+plan.Skills[i];
            Require(TTalent.create()[skill].jobId==job,"职业技能不匹配。");
            s.talentDic.Add(skill, SaveTalentData.Create(skill,0,job*1000+101+i,false));
        }
        foreach(var id in build.skillArr) Require(s.talentDic.ContainsKey(id),"缺少流派关键技能。");
        foreach(var id in build.masteryArr) Require(s.talentDic.ContainsKey(id),"缺少流派专精。");
        s.baseAttrDic[EAttrType.STR]=plan.Strength;
        s.baseAttrDic[EAttrType.DEX]=plan.Dexterity;
        s.baseAttrDic[EAttrType.INT]=plan.Intelligence;
        int count=0, words=0, pieces=0;
        foreach(var field in s.fieldList)
        {
            var id=plan.Equipment[field.index-1];
            var t=TEquip.create()[id];
            if(t.setsId==plan.Set) pieces++;
            int word=t.baseQuality==1 ? (++words==1 ? plan.Word : plan.SecondWord) : 0;
            field.saveItemData=MakeGear(plan,field.index,word);
            count++;
        }
        Require(count==8 && (plan.Set==0 || pieces>=2) && words==(plan.SecondWord!=0?2:plan.Word!=0?1:0),"配装或符文之语数量不符合预设。");
        var hero=HeroData.Create(s,null);
        hero.Init();
        Require(hero.heroEquipData.CheckHasEquip(plan.Equipment[0]),"主武器未生效。");
        Require(plan.Equipment.Count(id=>TEquip.create()[id].baseQuality==5)<=HeroEquipData.GetMaxMythEquipCount(hero),"超过当前神话装备上限。");
        Require(plan.Set==0 || hero.heroEquipData.activeSetsEffectList.Count>0,"套装效果未激活。");
        return hero;
    }

    private static void MaxTalents(HeroData hero)
    {
        var talents=hero.heroTalentData;
        var save=hero.saveHeroData;
        var nodes=new List<TalentData>();
        foreach(var kv in talents.talentDic) nodes.Add(kv.Value);
        int needed=nodes.Sum(t=>Math.Max(0,t.GetTalentLevelCap()-t.saveTalentData.level-t.baseLevel));
        if(needed>save.talentRemainPoint) talents.GetTalentPoint(needed-save.talentRemainPoint);
        foreach(var node in nodes.OrderBy(t=>t.saveTalentData.posId))
            if(node.GetLevel()<node.GetTalentLevelCap()) talents.AddTalentPointToMax(node);
        foreach(var node in nodes) Require(node.GetLevel()>=node.GetTalentLevelCap(),
            $"{node.tTalentData.name} 未达上限 ({node.GetLevel()}/{node.GetTalentLevelCap()})。");
    }
    private static void Place(AdvFieldData team, int slot, HeroData? hero)
    {
        var target=team.heroFieldList[slot];
        if (target.heroData!=null) team.CancelHero(target);
        if (hero==null) return;
        var check=team.CheckSelectHero(hero,target);
        Require(check==0, $"队伍位置 {slot+1} 不可用（{check}）。");
        team.SelectHero(hero,target);
        Require(target.heroData?.saveHeroData.uniqueId==hero.saveHeroData.uniqueId, "出战位置未生效。");
    }

    private static string AddPerfect(string row,SeasonData season)
    {
        Require(IsPlaying(season), "请进入城镇后添加佣兵。");
        var lord=Lord(season);
        bool all=row=="teams";
        var recipes=all ? Lineup : new[]{int.Parse(row)};
        Require(Vacancies(lord)>=recipes.Length,"佣兵名册空位不足。");
        if(all && TeamBlock(season) is string blocked) throw new InvalidOperationException(blocked);
        var heroes=new List<HeroData>();
        for(int i=0;i<recipes.Length;i++)
        {
            var plan=Plans.Single(p=>p.Build==recipes[i]);
            var name=all ? TeamNames[i] : "神话·"+plan.Name;
            var hero=MakeHero(plan,name);
            heroes.Add(hero);
        }
        var previous=new List<HeroData?>();
        var teams=season.advData.advFieldList;
        int before=lord.GetHeroCount();
        int moved=0;
        try
        {
            for(int i=0; i<heroes.Count; i++)
            {
                var hero=heroes[i];
                lord.AddHero(hero);
                MaxTalents(hero);
                var plan = Plans.Single(p=>p.Build==recipes[i]);
                int extras = plan.Word==0 ? 0 : plan.SecondWord==0 ? 1 : 2;
                Require(hero.heroTalentData.talentDic.Count==21 && hero.heroTalentData.GetSkillList().Count==6+extras,
                    $"{plan.Name} 的技能数不符合预设。");
                foreach (var f in hero.saveHeroData.fieldList)
                {
                    var item = f.saveItemData;
                    Require(item.slotCount==3 && item.slotRuneList.Count==3,"未能开启全部符文孔。");
                    foreach (var socket in item.slotRuneList)
                        Require(socket.quality==5 && socket.runeId>0 && socket.affixList.Count>0,"符文未完整生效。");
                }
            }
            Require(lord.GetHeroCount()==before+heroes.Count, "佣兵名册数量异常。");
            if(all)
            {
                for(int i=0;i<9;i++)
                {
                    var team=teams[i/3];
                    previous.Add(team.heroFieldList[i%3].heroData);
                    moved++;
                    Place(team,i%3,heroes[i]);
                }
                season.advData.SyncHeronField();
            }
            NativeSeasonData.isSave=true;
            Require(season.nativeSeasonData.TrySaveData(true), "游戏保存校验失败，请核对存档。");
            return all ? "已添加 9 名佣兵并完成三队编排。" : $"已添加 {heroes[0].saveHeroData.name}，请到名册查看。";
        }
        catch
        {
            for(int i=moved-1;i>=0;i--) Place(teams[i/3],i%3,previous[i]);
            foreach(var hero in heroes)
                if(hero.saveHeroData.isRecruit) lord.RemoveHero(hero);
            throw;
        }
    }
}
