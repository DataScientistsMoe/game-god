using System;
using System.Linq;
using StardewModdingAPI;
using StardewValley;
using StardewValley.TerrainFeatures;

namespace GameGod.Farm;

internal sealed partial class FarmMod
{
    private string[] assists = Array.Empty<string>();

    private void ResetAssists()
    {
        Phase(null);
        assists = Array.Empty<string>();
        epoch++;
    }

    private void Maintain(bool oncePerSecond)
    {
        if (!Context.IsWorldReady || Game1.game1.IsSaving) return;
        if (!Context.IsMainPlayer || Context.IsMultiplayer || Context.IsSplitScreen ||
            Game1.version != "1.6.15" || Game1.getAllFarmers().Skip(1).Any())
        {
            ResetAssists();
            return;
        }
        var p = Game1.player;
        if (Game1.eventUp || Game1.currentMinigame != null || p.health <= 0) { Phase(null); return; }
        WorkshopTools(p,oncePerSecond);
        if (assists.Contains("fishing")) Fish(p);
        if (!Context.IsPlayerFree) return;
        if (oncePerSecond && assists.Contains("animals")) Care(p);
        if (oncePerSecond && assists.Contains("machines")) Machines();
        MaintainFarmer(p);
        if (!oncePerSecond || !assists.Contains("water")) return;
        foreach (var feature in Game1.getFarm().terrainFeatures.Values)
            if (feature is HoeDirt soil) Water(soil);
    }

    private static void Water(HoeDirt soil)
    {
        if (soil.crop != null && !soil.crop.dead.Value && soil.state.Value == 0)
            soil.state.Value = HoeDirt.watered;
    }

    private void MaintainFarmer(Farmer p)
    {
        if (assists.Contains("health") && p.health < p.maxHealth) p.health = p.maxHealth;
        if (assists.Contains("stamina") && p.Stamina < p.MaxStamina) p.Stamina = p.MaxStamina;
        // Stop only the natural ten-minute tick. Scripted time advances and sleep still work.
        if (assists.Contains("clock") && Game1.gameTimeInterval > 0) Game1.gameTimeInterval = 0;
    }
}
