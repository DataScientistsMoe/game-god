using System;
using System.Linq;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text.Json;
using Il2Cpp;

namespace PathOfIdleMac;

public sealed record AdventureGoal(string Key, string Name, int Current, int Max, int Chapter,
    string Block, bool Complete, int Highest = 0, int NormalFloors = 0);

public sealed partial class GameEditor
{
    private static AdventureGoal[] AdventureGoals(SeasonData s)
    {
        var map=s.advData.mapData;
        var save=map.saveMapData;
        var v=Game.dataMgr.nowVersionData;
        var rules=TAdvType.create();
        AdventureGoal Goal(EAdvType mode,int current,int max,bool complete=false,int highest=0,int normal=0)
        {
            var rule=rules[(int)mode];
            string block=rule.unlockSeason>s.seasonId ? $"需要赛季 {rule.unlockSeason}" : "";
            foreach(var team in s.advData.advFieldList){
                var data=team.saveAdvFieldData;
                if(data.advType!=mode)continue;
                if(data.advFieldState==EAdvFieldState.end || data.advFieldState==EAdvFieldState.fighting){
                    block=$"第 {data.index+1} 队"+(data.advFieldState==EAdvFieldState.end?"待结算":"战斗中")+"，请回城后刷新";
                    break;
                }
            }
            return new(mode.ToString(),rule.name,current,max,rule.unlockChap,block,complete,highest,normal);
        }
        var outlands=map.mapOutlandsData;
        var highest=Math.Max(save.towerFloor,save.GetTowerHighestFloor());
        return new[]{
            Goal(EAdvType.probe,save.probeLevel,v.probeMaxLevel),
            // towerMaxFloor is the transition to endless mode, not an absolute limit.
            Goal(EAdvType.tower,save.towerFloor,Math.Max(9999,highest),false,highest,v.towerMaxFloor),
            Goal(EAdvType.outlands,outlands.GetOutlandsStage(),v.outlandsMaxStage,
                outlands.GetOutlandsStage()==v.outlandsMaxStage && outlands.CheckAllPlaneFinish()),
            Goal(EAdvType.doom,MapDoomData.GetPassDoomStage(save),MapDoomData.GetMaxDoomStage(),
                MapDoomData.HasClearedFinalStage(save))
        };
    }

    private static void SetProbe(MapData map,int target)
    {
        var save=map.saveMapData;
        while(save.probeLevel!=target){
            int before=save.probeLevel;
            bool up=before<target;
            save.probeExp=up ? map.tProbeLevelData.exp : 0;
            int result=up ? map.ProbeLevelUp(null) : map.ProbeLevelDown(null);
            Require(result==0 && save.probeLevel==before+(up?1:-1),$"探索等级调整失败（{result}）。");
        }
        Require(map.tProbeLevelData.id==target && map.probeSiteList.Count>0,"探索地图未刷新。");
    }

    private static void SetTower(SeasonData s,int target)
    {
        var map=s.advData.mapData;
        var save=map.saveMapData;
        var tower=map.mapTowerData;
        int highest=Math.Max(target,Math.Max(save.towerFloor,save.GetTowerHighestFloor()));
        save.towerHighestFloor=highest;
        // ChangeTowerFloor only replays discovered endless floors and can
        // reject an otherwise valid jump. Generate the requested floor once.
        save.towerFloor=target;
        save.towerRow=0;
        tower.RegenerateTowerSites();
        tower.UpdateTowerData();
        foreach(var f in s.advData.advFieldList)
            if(f.saveAdvFieldData.advType==EAdvType.tower && f.saveAdvFieldData.advFieldState==EAdvFieldState.prepare)
                f.ChangeTowerSite(tower.GetTowerRandomSite());
        Require(save.towerFloor==target && save.GetTowerHighestFloor()>=highest && tower.towerSiteList.Count>0 &&
            tower.tTowerFloorData.id==Math.Min(target,Game.dataMgr.nowVersionData.towerMaxFloor),"神塔地图或最高层未同步。");
    }

