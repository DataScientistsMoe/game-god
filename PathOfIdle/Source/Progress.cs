using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Security.Cryptography;
using Il2Cpp;
using UnityEngine;

namespace PathOfIdleMac;

public record TownUpgrade(int Id, string Name, bool Locked, int Chapter, int Lord, int Level,
    int Max, int RequiredStage, int Active, int Total, string[] Features);
public record ProgressView(int Chapters, string[] Names, int Stages, int StageCap, int Tasks, int TaskCap,
    int Lord, int CurrentCap, int LordCap, int Capacity, TownUpgrade[] Houses, AdventureGoal[] Adventures, OutlandSlot[] RuneSlots);

public sealed partial class GameEditor
{
    private static HouseSteleData Stele(SeasonData s) => Town(s).GetHouse(EHouseType.Stele).houseSteleData;
    private static IEnumerable<HouseRevampData> Nodes(HouseData house)
    {
        foreach (var node in house.houseRevampList) yield return node;
    }

    private static Row[] ProgressRows(SeasonData? season)
    {
        if (!IsPlaying(season) || season!.isError || season.advData?.mapData == null)
            throw new InvalidOperationException("请先在游戏中进入城镇，等待读档完成。");
        var lord = Lord(season);
        var map = season.advData.mapData;
        var version = Game.dataMgr.nowVersionData;
        var names = new List<string>();
        foreach (var chapter in map.chapterList)
        {
            if (names.Count >= version.advMaxChap) break;
            Require(chapter.tChapterData.id == names.Count + 1, "章节顺序变化，请更新插件。");
            names.Add(chapter.tChapterData.name);
        }
        var stele = Stele(season);
        int stages = 0, tasks = 0, taskCap = 0, stageCap = 0;
        var stamp = new List<int>();
        foreach (var stage in stele.stageList)
        {
            if (stageCap >= version.steleMaxStage) break;
            Require(stage.tSteleStageData.id == ++stageCap, "圣碑顺序变化，请更新插件。");
            if (stage.isGet) stages++;
            foreach (var task in stage.taskList)
            {
                taskCap++;
                if (task.isGet) { tasks++; stamp.Add(task.tSteleTaskData.id); }
            }
        }
        var houses = new List<TownUpgrade>();
        foreach (var pair in Town(season).houseDic)
        {
            var house = pair.Value;
            var info = house.tHouseData;
            if (house.houseRevampList == null || house.houseRevampList.Count == 0) continue;
            var nodes = Nodes(house).ToArray();
            var upgrades = nodes.Where(n => n.tHouseRevampData.type == 1).ToArray();
            if (upgrades.Length == 0) continue;
            foreach (var n in nodes) if (n.isActive) stamp.Add(n.tHouseRevampData.id);
            houses.Add(new TownUpgrade(info.id, info.name.Replace(" ",""), house.IsLock(), info.unlockChap,
                info.unlockLevel, house.GetLevel(), upgrades.Length,
                Math.Max(0, upgrades.Max(n => n.tHouseRevampData.steleStage) - 1),
                nodes.Count(n => n.isActive), nodes.Length,
                nodes.Where(n => !n.isActive && n.tHouseRevampData.type == 2).Select(n => n.tHouseRevampData.name).ToArray()));
        }
        var view = new ProgressView(map.saveMapData.GetCompletedChapterCount(), names.ToArray(), stages,
            stageCap, tasks, taskCap, lord.saveLordData.level, lord.GetLordMaxLevel(), lord.GetLordVersionMaxLevel(),
            lord.tLordLevelData.fieldCount, houses.OrderBy(h => h.Id).ToArray(),AdventureGoals(season),OutlandSlots(season));
        var hash = Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(
            new object[]{season.nativeSeasonData.Pointer.ToInt64(),view,stamp.OrderBy(id=>id).ToArray()}))).Substring(0,24);
        var fields = new List<Field> {
            FieldOf("chapters","征程",0), FieldOf("stages","圣碑",0), FieldOf("lord","崇拜者",0)
        };
        fields.Add(FieldOf("outlandRunes","每个空槽的符文种类",0) with {Max=3});
        foreach(var g in view.Adventures)fields.Add(FieldOf(g.Key,g.Name,0) with {Max=g.Max});
        foreach (var h in view.Houses) fields.Add(FieldOf("h"+h.Id,h.Name,0));
        return new[]{ new Row("progress/"+hash,"进度解锁","当前赛季与槽位","",
            new[]{Act("progress.apply","确认解锁",fields.ToArray())}) { Progress = view } };
    }

    private string ProgressBackup(SeasonData s,string reason="解锁前")
    {
        var root = Application.persistentDataPath;
        var slot = NativeSeasonData.GetPlayerId(s.seasonId, s.saveSlotId).ToString();
        var label = Path.Combine("PathOfIdle", $"Season-{s.seasonId}", $"Slot-{s.saveSlotId}",
            $"{DateTime.Now:yyyyMMdd-HHmmss-fff}-{reason}");
        var folder = Path.GetFullPath(Path.Combine(speedDirectory,"..","..","Backups",label));
        var files = new[]{ "NativeData.es3", slot+"/offlinePlayer.bin", slot+"/offlinePlayer.bin.bak" };
        Require(s.nativeSeasonData.TrySaveData(true),"游戏未能保存当前进度，已取消操作。");
        Directory.CreateDirectory(Path.Combine(folder,slot));
        foreach (var file in files)
        {
            string src = Path.Combine(root,file), dest = Path.Combine(folder,file);
            if (!File.Exists(src) && file.EndsWith(".bak")) continue;
            Require(File.Exists(src), $"未找到当前槽位文件 {file}，已停止。");
            File.Copy(src,dest);
            var data = File.ReadAllBytes(dest);
            Require(data.Length > 0 && data.SequenceEqual(File.ReadAllBytes(src)), "存档备份校验失败。");
        }
        return label;
    }

    private static void ClearChapters(SeasonData s, int target)
    {
        var map = s.advData.mapData;
        for (int index = map.saveMapData.GetCompletedChapterCount(); index < target; index++)
        {
            var chapter = map.chapterList[index];
            foreach (var site in chapter.mapSiteList)
            {
                var node = site.chapSiteData;
                if (node.type != EChapSiteType.level && node.type != EChapSiteType.boss) continue;
                if (node.saveChapSiteData.finishCount == 0)
                    map.PassChapterSite(chapter.tChapterData.id,node.saveChapSiteData.id);
            }
            Require(map.saveMapData.GetCompletedChapterCount() >= index + 1, $"第 {index+1} 章未通过。");
        }
        s.advData.CheckAdvFieldUnlock();
    }

    private static void ClearStages(SeasonData s, int target)
    {
        var stele = Stele(s);
        var stages = new List<SteleStageData>();
        foreach (var stage in stele.stageList) stages.Add(stage);
        foreach (var stage in stages.OrderBy(g=>g.tSteleStageData.id))
        {
            if (stage.tSteleStageData.id > target) break;
            if (stage.isGet) continue;
            // Rewards re-sort the native task list, so enumerate a stable snapshot.
            var tasks = new List<SteleTaskData>();
            foreach (var task in stage.taskList) tasks.Add(task);
            foreach (var task in tasks)
            {
                if (task.isGet) continue;
                task.nowValue = task.tSteleTaskData.targetValue;
                task.getState = EGetState.canGet;
                Require(task.GetReward() == 0 && task.isGet, $"圣碑任务 {task.tSteleTaskData.id} 未能结算。");
            }
            stage.UpdateProgress();
            Require(stage.getState == EGetState.canGet && stage.GetReward() == 0 && stage.isGet,
                $"圣碑第 {stage.tSteleStageData.id} 阶未能结算。");
        }
        stele.ResetNowStageIndex();
        Town(s).UpdateSteleProgress();
    }

    private static void UpgradeHouse(HouseData house, TownUpgrade spec, bool all)
    {
        Require(!house.IsLock(),spec.Name+" 仍未开放。");
        var pending = Nodes(house).Where(n=>!n.isActive && (all || n.tHouseRevampData.type==1)).ToList();
        while (pending.Count > 0)
        {
            house.UpdateRevampState();
            var node = pending.FirstOrDefault(n=>n.state==ERevampState.canActive);
            Require(node != null,$"{spec.Name} 剩余 {pending.Count} 项前置条件未满足。");
            var rule = node!.tHouseRevampData;
            int price = rule.price, essence = rule.essence;
            // Use the native upgrade path for effects and persistence. Never leave free prices in the table.
            try
            {
                rule.price = 0;
                rule.essence = 0;
                var code = house.RevampHouse(node);
                Require(code == 0 && node.isActive,$"{spec.Name} · {rule.name} 改建失败（{code}）。");
            }
            finally { rule.price = price; rule.essence = essence; }
            pending.Remove(node);
        }
        house.UpdateHouseLevel();
        house.UpdateMenuState();
        Require(house.GetLevel() >= spec.Max, spec.Name+" 未达到目标等级。");
    }

    private string ApplyProgress(Request request, SeasonData s)
    {
        var row = ProgressRows(s)[0];
        Require(request.Row == row.Id,"进度已变化，请刷新后重新选择。");
        var v = row.Progress!;
        int chapters = request.Int("chapters",0,v.Names.Length);
        int stages = request.Int("stages",0,v.StageCap);
        int lord = request.Int("lord",0,v.LordCap);
        var chosen = v.Houses.Select(h=>(h,mode:request.Int("h"+h.Id,0,2))).Where(x=>x.mode>0).ToList();
        var adventures=v.Adventures.Select(goal=>(goal,target:request.Int(goal.Key,0,goal.Max)))
            .Where(x=>x.target>0).ToList();
        foreach(var (goal,target) in adventures){
            Require(goal.Block=="",goal.Block);
            Require(Math.Max(chapters,v.Chapters)>=goal.Chapter,goal.Name+" 未满足章节要求。");
            Require(goal.Key is "outlands" or "doom" ? !goal.Complete && target==goal.Max : target!=goal.Current,
                goal.Name+" 目标无效或已完成。");
        }
        int runes=request.Int("outlandRunes",0,3);
        bool clearing=adventures.Any(x=>x.goal.Key=="outlands");
        if(runes!=0){
            Require(runes is 1 or 3,"请选择每槽 1 或 3 种符文。");
            var gaps=v.RuneSlots.Where(x=>!x.Filled && (clearing || !x.Locked) && x.Choices<runes).ToArray();
            Require(gaps.Length>0 && gaps.All(x=>x.Candidates.Length>=runes-x.Choices),"没有可补齐的符石槽，请刷新。");
        }
        Require(runes!=0 || adventures.Count>0 || chapters > v.Chapters || stages > v.Stages || lord > v.Lord || chosen.Count > 0,"没有待解锁内容。");
        Require(lord <= v.CurrentCap || chapters == v.Names.Length, "提升至版本上限前请先通关征程。");
        foreach (var (h,mode) in chosen)
        {
            Require(!h.Locked || (Math.Max(chapters,v.Chapters)>=h.Chapter && Math.Max(lord,v.Lord)>=h.Lord),
                h.Name+" 尚未达到开放条件。");
            Require(Math.Max(stages,v.Stages)>=h.RequiredStage, h.Name+" 需要先完成圣碑前置。");
            Require(mode==2 ? h.Active<h.Total : h.Level<h.Max, h.Name+" 已完成。");
        }
        var backup = ProgressBackup(s);
        try
        {
            if (chapters > v.Chapters) ClearChapters(s, chapters);
            var data = Lord(s);
            while (data.saveLordData.level < lord)
            {
                int old = data.saveLordData.level;
                data.AddExp(Math.Max(1,data.GetRequiredExp()-data.saveLordData.exp),true);
                Require(data.saveLordData.level > old,"崇拜者未能继续升级。");
            }
            if (stages > v.Stages) ClearStages(s,stages);
            foreach (var (h,mode) in chosen) UpgradeHouse(Town(s).GetHouse((EHouseType)h.Id),h,mode==2);
            foreach(var (goal,target) in adventures)ApplyAdventure(s,goal,target);
            if(runes!=0)SupplyOutlandRunes(s,v.RuneSlots,runes,clearing);
            if(adventures.Count>0 || chapters>v.Chapters || stages>v.Stages || lord>v.Lord || chosen.Count>0)
                Town(s).UpdateSteleProgress();
            var after = ProgressRows(s)[0].Progress!;
            foreach(var (goal,target) in adventures){
                var actual=after.Adventures.Single(g=>g.Key==goal.Key);
                Require(actual.Current==target && (goal.Key is "probe" or "tower" || actual.Complete),
                    goal.Name+" 进度回读未达到目标。");
            }
            NativeSeasonData.isSave=true;
            Require(after.Chapters >= chapters && after.Stages >= stages && after.Lord >= lord &&
                chosen.All(x=>after.Houses.Any(h=>h.Id==x.h.Id && !h.Locked && h.Level>=h.Max &&
                    (x.mode==1 || h.Active==h.Total))),"进度回读未达到目标。");
            Require(s.nativeSeasonData.TrySaveData(true),"游戏保存未确认。");
            return "已保存并校验。备份："+backup;
        }
        catch(Exception e)
        {
            throw new InvalidOperationException(e.Message.Split('\n')[0]+" 部分进度可能已生效，请刷新核对。备份："+backup);
        }
    }
}
