using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Runtime.Serialization.Json;
using System.Text;
using BepInEx;
using TH20;
using UnityEngine;

namespace GameGod.Hospital
{
    [BepInPlugin("local.gamegod.hospital", "GameGod Hospital", "1.3.0")]
    internal sealed partial class HospitalMod : BaseUnityPlugin
    {
        [Serializable] internal sealed class Training { public string staff, course; }
        [Serializable] private sealed class Request
        {
            public string id, run, token;
            public long deadline;
            public bool apply, setBalance, setKudosh;
            public int kudosh;
            public int balance;
            public Training[] training;
            public string[] progress, assists;
        }
        [Serializable] private sealed class Snapshot
        {
            public string token, hospital, slot, mode, blocked;
            public int balance, reputation, kudosh;
            public bool treatmentHooks;
            public bool paused;
            public Employee[] staff;
            public Course[] courses;
            public Ward[] wards;
            public ProgressRow[] progress;
            public string[] assists;
        }
        [Serializable] private sealed class Reply
        {
            public string run, save, id, message, error;
            public Snapshot snapshot;
        }

        private readonly FieldInfo appField = typeof(MainScript).GetField("_app", BindingFlags.Instance | BindingFlags.NonPublic);
        private MainScript main;
        private Level lastLevel;
        private string channel, context, run;
        private float nextCheck, nextBeat;
        private bool lastPaused;

        private static void Require(bool condition, string reason)
        {
            if (!condition) throw new InvalidOperationException(reason);
        }

        private void Awake()
        {
            channel = Path.GetFullPath(Path.Combine(Path.GetDirectoryName(Info.Location), "../..", "GameGodControl"));
            Directory.CreateDirectory(channel);
            InstallHooks();
        }

        // Unity JsonUtility can silently omit nested DTOs from BepInEx assemblies.
        private static string Encode<T>(T value)
        {
            using (var stream = new MemoryStream())
            {
                new DataContractJsonSerializer(typeof(T)).WriteObject(stream, value);
                return Encoding.UTF8.GetString(stream.ToArray());
            }
        }

        private void Publish(string name, Reply data)
        {
            var path = Path.Combine(channel, name);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, Encode(data), new UTF8Encoding(false));
            if (File.Exists(path)) File.Replace(tmp, path, null);
            else File.Move(tmp, path);
        }

        // The game can select a different Cloud account or sandbox directory on each launch.
        private static string ActiveSave(App app, Level level)
        {
            var sandbox = app.GameMode is GameModeSandbox;
            var settings = sandbox ? SandboxSaveManager.CurrentSettings : null;
            if (sandbox && settings == null) return "";
            var header = sandbox ? app.SaveSystem.GetSaveForSandbox(settings)
                : app.SaveSystem.GetSaveForLevel(level.UniqueID, false);
            if (header == null || string.IsNullOrEmpty(header.FilePath) || !File.Exists(header.FilePath)) return "";
            var expected = sandbox ? SandboxSaveManager.SavePathForSettings(settings)
                : Path.Combine(SaveSystem.SaveLocation, "Slot" + (app.SaveSystem.CurrentSaveSlot + 1));
            var folder = Path.GetDirectoryName(Path.GetFullPath(header.FilePath));
            var prefix = Path.GetFullPath(Path.Combine(Application.persistentDataPath, "Cloud")) + "/";
            if (!folder.StartsWith(prefix, StringComparison.Ordinal) ||
                folder != Path.GetFullPath(expected).TrimEnd('/') || !File.Exists(Path.Combine(folder, "career.csav"))) return "";
            return folder.Substring(prefix.Length);
        }

