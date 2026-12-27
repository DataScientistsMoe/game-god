using System.Linq;
using TH20;

namespace GameGod.Hospital
{
    internal sealed partial class HospitalMod
    {
        private static readonly string[] AssistIds = { "energy", "morale", "health", "mood", "meals", "toilet", "hygiene", "cure", "diagnosis", "maintenance", "upgrade" };
        private string[] activeAssists = new string[0];
        private string assistSave;

        private static void Fill(AttributeFloat value)
        {
            if (value != null && value.Value() < 100f) value.SetValue(100f, true);
        }

        private static void ClearNeed(AttributeFloat value)
        {
            if (value != null && value.Value() > 0f) value.SetValue(0f, true);
        }

        private void Comfort(Character person)
        {
            var attributes = person.GetCharacterAttributes();
            if (attributes == null) return;
            if (activeAssists.Contains("hygiene")) Fill(attributes.GetAttribute(CharacterAttributes.Type.Hygiene));
            if (activeAssists.Contains("meals"))
            {
                ClearNeed(attributes.GetAttribute(CharacterAttributes.Type.Hunger));
                ClearNeed(attributes.GetAttribute(CharacterAttributes.Type.Thirst));
            }
            if (activeAssists.Contains("toilet")) ClearNeed(attributes.GetAttribute(CharacterAttributes.Type.Toilet));
        }

        private void Maintain(Level level)
        {
            if (level.CharacterManager == null) return;
            // MaintenanceLevel is wear. The game's own repair operation subtracts from it.
            if (activeAssists.Contains("maintenance"))
                foreach (var room in OpenRooms(level).ToArray())
                    if (room.FloorPlan?.Items != null)
                        foreach (var item in room.FloorPlan.Items.ToArray())
                            if (item != null && item.Level == level) ClearNeed(item.MaintenanceLevel);
            // Attribute callbacks may change the active lists.
            foreach (var staff in Employees(level).ToArray())
            {
                if (staff.HasBeenFired() || staff.HasResigned() ||
                    staff.ReasonForLeaving != Character.ReasonForLeavingHospital.None) continue;
                if (activeAssists.Contains("energy")) Fill(staff.Energy);
                if (activeAssists.Contains("morale")) Fill(staff.Happiness);
                Comfort(staff);
            }
            foreach (var patient in level.CharacterManager.Patients.ToArray())
            {
                if (patient == null || patient.Level != level || patient.IsLeavingHospital() ||
                    patient.IsDying(false) || patient.Health == null || patient.Health.Value() <= 0f) continue;
                if (activeAssists.Contains("health")) Fill(patient.Health);
                if (activeAssists.Contains("mood")) Fill(patient.Happiness);
                Comfort(patient);
            }
        }
    }
}
