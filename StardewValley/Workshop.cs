using System;
using System.Linq;
using HarmonyLib;
using StardewModdingAPI;
using StardewValley;
using StardewValley.Tools;
using StardewValley.Objects;
using StardewValley.TerrainFeatures;

namespace GameGod.Farm;

internal sealed partial class FarmMod
{
    private static FarmMod? instance;
    private static bool Enabled(string id) => instance!=null && instance.assists.Contains(id) &&
        Context.IsWorldReady && Context.IsMainPlayer && !Context.IsMultiplayer && !Context.IsSplitScreen &&
        Game1.version=="1.6.15" && !Game1.game1.IsSaving && !Game1.eventUp && Game1.currentMinigame==null;

    private void InstallTools(IModHelper helper)
    {
        instance=this;
        var harmony=new Harmony(ModManifest.UniqueID);
        void Hook(Type type,string name,string handler,bool after=false)
        {
            var method=new HarmonyMethod(typeof(FarmMod),handler);
            harmony.Patch(AccessTools.Method(type,name),prefix:after?null:method,postfix:after?method:null);
        }
        Hook(typeof(Farmer),nameof(Farmer.getMovementSpeed),nameof(Speed),true);
        Hook(typeof(Tree),nameof(Tree.performToolAction),nameof(Chop));
        Hook(typeof(CraftingRecipe),nameof(CraftingRecipe.doesFarmerHaveIngredientsInInventory),nameof(CanCraft));
        Hook(typeof(CraftingRecipe),nameof(CraftingRecipe.consumeIngredients),nameof(Consume));
        helper.Events.Input.ButtonPressed+=(_,e)=>{
            if(e.Button!=SButton.F7 || !Enabled("chest") || !Context.IsPlayerFree) return;
            var nearest=Game1.currentLocation.Objects.Values.OfType<Chest>()
                .Where(c=>c.playerChest.Value && c.SpecialChestType==Chest.SpecialChestTypes.None)
                .OrderBy(c=>(c.TileLocation-Game1.player.Tile).LengthSquared()).FirstOrDefault();
            if(nearest!=null) { helper.Input.Suppress(e.Button); nearest.ShowMenu(); }
        };
    }
    private static void Speed(Farmer __instance,ref float __result)
    {
        if(Enabled("speed") && __instance==Game1.player && Context.IsPlayerFree && __result>0)
            __result=Math.Min(__result*2,Math.Max(__result,12f));
    }
    private static void Chop(Tree __instance,Tool t)
    {
        if(t is Axe && Enabled("chop") && __instance.growthStage.Value>=5 && __instance.health.Value>1)
            __instance.health.Value=1;
    }
    private static bool CanCraft(CraftingRecipe __instance,ref bool __result)
    {
        if(!Enabled("craft") || __instance.isCookingRecipe) return true;
        __result=true;
        return false;
    }
    private static bool Consume(CraftingRecipe __instance) => __instance.isCookingRecipe || !Enabled("craft");

    private Farmer? phasing;
    private void Phase(Farmer? player)
    {
        if(phasing!=null && phasing!=player) { phasing.ignoreCollisions=false; phasing=null; }
        if(player!=null && !player.ignoreCollisions) { player.ignoreCollisions=true; phasing=player; }
    }
    private void WorkshopTools(Farmer p,bool second)
    {
        if(assists.Contains("bite") && p.CurrentTool is FishingRod rod && rod.isFishing && !rod.isNibbling &&
            !rod.isReeling && !Game1.isFestival() && rod.timeUntilFishingBite>1) rod.timeUntilFishingBite=1;
        Phase(assists.Contains("phase") && Context.IsPlayerFree ? p : null);
        if(!second || !Context.IsPlayerFree) return;
        if(assists.Contains("can") && p.CurrentTool is WateringCan can) can.WaterLeft=can.waterCanMax;
        if(assists.Contains("wallet") && p.Money<1000000) p._money=1000000;
        if(assists.Contains("stack")) foreach(var item in p.Items)
            if(item is StardewValley.Object obj && !obj.questItem.Value && !obj.bigCraftable.Value &&
                obj.Stack>0 && obj.Stack<obj.maximumStackSize()) obj.Stack=obj.maximumStackSize();
        if(assists.Contains("grow")) foreach(var feature in Game1.getFarm().terrainFeatures.Values)
            if(feature is HoeDirt soil && soil.crop!=null && !soil.crop.dead.Value && !soil.readyForHarvest())
                soil.crop.growCompletely();
    }
}
