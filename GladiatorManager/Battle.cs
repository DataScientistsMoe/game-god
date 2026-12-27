using System;
using System.IO;
using BepInEx;
using HarmonyLib;
using UnityEngine;

namespace GameGod.Battle
{
    [BepInPlugin("local.gamegod.battle", "GameGod Battle", "1.3.0")]
    public sealed class BattleMod : BaseUnityPlugin
    {
        private const int Life = 1, Stamina = 2, Lethal = 4, Refund = 8;
        private static int flags;
        private int speed;
        private float nextPoll, previous, applied;
        private string folder;
        private readonly string run = Guid.NewGuid().ToString("N");
        private string ack = "-";
        private Harmony hooks;
        private bool background;

        private static bool Fighting
        {
            get
            {
                var arena = AwarenessManager.instance;
                return arena != null && !Stats.twitchMode && arena.battleIsInAnyProgress &&
                    arena.battleStarted && !arena.battleEnded;
            }
        }

        private void Awake()
        {
            folder = Path.GetFullPath(Path.Combine(Path.GetDirectoryName(Info.Location), "../../GameGodControl"));
            Directory.CreateDirectory(folder);
            // Keep polling while GameGod has focus. The in-game pause remains effective.
            background = Application.runInBackground;
            hooks = new Harmony("local.gamegod.battle");
            try
            {
                hooks.Patch(AccessTools.Method(typeof(SaveGame), nameof(SaveGame.LoseGold)), postfix: new HarmonyMethod(typeof(BattleMod),nameof(ReturnGold)));
                hooks.Patch(AccessTools.Method(typeof(Unit), nameof(Unit.LoseHealth)), prefix: new HarmonyMethod(typeof(BattleMod),nameof(OnHit)));
                hooks.Patch(AccessTools.Method(typeof(Unit), nameof(Unit.LoseStamina)), prefix: new HarmonyMethod(typeof(BattleMod),nameof(OnSpend)));
                hooks.Patch(AccessTools.Method(typeof(Unit), "StaminaHandler"), postfix: new HarmonyMethod(typeof(BattleMod),nameof(Refill)));
                Application.runInBackground = true;
            }
            catch (Exception e) { Logger.LogError(e); hooks.UnpatchSelf(); enabled = false; }
        }

        // Preserve the game's checks and expense statistics. A refund is not new income.
        private static void ReturnGold(int __0)
        {
            if ((flags & Refund) != 0 && __0 > 0 && !Stats.twitchMode && SaveGame.gold <= int.MaxValue - __0)
                SaveGame.gold += __0;
        }

        private static bool OnHit(Unit __instance, ref float __0, ref float __result)
        {
            if (flags == 0 || __0 <= 0 || !Fighting || __instance.dead) return true;
            if (__instance.isEnemy)
            {
                if ((flags & Lethal) != 0 && __instance.health > 0)
                    __0 = Math.Max(__0, __instance.health + 1);
                return true;
            }
            if ((flags & Life) == 0) return true;
            __result = 0;
            return false;
        }

        private static bool OnSpend(Unit __instance, float __0)
        {
            return (flags & Stamina) == 0 || __0 <= 0 || __instance.isEnemy || !Fighting;
        }

        private static void Refill(Unit __instance)
        {
            if ((flags & Stamina) != 0 && !__instance.isEnemy && !__instance.dead && Fighting &&
                __instance.stamina < __instance.staminaMax)
                __instance.stamina = __instance.staminaMax;
        }

        private void LateUpdate()
        {
            bool active = Fighting;
            if (Time.unscaledTime >= nextPoll)
            {
                nextPoll = Time.unscaledTime + .25f;
                try { Poll(active); }
                catch (Exception e) { Logger.LogWarning(e.Message); }
            }
            if (!active || speed == 0 || Time.timeScale <= 0 || Stats.gamePausedByTimeScale || Stats.gamePausedInMenu)
            {
                RestoreSpeed();
                return;
            }
            if (applied == 0 || Time.timeScale != applied) previous = Time.timeScale;
            Time.timeScale = applied = speed;
        }

        private void RestoreSpeed()
        {
            if (applied > 0 && Time.timeScale == applied) Time.timeScale = previous;
            applied = 0;
        }

        private void OnDestroy()
        {
            RestoreSpeed();
            Application.runInBackground = background;
            flags = 0;
            hooks?.UnpatchSelf();
        }

        private void Poll(bool active)
        {
            string request = Path.Combine(folder,"request");
            if (File.Exists(request))
            {
                var spec = File.ReadAllText(request).Trim().Split('|');
                File.Delete(request);
                if (spec.Length == 5 && spec[0] == run && System.Text.RegularExpressions.Regex.IsMatch(spec[1],"^[0-9a-f]{32}$") &&
                    long.TryParse(spec[2],out var deadline) && deadline > (DateTime.UtcNow.Ticks - 621355968000000000L) / 10000 &&
                    int.TryParse(spec[3],out var mask) && mask >= 0 && mask <= 15 &&
                    int.TryParse(spec[4],out var scale) && (scale == 0 || scale == 1 || scale == 2 || scale == 4 || scale == 9))
                {
                    ack = spec[1];
                    flags = mask;
                    speed = scale;
                }
            }
            var status = Path.Combine(folder,"status");
            File.WriteAllText(status+".tmp", run+"|"+ack+"|"+flags+"|"+speed+"|"+(active?"1":"0"));
            if (File.Exists(status)) File.Replace(status+".tmp",status,null);
            else File.Move(status+".tmp",status);
        }
    }
}
