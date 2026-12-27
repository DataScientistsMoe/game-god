using Microsoft.Xna.Framework;
using StardewValley;
using StardewValley.Menus;
using StardewValley.Tools;
using System;
using System.Collections.Generic;
using System.Linq;

namespace GameGod.Farm;

internal sealed partial class FarmMod
{
    private static void Fish(Farmer player)
    {
        if (player.CurrentTool is not FishingRod rod || Game1.isFestival()) return;
        if (Game1.activeClickableMenu is BobberBar bar)
        {
            if (!bar.fadeIn && !bar.fadeOut) bar.distanceFromCatching = 1.1f;
        }
        else if (Game1.activeClickableMenu == null && rod.isFishing && rod.isNibbling &&
            !rod.hit && !rod.isReeling && !rod.pullingOutOfWater && !rod.fishCaught)
            rod.DoFunction(player.currentLocation, 0, 0, 1, player);
    }

    private static void Care(Farmer p)
    {
        foreach (var animal in Game1.getFarm().getAllFarmAnimals())
        {
            if (animal.home == null) continue;
            if (!animal.wasPet.Value && !animal.wasAutoPet.Value) animal.pet(p, true);
            if (animal.fullness.Value < 255) animal.fullness.Value = 255;
            if (animal.happiness.Value < 255) animal.happiness.Value = 255;
        }
    }

    private static void Machines()
    {
        var farm = Game1.getFarm();
        var locations = new HashSet<GameLocation> { farm, Utility.getHomeOfFarmer(Game1.player) };
        foreach (var b in farm.buildings)
            if (b.GetIndoors() is GameLocation indoors) locations.Add(indoors);
        foreach (var location in locations)
            foreach (var item in location.Objects.Values)
                if (item.bigCraftable.Value && item.MinutesUntilReady > 10 && item.heldObject.Value != null &&
                    !item.readyForHarvest.Value && item.GetMachineData() != null)
                    item.MinutesUntilReady = 10;
    }

    private static IEnumerable<Step> DailySteps(Farmer p)
    {
        foreach (var pair in p.friendshipData.Pairs.OrderBy(x=>x.Key,StringComparer.Ordinal))
        {
            var npc = Game1.getCharacterFromName(pair.Key, true, false);
            if (npc == null || !npc.CanSocialize || !npc.IsVillager || pair.Value.IsDivorced() ||
                (npc.SpeaksDwarvish() && !p.canUnderstandDwarves)) continue;
            int max = Utility.GetMaximumHeartsForCharacter(npc);
            if (max < 1 || max > 14) continue;
            var f = pair.Value;
            int points = f.Points;
            yield return new(new("friend:"+pair.Key,"friend",npc.displayName,$"{points} 点 · 当前关系上限 {max} 心",
                Math.Min(max,Math.Max(0,points/250)),max,""), target =>
            {
                Require(f.Points == points && target <= Utility.GetMaximumHeartsForCharacter(npc), "好感已变化。");
                // A friendship book multiplies changeFriendship rewards. This editor sets an exact target.
                f.Points = target * 250;
                Require(f.Points == target * 250,"好感回读未达到目标。");
            });
        }

        var tomorrow = new WorldDate(Game1.Date);
        tomorrow.TotalDays++;
        foreach (var (weather,name) in new[]{("Sun","晴天"),("Rain","雨天"),("Storm","雷雨"),("Snow","雪天"),("Wind","大风")})
        {
            bool winter = tomorrow.Season == Season.Winter;
            if (weather == "Snow" ? !winter : winter && weather != "Sun") continue;
            bool fixedDay = Game1.getWeatherModificationsForDate(tomorrow,weather) != weather ||
                Game1.weatherForTomorrow is "Festival" or "Wedding" or "GreenRain";
            yield return new(new("weather:"+weather,"weather",name,"次日 · 鹈鹕镇与主农场",
                Game1.weatherForTomorrow == weather ? 1 : 0,1,fixedDay ? "明天有固定天气或活动" : ""), _ =>
            {
                var world = Game1.netWorldState.Value;
                world.GetWeatherForLocation("Default").WeatherForTomorrow = weather;
                world.WeatherForTomorrow = weather;
                Game1.weatherForTomorrow = weather;
                Require(world.GetWeatherForLocation("Default").WeatherForTomorrow == weather, "天气回读异常。");
            });
        }

        foreach (var (id,label,x,y) in new[]{("FarmHouse","回家",0,0),("Town","鹈鹕镇",43,57),
            ("Beach","海滩",20,4),("BusStop","巴士站",12,24),("Mountain","山区",31,20),("Forest","森林",67,6)})
            yield return new(new("warp:"+id,"warp",label,"自动检查落脚点",0,1,""),_ => Travel(p,id,x,y));
    }

    private static void Travel(Farmer player,string id,int x,int y)
    {
        Require(!Game1.isFestival() && !Game1.eventUp && !Game1.fadeToBlack && player.mount == null &&
            !player.UsingTool && Game1.currentMinigame == null && player.CanMove,"请先下马、放下工具并退出活动。");
        GameLocation location;
        if (id == "FarmHouse")
        {
            var house = Utility.getHomeOfFarmer(player);
            location = house;
            var entry = house.getEntryLocation();
            x = entry.X;
            y = entry.Y;
        }
        else location = Game1.getLocationFromName(id);
        Require(location != null && location.Map != null,"目标地图暂不可用。");
        for (int r=0; r<=4; r++)
            for (int dx=-r; dx<=r; dx++)
                for (int dy=-r; dy<=r; dy++)
                {
                    if (Math.Max(Math.Abs(dx),Math.Abs(dy)) != r) continue;
                    var pos = new Vector2(x+dx,y+dy);
                    if (!location!.isTileOnMap(pos) || !location.isTilePassable(pos) ||
                        !location.CanItemBePlacedHere(pos) || location.warps.Any(w=>w.X==x+dx && w.Y==y+dy)) continue;
                    Game1.warpFarmer(location.NameOrUniqueName,x+dx,y+dy,2);
                    return;
                }
        throw new InvalidOperationException("没有找到可通行的落脚点，请换个地点。");
    }
}
