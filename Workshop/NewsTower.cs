using System;
using System.Linq;
using System.Collections.Generic;
using UnityEngine;
using Employees;
using AreaMaps;
using Hiring;
using Reportables;
using Inventory;
using Duration_Modifiers;
using _Game.Build_System.Unlocking;
using _Game.Interactables.Stations.Chain;

public sealed class NewsMod : MonoBehaviour
{
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    public static void Load() {
        var host=new GameObject("GameGod News Tower");
        DontDestroyOnLoad(host);
        host.AddComponent<NewsMod>();
    }
    readonly NewsSession session=new NewsSession();
    void OnDestroy() => session.Stop();
    void Update() {
        try { session.Run(); }
        catch(Exception e) { Debug.LogException(e); session.Stop(); }
    }
}

internal sealed class NewsSession : Channel,IConcentrationClamper,IStoryFileDurationModifier
{
    TowerStats stats;
    readonly HashSet<BarStatHandler> focused=new HashSet<BarStatHandler>();
    readonly HashSet<FileDurationModifiers> stories=new HashSet<FileDurationModifiers>();
    readonly Dictionary<(Employee,Skills.SkillData),long> experience=new Dictionary<(Employee,Skills.SkillData),long>();
    readonly Dictionary<InteractionProcess,float> work=new Dictionary<InteractionProcess,float>();
    public event Action DurationModifierChanged {add{} remove{}}
    public void Modify(ref TowerTimeDuration value) {
        if(active.Has("instant")) value=TowerTimeDuration.FromRealSeconds(.01f);
        else if(active.Has("newsTime")) value=value*(active.Get("newsTime")/100f);
    }
    public void ClampConcentration(ref float value) { if(active.Has("focus")) value=1f; }
    bool adjusting;
    void Money(Tower_Stats.BasePlayerStatData data,double balance,double previous) {
        if(adjusting || !stats || data!=stats.MoneyData) return;
        double diff=balance-previous;
        double extra=diff>0?diff*Math.Max(0,active.Get("income")-1):active.Has("cash")?-diff:0;
        if(extra<=0) return;
        adjusting=true;
        try {stats.AddMoney((float)Math.Min(extra,99999999),true);}
        finally{adjusting=false;}
    }
    protected override string[] Actions => new[]{"money","subscribers","influence","build","map","upgrades","train"};
    protected override string Stats() => $"money={(long)stats.Money},influence={(long)stats.Influence},subscribers={(long)stats.GetAmount(stats.StatInstances.subscribers)}";
    static T[] All<T>() where T:UnityEngine.Object => UnityEngine.Object.FindObjectsOfType<T>();
    public void Stop() {
        active.Clear();
        TowerStats.CurrentStatChanged-=Money;
        foreach(var h in focused) if(h) h.RemoveConcentrationClamper(this);
        focused.Clear();
        foreach(var file in stories) file.UnregisterDurationModifier(this);
        stories.Clear();
        experience.Clear();
        work.Clear();
    }
    protected override void Reset() => Stop();
    protected override void Apply(Settings v)
    {
        var map=AreaMapRoot.Instance;
        var build=BuildUnlockManager.Instance;
        if(((v.Has("map")||v.Has("upgrades"))&&!map) || (v.Has("build")&&!build))
            throw new InvalidOperationException("loading");
        var employees=All<Employee>().Where(e=>e.IsInitialized && !e.IsRemoved && e.SkillHandler).ToArray();
        if(v.Has("train") && employees.Length==0) throw new InvalidOperationException("loading");
        Stop();
        if(v.Has("money")) stats.SetMoney(v.Get("money"));
        if(v.Has("influence")) stats.SetInfluence(v.Get("influence"));
        if(v.Has("subscribers")) {
            // This stat is accumulated even through Set. Apply only the difference.
            var type=stats.StatInstances.subscribers;
            int target=v.Get("subscribers");
            var delta=target-stats.GetAmount(type);
            if(delta!=0) stats.Set(type,delta,true);
            if(Math.Abs(stats.GetAmount(type)-target)>=1) throw new InvalidOperationException("failed");
        }
        if(v.Has("map")) map.TowerCheatsOnUnlockAll();
        if(v.Has("upgrades")) map.TowerCheatsOnUnlockAllUpgrades();
        if(v.Has("build")) foreach(var data in Resources.FindObjectsOfTypeAll<BuildableBaseData>())
            if(data && !data.HiddenFromDrawerAndIgnoreUnlocks && !build.IsUnlocked(data)) build.Unlock(data);
        if(v.Has("train")) foreach(var e in employees) Train(e,true);
        if(v.Has("cash")||v.Has("income")) TowerStats.CurrentStatChanged+=Money;
    }
    void Train(Employee e,bool max){
        var skills=e.SkillHandler;
        foreach(var skill in skills.SupportedSkills.ToArray()) {
            if(!skill || !skills.HasSkill(skill) || !skills.TryGetXp(skill,out long xp)) continue;
            long remaining=skill.LevelTicks*Persons.Skill.MaxRawLevel-xp;
            long add=max?remaining:0;
            if(!max && experience.TryGetValue((e,skill),out long before) && xp>before)
                add=Math.Min(remaining,(xp-before)*(active.Get("xp")-1));
            if(add>0) skills.AddSkill(new SkillLog(skill,add));
            if(!max && skills.TryGetXp(skill,out long now)) experience[(e,skill)]=now;
        }
    }