        private Snapshot Read(App app, Level level, string save)
        {
            bool paused = level.GameTime.IsPausedByUser;
            var snapshot = new Snapshot {
                hospital = Plain(level.Config.DisplayNameLocalised.Translation),
                slot = save.Length > 0 ? (save.StartsWith("0/") ? "本机 · " : "") +
                    (app.GameMode is GameModeSandbox ? Path.GetFileName(save) : "槽位 " + (app.SaveSystem.CurrentSaveSlot + 1)) : "尚未保存",
                mode = app.GameMode is GameModeSandbox ? "沙盒" : "生涯",
                balance = level.FinanceManager.Balance,
                treatmentHooks = owner == this,
                kudosh = app.GameMode is GameModeCareer ? app.Metagame.TotalSilver() : -1,
                reputation = Mathf.RoundToInt(level.ReputationTracker.OverallReputation * 100),
                paused = paused, assists = activeAssists,
                blocked = save == "" ? "请先在游戏中保存当前医院，然后刷新。" :
                    !paused ? "请在医院内按暂停键，再刷新员工。" :
                    level.GameTime.IsPausedByMenu ? "请关闭游戏菜单，保持医院暂停。" :
                    !app.GameMode.AllowGameToBeSaved() ? "当前阶段不允许保存。" : "",
                staff = StaffRows(level), courses = CourseRows(level), wards = WardRows(level),
                progress = ProgressRows(app, level)
            };
            using (var hash = SHA256.Create())
                snapshot.token = Convert.ToBase64String(hash.ComputeHash(Encoding.UTF8.GetBytes(run + Encode(snapshot))));
            return snapshot;
        }