    private static void ClearOutlands(MapData map)
    {
        var data=map.mapOutlandsData;
        data.RestoreOutlandsToMaxStageCompleted();
        // Early stages contain fewer planes. Make all final-stage planes available before a reload.
        if(data.planeList.Count!=data.tOutlandsData.PlaneCount || !data.CheckAllPlaneFinish()){
            data.RebuildPlanesForCurrentOutlandsStage();
            data.RestoreOutlandsToMaxStageCompleted();
        }
        data.UpdateOutlandsData();
        data.UpdateAstrolUnlockData();
        data.SyncOutlandsAdvFieldAfterPlaneDataChanged();
        Require(data.GetOutlandsStage()==Game.dataMgr.nowVersionData.outlandsMaxStage &&
            data.planeList.Count==data.tOutlandsData.PlaneCount && data.CheckAllPlaneFinish(),"异界位面未全部完成。");
    }

    private static void ApplyAdventure(SeasonData s,AdventureGoal goal,int target)
    {
        var map=s.advData.mapData;
        switch(goal.Key){
            case "probe": SetProbe(map,target); break;
            case "tower": SetTower(s,target); break;
            case "outlands": ClearOutlands(map); break;
            case "doom":
                Require(map.mapDoomData.CompleteDoomThroughPassStage(goal.Max) &&
                    MapDoomData.HasClearedFinalStage(map.saveMapData),"终焉最终阶段未通过。");
                s.advData.RefreshDoomHeroFieldLimits();
                break;
            default: throw new InvalidOperationException("无法识别的冒险类型。");
        }
    }

    private static Row JobLevels(SeasonData s)
    {
        var rules=TJobLevel.create();
        int cap=0;
        while(cap<100 && rules.ContainsKey(cap+1))cap++;
        var fields=new List<Field>();
        foreach(var pair in Lord(s).jobDic){
            var j=pair.Value;
            if(j?.saveLordJobData==null)continue;
            int current=j.saveLordJobData.level;
            fields.Add(FieldOf("job"+pair.Key,j.tHeroJobData.name,current) with { Min=current,Max=Math.Max(current,cap) });
        }
        var ordered=fields.OrderBy(f=>f.Id).ToArray();
        var hash=Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(
            new object[]{s.nativeSeasonData.Pointer.ToInt64(),ordered}))).Substring(0,24);
        return new Row("jobs/"+hash,"职业魔偶","目标等级","",new[]{Act("lord.jobs","升级魔偶",ordered)});
    }

    private static void UpgradeJob(LordData lord,LordJobData job,int target)
    {
        var save=job.saveLordJobData;
        while(save.level<target){
            int before=save.level;
            var rule=job.tJobLevelData;
            Require(rule!=null && rule.id==before,"魔偶等级表不匹配。");
            int gold=rule!.gold,blood=rule.blood,shard=rule.shard,required=rule.lordLevel;
            try{
                rule.gold=rule.blood=rule.shard=rule.lordLevel=0;
                job.CreateCostList();
                int result=job.LevelUp();
                Require(result==0 && save.level==before+1,$"{job.tHeroJobData.name} 升级失败（{result}）。");
            }
            finally{
                rule.gold=gold;rule.blood=blood;rule.shard=shard;rule.lordLevel=required;
                job.CreateCostList();
            }
        }
        job.RebuildAttributeBonuses();
        lord.RefreshJobTalentBonuses(save.jobId);
        Require(save.level==target && job.tJobLevelData.id==target,"魔偶等级未同步。");
    }

    private string SetJobLevels(Request request,SeasonData s)
    {
        Require(IsPlaying(s) && !s.isError,"请先进入城镇。");
        var row=JobLevels(s);
        var fields=row.Actions[0].Fields;
        Require(request.Row==row.Id && request.Values.Count==fields.Length,"魔偶等级已变化，请刷新。");
        var lord=Lord(s);
        var changes=fields.Select(f=>(job:lord.jobDic[int.Parse(f.Id.Substring(3))],
            target:request.Int(f.Id,f.Min,f.Max!.Value))).Where(x=>x.target>x.job.saveLordJobData.level).ToList();
        Require(changes.Count>0,"没有要升级的魔偶。");
        var backup=ProgressBackup(s,"魔偶升级前");
        try{
            foreach(var (job,target) in changes)UpgradeJob(lord,job,target);
            Town(s).UpdateSteleProgress();
            NativeSeasonData.isSave=true;
            Require(s.nativeSeasonData.TrySaveData(true),"魔偶保存未确认。");
            return $"已升级 {changes.Count} 个魔偶，原属性分配已保留。备份：{backup}";
        }catch(Exception ex){
            throw new InvalidOperationException(ex.Message.Split('\n')[0]+" 请刷新核对已生效的等级。备份："+backup);
        }
    }
}
