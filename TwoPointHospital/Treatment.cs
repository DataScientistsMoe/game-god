using System;
using System.Linq;
using HarmonyLib;
using TH20;

namespace GameGod.Hospital
{
    internal sealed partial class HospitalMod
    {
        private static HospitalMod owner;
        private Harmony treatmentHooks;
        private void InstallHooks()
        {
            treatmentHooks = new Harmony("local.gamegod.hospital");
            try
            {
                treatmentHooks.Patch(AccessTools.Method(typeof(GameAlgorithms),"CalculateTreatmentOutcome"),
                    postfix: new HarmonyMethod(typeof(HospitalMod), nameof(Cure)));
                treatmentHooks.Patch(AccessTools.Method(typeof(Patient),"ReceiveDiagnosis"),
                    prefix: new HarmonyMethod(typeof(HospitalMod), nameof(Diagnose)));
                treatmentHooks.Patch(AccessTools.Method(typeof(RoomItemUpgradeComponent),"UpgradeItem"),
                    prefix: new HarmonyMethod(typeof(HospitalMod), nameof(FinishUpgrade)));
                owner = this;
            }
            catch (Exception error)
            {
                treatmentHooks.UnpatchSelf();
                Logger.LogError(error);
            }
        }

        private void OnDestroy()
        {
            owner = null;
            treatmentHooks?.UnpatchSelf();
        }

        private static bool EnabledFor(Level level, string id) =>
            owner != null && level != null && ReferenceEquals(owner.lastLevel, level) &&
            owner.activeAssists.Contains(id) && owner.assistSave != "" &&
            !level.GameTime.IsPausedByUser && !level.GameTime.IsPausedByMenu;

        private static void Cure(Patient __0, ref Treatment.Outcome __result)
        {
            if (__0 != null && EnabledFor(__0.Level,"cure")) __result = Treatment.Outcome.Cured;
        }

        private static void Diagnose(Patient __instance, ref float __2)
        {
            if (EnabledFor(__instance.Level,"diagnosis")) __2 = 100f;
        }

        // Finish via UpgradeItem's normal completion path, including events and job cleanup.
        private static void FinishUpgrade(RoomItemUpgradeComponent __instance, RoomItem __0)
        {
            if (__0 != null && EnabledFor(__0.Level,"upgrade") &&
                __0.Definition.GetNextUpgrade(__0.UpgradeLevel) != null)
                __instance.Progress = 1f;
        }
    }
}
