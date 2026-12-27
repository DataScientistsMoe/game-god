using System;
using System.Collections.Generic;
using System.Linq;
using StardewValley;
using StardewValley.Objects;
using StardewValley.TerrainFeatures;
using StardewValley.Locations;
using StardewValley.Logging;
using Microsoft.Xna.Framework;

namespace GameGod.Farm;

internal sealed partial class FarmMod
{
    private sealed class CommandLog : IGameLogger
    {
        public string Failure="";
        public void Error(string error,Exception? exception=null) => Failure=error;
        public void Warn(string message) => Failure=message;
        public void Info(string message) {}
        public void Debug(string message) {}
        public void Verbose(string message) {}
    }
    // Only fixed game operations defined here. No command text comes from the browser.
    private static void Native(string command)
    {
        var logger=new CommandLog();
        bool handled=Game1.game1.parseDebugInput(command,logger);
        Require(handled && logger.Failure=="",logger.Failure==""?"操作未生效，请检查地点和条件。":logger.Failure);
    }

    private static IEnumerable<Step> QuickSteps(Farmer p)
    {
        var farm=Game1.getFarm();
        bool outside=p.currentLocation==farm;
        bool home=p.currentLocation==Utility.getHomeOfFarmer(p);
        Step One(string id,string name,string detail,Action<int> run,bool ok=true,int max=1) =>
            new(new("action:"+id,"action",name,detail,0,max,ok?"":"请先满足条件再刷新"),run);
        yield return new(new("farmer:casino","farmer","赌场币","补至目标数量",p.clubCoins,Math.Max(p.clubCoins,999999),""),n=>p.clubCoins=n);
        yield return new(new("farmer:luck","farmer","幸运等级","提高基础幸运等级",p.luckLevel.Value,Math.Max(10,p.luckLevel.Value),""),n=>p.luckLevel.Value=n);
        yield return One("invincible","短暂无敌","30 秒内抵挡伤害",_=>{
            p.currentTemporaryInvincibilityDuration=30000;
            p.temporaryInvincibilityTimer=0;
            p.temporarilyInvincible=true;
        });
        yield return One("clearbuffs","清除增益与减益","同时移除食物效果",_=>Native("clearbuffs"));
        yield return One("walnut","获得金色核桃","增加可用数量，不代做收集任务",n=>Game1.netWorldState.Value.GoldenWalnuts+=n,true,130);
        yield return One("backpack","背包扩容","直接扩展到 36 格",_=>p.increaseBackpackSize(36-p.MaxItems),p.MaxItems is 12 or 24);
        yield return One("hat","更换帽子","请先摘下帽子，输入编号 1–40",n=>p.changeHat(n),p.hat.Value==null,40);
        yield return One("hair","更改发色","1 黑 · 2 金 · 3 红 · 4 银 · 5 蓝",n=>p.changeHairColor(
            new[]{Color.Black,Color.Gold,Color.Firebrick,Color.Silver,Color.SteelBlue}[n-1]),true,5);
        yield return One("difficulty","农场利润率","1 至 4 分别为 25%、50%、75%、100%",n=>p.difficultyModifier=n*.25f,true,4);
        yield return One("fillbackpack","填充背包","仅限空背包，使用游戏预设物品",_=>Native("fillbackpack"),p.Items.All(x=>x==null));
        yield return One("fillbin","补充出货箱","加入五种样品，次日结算",_=>Native("fillbin"));
        void Pet(string species) {
            var tile=p.Tile+new Vector2(1,0);
            Require(farm.CanItemBePlacedHere(tile),"请先满足条件再刷新");
            Native($"{species} {(int)tile.X} {(int)tile.Y}");
        }
        yield return One("cat","生成猫咪","主农场空地生成一只猫",_=>Pet("cat"),outside);
        yield return One("dog","生成狗狗","主农场空地生成一只狗",_=>Pet("dog"),outside);
        yield return One("upgradehouse","住宅升一级","先移开家具，已有工程完成后再升级",_=>Native("upgradehouse"),
            outside && p.HouseUpgradeLevel<3 && p.daysUntilHouseUpgrade.Value<0);
        yield return One("renovate","打开房屋翻修","升级住宅后在屋内使用",_=>Native("renovate"),home&&p.HouseUpgradeLevel>=2);
        yield return One("till","开垦空地","在主农场可耕空地开垦",_=>Native("spreaddirt"),outside);
        yield return One("seed","空地播种","仅种空耕地，按季节选防风草、小麦或冬季种子",_=>{
            string seed=Game1.currentSeason switch {"spring"=>"472","winter"=>"498",_=>"483"};
            foreach(var plot in farm.terrainFeatures.Values.OfType<HoeDirt>().ToList())
                if(plot.crop==null) plot.plant(seed,p,false);
        },outside);
        yield return One("until","还原空耕地","保留作物和施肥格",_=>{
            foreach(var pair in farm.terrainFeatures.Pairs.ToList())
                if(pair.Value is HoeDirt d && d.crop==null && String.IsNullOrEmpty(d.fertilizer.Value))
                    farm.terrainFeatures.Remove(pair.Key);
        },outside);
        yield return One("mushroomtrees","蘑菇树林","主农场野树转为蘑菇树",_=>Native("mushroomtrees"),outside);
        yield return One("trees","移除野树","仅移除无采集器的野树，保留果树",_=>{
            foreach(var pair in farm.terrainFeatures.Pairs.ToList())
                if(pair.Value is Tree t && !t.tapped.Value && !farm.Objects.ContainsKey(pair.Key))
                    farm.terrainFeatures.Remove(pair.Key);
        },outside);
        yield return One("cleanup","清理农场","仅移除杂草、碎石和树枝，保留建筑和机器",_=>{
            foreach(var pair in farm.Objects.Pairs.ToList()){
                var o=pair.Value;
                if(!o.bigCraftable.Value && (o.IsWeeds() || o.IsTwig() || o.IsBreakableStone()))
                    farm.Objects.Remove(pair.Key);
            }
        },outside);
        yield return One("addhour","时间前进一小时","夜间接近昏倒时不可用",_=>Native("addhour"),Game1.timeOfDay<2400);
        yield return One("rain","切换降雨","当日天气，避免节日使用",_=>Native("rain"),!Game1.isFestival());
        yield return One("debrisweather","切换大风","切换当日飘叶效果",_=>Native("debrisweather"),!Game1.isFestival());
        yield return One("greenrain","切换绿雨","仅限夏季，可能影响当日事件",_=>Native("greenrain"),Game1.currentSeason=="summer"&&!Game1.isFestival());
        yield return One("train","呼叫火车","在铁路区域使用",_=>Native("train"),p.currentLocation is Railroad);
        yield return One("createdino","召唤喷火龙","仅限矿洞，会攻击玩家",_=>Native("createdino"),p.currentLocation is MineShaft);
        yield return One("sleep","结束今天","在家中操作，会过夜并触发存档",_=>Native("sleep"),home);

        IEnumerable<Step> Stacks(IEnumerable<Item> items,string label,string prefix){
            int index=0;
            foreach(var item in items) {
                index++;
                if(item is not StardewValley.Object o || o.questItem.Value || o.bigCraftable.Value || o.maximumStackSize()<2) continue;
                yield return new(new($"{prefix}:{index}:{o.ItemId}","stack",$"{label} #{index}",o.DisplayName,o.Stack,o.maximumStackSize(),""),n=>o.Stack=n);
            }
        }
        foreach(var step in Stacks(p.Items,"随身背包","pack")) yield return step;
        var chest=p.currentLocation.Objects.Values.OfType<Chest>().Where(c=>c.playerChest.Value && c.SpecialChestType==Chest.SpecialChestTypes.None)
            .OrderBy(c=>(c.TileLocation-p.Tile).LengthSquared()).FirstOrDefault();
        if(chest!=null) foreach(var step in Stacks(chest.GetItemsForPlayer(),"最近箱子",$"chest:{p.currentLocation.NameOrUniqueName}:{chest.TileLocation.X}:{chest.TileLocation.Y}"))
            yield return step;
    }
}