        private Snapshot Apply(App app, Level level, string save, Request req, Snapshot before)
        {
            Require(string.IsNullOrEmpty(before.blocked), before.blocked);
            Require(before.token == req.token, "医院状态已变化，请刷新并重新核对。");
            Require(!req.setBalance || (req.balance >= 0 && req.balance <= 99999999), "资金超出范围。");
            Require(req.deadline >= DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), "指令已过期，请刷新。");
            if (req.assists != null)
                Require(req.assists.Distinct().Count() == req.assists.Length && req.assists.All(AssistIds.Contains),
                    "局内辅助选项无效。");
            if (!before.treatmentHooks && req.assists != null)
                Require(!req.assists.Any(x => x == "cure" || x == "diagnosis" || x == "upgrade"), "本次启动未能加载诊疗与升级辅助。");
            if (req.setKudosh)
            {
                Require(!req.setBalance && req.training.Length == 0 && (req.progress?.Length ?? 0) == 0 &&
                    req.assists == null && app.GameMode is GameModeCareer, "Kudosh 仅支持在生涯单独提交。");
                Require(before.kudosh >= 0 && req.kudosh > before.kudosh && req.kudosh <= 9999999, "Kudosh 目标无效。");
                int award = req.kudosh - before.kudosh;
                Require(app.Metagame.TotalSilverCumulative() <= int.MaxValue - award, "生涯累计点数将溢出。");
                // AwardSilver also updates cumulative stats and notifies the game. Never retry automatically.
                try
                {
                    app.Metagame.AwardSilver(award);
                    var result = Read(app,level,save);
                    Require(result.kudosh == req.kudosh,"点数回读异常。");
                    return result;
                }
                catch (Exception ex) { throw new InvalidOperationException("Kudosh 可能已到账，请刷新核对，不要重复提交。",ex); }
            }
            var undo = new Stack<Action>();
            var ids = req.progress ?? new string[0];
            Require(ids.All(id => before.progress.Any(p => p.id == id)), "请刷新解锁清单。");
            var progress = PrepareProgress(app, level, ids, undo);
            try
            {
                undo.Push(ApplyTraining(level, req.training));
                progress();
                if (req.setBalance)
                {
                    undo.Push(() => level.FinanceManager.Balance = before.balance);
                    level.FinanceManager.Balance = req.balance;
                }
                if (req.assists != null)
                {
                    var previous = activeAssists;
                    undo.Push(() => activeAssists = previous);
                    activeAssists = req.assists;
                }
                var after = Read(app, level, save);
                Require(after.balance == (req.setBalance ? req.balance : before.balance) &&
                    ids.All(id => after.progress.Any(p => p.id == id && p.current == p.max)) &&
                    req.training.All(t => after.staff.Any(s => s.id == t.staff && s.skills.Contains(t.course))),
                    "回读失败，已撤销。");
                return after;
            }
            catch
            {
                bool failed = false;
                while (undo.Count != 0)
                {
                    try { undo.Pop()(); }
                    catch (Exception e) { failed = true; Logger.LogError(e); }
                }
                Require(!failed, "回滚未完成，请勿存盘，正常退出后恢复备份。");
                throw;
            }
        }

        private void Update()
        {
            float now = Time.realtimeSinceStartup;
            // Invalidate a draft even if a resume / pause occurs between two file polls.
            bool paused = lastLevel?.GameTime?.IsPausedByUser ?? false;
            if (paused != lastPaused)
            {
                lastPaused = paused;
                context = null;
                nextCheck = 0;
            }
            if (now < nextCheck) return;
            nextCheck = now + .08f;
            var path = Path.Combine(channel, "request.json");
            bool pending = File.Exists(path);
            if (!pending && now < nextBeat && context != null) return;
            var reply = new Reply { save = "", message = "", error = "" };
            try
            {
                if (!main) main = FindObjectOfType<MainScript>();
                var app = main ? appField.GetValue(main) as App : null;
                var level = app?.Level;
                bool available = app != null && !app.IsLoading && !app.IsRestoringFromSave && !App.IsQuitting
                    && level?.GameTime != null && level.FinanceManager != null && app.SaveSystem != null
                    && (app.GameMode is GameModeCareer || app.GameMode is GameModeSandbox)
                    && !(app.SaveOverlay != null && app.SaveOverlay.activeSelf);
                if (!ReferenceEquals(level, lastLevel) || app == null || app.IsLoading || app.IsRestoringFromSave)
                    activeAssists = new string[0];
                if (available) reply.save = ActiveSave(app, level);
                else reply.message = "请进入生涯或沙盒医院，等待读档或保存结束。";
                if (available && activeAssists.Length > 0)
                {
                    if (reply.save == "" || reply.save != assistSave) activeAssists = new string[0];
                    else if (!level.GameTime.IsPausedByUser && !level.GameTime.IsPausedByMenu && app.GameMode.AllowGameToBeSaved())
                    {
                        try { Maintain(level); }
                        catch (Exception ex) { activeAssists = new string[0]; Logger.LogError(ex); }
                    }
                }
                string state = available ? level.UniqueID + "/" + reply.save + "/" + level.GameTime.IsPausedByUser : "loading";
                if (context != state || !ReferenceEquals(level, lastLevel))
                {
                    run = Guid.NewGuid().ToString("N");
                    lastLevel = level;
                    lastPaused = level?.GameTime?.IsPausedByUser ?? false;
                    context = state;
                    nextBeat = 0;
                }
                reply.run = run;
                if (now >= nextBeat)
                {
                    nextBeat = now + .75f;
                    Publish("status.json", reply);
                }
                if (!pending) return;
                var claimed = path + ".processing";
                if (File.Exists(claimed)) File.Delete(claimed);
                File.Move(path, claimed);
                Request req;
                using (var stream = File.OpenRead(claimed))
                    req = (Request)new DataContractJsonSerializer(typeof(Request)).ReadObject(stream);
                File.Delete(claimed);
                reply.id = req.id;
                Require(available && req.run == run && req.deadline >= DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                    "当前医院或暂停状态已变化，请刷新。");
                var before = Read(app, level, reply.save);
                reply.snapshot = req.apply ? Apply(app, level, reply.save, req, before) : before;
                if (req.apply && req.assists != null) assistSave = reply.save;
            }
            catch (Exception e)
            {
                Logger.LogError(e);
                reply.error = e is InvalidOperationException ? e.Message : "游戏未能完成操作，请检查医院状态和模组日志。";
                nextCheck = now + 1;
            }
            if (!string.IsNullOrEmpty(reply.id)) Publish("response.json", reply);
        }
    }
}
