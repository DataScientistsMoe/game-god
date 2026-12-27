using System;
using System.Linq;
using System.Collections.Generic;
using Terraria;
using Terraria.ID;
using Terraria.GameContent.Creative;
using Game = Terraria.Main;

internal static class Bootstrap
{
    [STAThread]
    static void Main(string[] args)
    {
        // Resolve the Steam build's embedded managed libraries in place.
        var assembly=typeof(Terraria.Program).Assembly;
        AppDomain.CurrentDomain.AssemblyResolve+=(_,e)=>{
            var name="."+new System.Reflection.AssemblyName(e.Name).Name+".dll";
            var resource=assembly.GetManifestResourceNames().FirstOrDefault(n=>n.StartsWith("Terraria.Libraries.") && n.EndsWith(name,StringComparison.OrdinalIgnoreCase));
            if(resource==null) return null;
            using(var stream=assembly.GetManifestResourceStream(resource))
            using(var bytes=new System.IO.MemoryStream()) {
                stream.CopyTo(bytes);
                return System.Reflection.Assembly.Load(bytes.ToArray());
            }
        };
        // Accessing Main before the official launcher initializes its save path fails on macOS.
        System.Threading.ThreadPool.QueueUserWorkItem(_=>{
            while(!System.Threading.Volatile.Read(ref Terraria.Program.LoadedEverything))
                System.Threading.Thread.Sleep(100);
            SandboxPlayer.Subscribe();
        });
        assembly.EntryPoint.Invoke(null,new object[]{args});
    }
}

internal sealed class SandboxPlayer : Channel
{
    public static void Subscribe()
    {
        var client = new SandboxPlayer();
        Game.OnTickForThirdPartySoftwareOnly += client.Tick;

    }

