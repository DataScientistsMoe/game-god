using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using TH20;

namespace GameGod.Hospital
{
    internal sealed partial class HospitalMod
    {
        [Serializable] internal sealed class ProgressRow
        {
            public string id, kind, name, detail, blocked;
            public int current, max;
        }

        // Rebuild bindings from the active level. Never deserialize token objects or
        // target ranks from the client. IDs with multiple definitions are excluded.
        private sealed class Binding
        {
            public ProgressRow row;
            public ISilverUnlockable[] missing;
            public Staff member;
        }

        private static readonly FieldInfo careerDirty = typeof(Metagame).GetField(
            "_hasUnsavedChangesMediumImportance", BindingFlags.NonPublic | BindingFlags.Instance);

        private static IEnumerable<Binding> ProgressBindings(App app, Level level)
        {
            foreach (var s in Employees(level))
            {
                var ranks = s.Definition._rank;
                if (ranks == null || ranks.Length == 0 || s.Rank < 0 || s.Rank >= ranks.Length) continue;
                int max = Math.Min(5, ranks.Length); // SetRank accepts zero-based 0..4.
                if (ranks[max - 1] == null || s.Rank >= max || s.IsRoboJanitor()) continue;
                yield return new Binding {
                    member = s,
                    row = new ProgressRow {
                        id = "rank/" + StaffId(s), kind = "rank", name = Plain(s.Name),
                        current = s.Rank + 1, max = max,
                        detail = RoleName(s.Definition._type) + " · #" + StaffId(s),
                        blocked = s.IsReadyForPromotion || s.HasMaxXP ? "请先在游戏中处理晋升" :
                            s.XP == null || s.NavPath == null ? "员工尚未就绪" : StaffLock(s)
                    }
                };
            }
            if (!(app.GameMode is GameModeCareer) || level.IsSandbox() || careerDirty == null) yield break;
            var meta = level.Metagame;
            var exclude = level.Config.GetLevelRoomBlacklist();
            var allowed = level.Config.GetLevelRoomWhitelist();
            var rooms = meta.RoomDatabase.Instance.Rooms.Where(r => r != null && r.Instance != null)
                .Select(r => r.Instance).Where(r =>
                    r._type != RoomDefinition.Type.Invalid && !r.IsHospitalOrBay && !r.IsHospitalUnbuilt && !r.IsNoDataRoom &&
                    (r.DlcPackRequired == null || (r.DlcPackRequired.Instance != null &&
                        app.DLCManager.IsDLCInstalled(r.DlcPackRequired.Instance))) &&
                    (!r.MustBeWhiteListed || (allowed != null && allowed.ContainsRoom(r))) &&
                    (exclude == null || !exclude.ContainsRoom(r))).Distinct().ToArray();
            foreach (var room in rooms)
            {
                var name = Plain(room.GetLocalisedName());
                if (name.Length == 0) continue;
                bool open = meta.HasUnlocked(room);
                yield return new Binding {
                    missing = open ? new ISilverUnlockable[0] : new ISilverUnlockable[] {room},
                    row = new ProgressRow {
                        id = "room/" + room._type, kind = "room", name = name, current = open ? 1 : 0, max = 1,
                        detail = "建造许可", blocked = ""
                    }
                };
            }
            foreach (var reference in meta.RoomItemDatabase.Instance.RoomItems)
            {
                var item = reference?.Instance;
                if (item?.Upgrades == null || item.Upgrades.Length == 0 ||
                    item.Upgrades.Any(u => u == null || u.Instance == null) ||
                    (item.DlcPackRequired != null && (item.DlcPackRequired.Instance == null ||
                     !app.DLCManager.IsDLCInstalled(item.DlcPackRequired.Instance))) ||
                    item.IsExcludedFromGameMode(level) || meta.IsBlacklisted(item) || !meta.IsWhitelisted(item)) continue;
                var locations = item.CanBePlacedInRoomTypes;
                // Core treatment machines are associated via the room's required
                // equipment list even when no optional placement types are set.
                var names = rooms.Where(r => r.IsRequiredItem(item) || r.RequiresWorkingItem(item) ||
                        (locations != null && locations.Contains(r._type)))
                    .Select(r => Plain(r.GetLocalisedName())).ToArray();
                if (names.Length == 0) continue;
                var upgrades = item.Upgrades.Select(u => u.Instance).Distinct().ToArray();
                var missing = upgrades.Where(u => !meta.HasUnlocked(u)).ToArray();
                var name = Plain(item.GetLocalisedName(0));
                if (name.Length == 0 || upgrades.Length != item.Upgrades.Length) continue;
                yield return new Binding {
                    missing = missing,
                    row = new ProgressRow {
                        // ItemType is shared by all machines. Bind each upgrade chain to its item GUID.
                        id = "machine/" + item.GUID.ToString("N"), kind = "machine", name = name, detail = string.Join("、", names),
                        current = 1 + upgrades.Length - missing.Length, max = 1 + upgrades.Length, blocked = ""
                    }
                };
            }
        }

        private static Binding[] ProgressCatalog(App app, Level level) =>
            ProgressBindings(app, level).GroupBy(b => b.row.id).Where(g => g.Count() == 1)
                .Select(g => g.First()).OrderBy(b => b.row.id, StringComparer.Ordinal).ToArray();

        private ProgressRow[] ProgressRows(App app, Level level)
        {
            try { return ProgressCatalog(app, level).Select(b => b.row).ToArray(); }
            catch (Exception e)
            {
                // Incomplete modded definitions must not disable the staff and finance editors.
                Logger.LogWarning(e);
                return new ProgressRow[0];
            }
        }

        private static Action PrepareProgress(App app, Level level, string[] ids, Stack<Action> undo)
        {
            Require(ids != null && ids.Length <= 128 && ids.Distinct().Count() == ids.Length,
                "进度清单重复或超过 128 项。");
            if (ids.Length == 0) return () => {};
            var catalog = ProgressCatalog(app, level).ToDictionary(b => b.row.id);
            var selected = ids.Select(id => {
                Require(id != null && catalog.ContainsKey(id), "进度项目已变化，请刷新。");
                var b = catalog[id];
                Require(b.row.current < b.row.max && b.row.blocked == "", b.row.name + " 已达上限或当前不可操作。");
                return b;
            }).ToArray();
            return () => {
                var meta = level.Metagame;
                var missing = selected.Where(b => b.missing != null).SelectMany(b => b.missing)
                    .Select(x => x.SilverUnlockToken).Distinct().ToArray();
                if (missing.Length != 0)
                {
                    // UnlockItem also emits story events and may advance unrelated
                    // objectives. Stage only the game's native tokens and save flag.
                    var tokens = meta.SilverUnlockables;
                    var count = tokens.Count;
                    var dirty = careerDirty.GetValue(meta);
                    undo.Push(() => {
                        tokens.RemoveRange(count, tokens.Count - count);
                        careerDirty.SetValue(meta, dirty);
                    });
                    tokens.AddRange(missing);
                    careerDirty.SetValue(meta, true);
                }
                foreach (var b in selected.Where(b => b.member != null))
                {
                    var s = b.member;
                    int rank = s.Rank;
                    float xp = s.XP.Value();
                    undo.Push(() => {
                        s.SetRank(rank);
                        s.XP.SetValue(xp, false);
                    });
                    s.SetRank(b.row.max - 1);
                    Require(s.MaxQualifications == b.row.max && s.RankDefinition != null, "员工晋升回读异常。");
                }
            };
        }
    }
}