    public void Run()
    {
        stats=TowerStats.Instance;
        if(!Pump(stats && stats.StatSet!=null ? stats : null) || !stats || active.Count==0) return;
        if(active.Has("reroll") && ApplicantRoller.Instance && ApplicantRoller.Instance.RerollsLeft<1)
            ApplicantRoller.Instance.OnRerollCheat();
        if(active.Has("focus") || active.Has("xp") || active.Has("comfort") || active.Has("food") || active.Has("toilet"))
            foreach(var e in All<Employee>()) {
                if(!e.IsInitialized || e.IsRemoved || !e.BarStatHandler) continue;
                var h=e.BarStatHandler;
                if(active.Has("xp") && e.SkillHandler) Train(e,false);
                if(active.Has("focus") && focused.Add(h)) h.RegisterConcentrationClamper(this);
                foreach(var stat in h.BarStats) {
                    var name=stat.BaseData.name.ToLowerInvariant();
                    if((active.Has("comfort") && name.Contains("comfort")) ||
                       (active.Has("food") && (name.Contains("food") || name.Contains("hunger") || name.Contains("nutrition"))) ||
                       (active.Has("toilet") && (name.Contains("toilet") || name.Contains("bladder"))))
                        h.SetValue(stat.BaseData,1f);
                }
            }
        if(active.Has("items")) foreach(var slot in All<StorageItemSlot>()) {
            if(slot.ItemInstanceCount<=0) continue;
            var item=slot.PeekFirstItem();
            if(item!=null && !item.IsReserved && item.ChainTracker==null && item.MaxStackSize>item.StackSize)
                item.StackSize=item.MaxStackSize;
        }
        if(active.Has("durability")) foreach(var machine in All<DurabilityProvider>()) machine.TargetDurability=1;
        if(active.Has("lit")) foreach(var light in All<LightDepender>()) if(!light.IsDarknessDepender) light.OnEvaluated(true);
        if(active.Has("speed")) foreach(var job in All<InteractionProcess>()) {
            if(!job.IsProgressing) {work.Remove(job);continue;}
            if(work.TryGetValue(job,out var before) && job.Progress>before && job.Progress<1f)
                job.SetProgressNonInvoke(Math.Min(.9999f,job.Progress+(job.Progress-before)*(active.Get("speed")-1)));
            work[job]=job.Progress;
        }
        var live=GlobalNews.LiveReportableManager.Instance;
        if((active.Has("instant")||active.Has("newsTime")) && live) {
            var files=new HashSet<FileDurationModifiers>(live.GetNewsItems()
                .SelectMany(x=>x.GetComponentsInChildren<NewsItemStoryFile>(true))
                .Select(x=>x.FileDurationModifiers).Where(x=>x!=null));
            foreach(var old in stories.Except(files).ToArray()){old.UnregisterDurationModifier(this);stories.Remove(old);}
            foreach(var file in files) if(stories.Add(file)) file.RegisterDurationModifier(this);
        }
    }
}