    Player player;
    protected override string[] Actions => new[]{"max","boost","journey","solar","nebula","stardust","vortex","item","count"};
    protected override string Stats() => $"hp={player.statLife},mp={player.statMana},difficulty={player.difficulty},free={player.inventory.Take(50).Count(i=>i.IsAir)}";
    protected override void Apply(Settings v)
    {
        var p=player;
        if (v.Has("journey") && p.difficulty!=3) throw new InvalidOperationException("journey");
        var slots=Enumerable.Range(0,50).Where(i=>p.inventory[i].IsAir).ToList();
        var planned=new List<Item>();
        void Add(int id,int count=1,bool gear=true)
        {
            if(id<=0 || id>=ItemID.Count || ItemID.Sets.Deprecated[id] || count<1 || count>9999) throw new InvalidOperationException("item");
            if(gear && p.inventory.Take(50).Concat(p.armor).Any(i=>i.type==id && !i.IsAir)) return;
            while(count>0) {
                if(planned.Count==slots.Count) throw new InvalidOperationException("space");
                var item=new Item();
                item.SetDefaults(id);
                if(item.type!=id || item.maxStack<=0 || item.IsAir) throw new InvalidOperationException("item");
                item.stack=Math.Min(count,item.maxStack);
                planned.Add(item);
                count-=item.stack;
            }
        }
        if(v.Has("solar")) { Add(ItemID.Zenith); Add(ItemID.SolarFlareHelmet); Add(ItemID.SolarFlareBreastplate); Add(ItemID.SolarFlareLeggings); }
        if(v.Has("nebula")) { Add(ItemID.LastPrism); Add(ItemID.NebulaHelmet); Add(ItemID.NebulaBreastplate); Add(ItemID.NebulaLeggings); }
        if(v.Has("vortex")) { Add(ItemID.Phantasm); Add(ItemID.VortexHelmet); Add(ItemID.VortexBreastplate); Add(ItemID.VortexLeggings); Add(ItemID.MoonlordArrow,999); }
        if(v.Has("stardust")) { Add(ItemID.StardustDragonStaff); Add(ItemID.StardustHelmet); Add(ItemID.StardustBreastplate); Add(ItemID.StardustLeggings); }
        if(v.Has("item")) Add(v.Get("item"),v.Get("count"),false);
        if(v.Has("journey")) {
            var tracker=p.creativeTracker.ItemSacrifices;
            foreach(var pair in CreativeItemSacrificesCatalog.Instance.SacrificeCountNeededByItemId) {
                int remaining=pair.Value-tracker.GetSacrificeCount(pair.Key);
                if(remaining>0) tracker.RegisterItemSacrifice(pair.Key,remaining,null);
            }
        }
        if(v.Has("max")) { p.statLifeMax=Math.Max(500,p.statLifeMax); p.statManaMax=Math.Max(200,p.statManaMax); }
        if(v.Has("boost")) p.usedAegisCrystal=p.usedAegisFruit=p.usedArcaneCrystal=p.usedGalaxyPearl=p.usedGummyWorm=p.usedAmbrosia=true;
        for(int i=0;i<planned.Count;i++) p.inventory[slots[i]]=planned[i];
    }
    void Tick()
    {
        try {
            var p=Game.gameMenu || Game.netMode!=0 || Game.myPlayer>=255 ? null : Game.LocalPlayer;
            if(p!=null && (!p.active || p.dead || p.ghost || Game.ActivePlayerFileData?.IsCloudSave!=false ||
                Game.ActiveWorldFileData?.IsCloudSave!=false)) p=null;
            player=p;
            bool refresh=Pump(p,p==null?0:Game.worldID);
            if(p==null || Game.gamePaused || active.Count==0) return;
            if(active.Has("health")) { p.statLife=p.statLifeMax2; p.immune=true; p.immuneTime=Math.Max(5,p.immuneTime); }
            if(active.Has("mana")) p.statMana=p.statManaMax2;
            if(active.Has("air")) p.breath=p.breathMax;
            if(active.Has("safe")) p.noFallDmg=p.lavaImmune=true;
            if(active.Has("scout")) p.findTreasure=p.dangerSense=p.detectCreature=p.nightVision=true;
            if(active.Has("mine")) p.pickSpeed=Math.Min(.25f,p.pickSpeed);
            if(active.Has("magnet")) p.treasureMagnet=true;
            if(active.Has("steady")) p.noKnockback=p.autoReuseAllWeapons=true;
            if(active.Has("light")) Lighting.AddLight(p.Center,1f,1f,1f);
            if(active.Has("fast")) { p.maxRunSpeed=Math.Max(12,p.maxRunSpeed); p.accRunSpeed=Math.Max(12,p.accRunSpeed); p.runAcceleration=Math.Max(.5f,p.runAcceleration); }
            if(active.Has("jump")) { p.jumpSpeedBoost=Math.Max(6,p.jumpSpeedBoost); p.wingTime=p.wingTimeMax; }
            if(active.Has("ghost")) {
                p.velocity=Microsoft.Xna.Framework.Vector2.Zero;
                p.position.X=Math.Max(48,Math.Min(Game.maxTilesX*16-80,p.position.X+(p.controlRight?6:0)-(p.controlLeft?6:0)));
                p.position.Y=Math.Max(48,Math.Min(Game.maxTilesY*16-100,p.position.Y+(p.controlDown?6:0)-(p.controlUp?6:0)));
                p.fallStart=(int)(p.position.Y/16);
            }
            if(refresh && active.Has("items")) foreach(var i in p.inventory.Take(50))
                if(!i.IsAir && i.maxStack>1 && (i.type<ItemID.CopperCoin || i.type>ItemID.PlatinumCoin)) i.stack=i.maxStack;
            if(active.Has("melee")) p.meleeDamage=Math.Max(p.meleeDamage,active.Get("melee"));
            if(active.Has("magic")) p.magicDamage=Math.Max(p.magicDamage,active.Get("magic"));
            if(active.Has("ranged")) p.rangedDamage=Math.Max(p.rangedDamage,active.Get("ranged"));
            if(active.Has("summon")) p.minionDamage=Math.Max(p.minionDamage,active.Get("summon"));
        } catch(Exception e) { active.Clear(); Console.Error.WriteLine(e); }
    }
}
