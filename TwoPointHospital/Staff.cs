using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using TH20;
using Role = TH20.StaffDefinition.Type;

namespace GameGod.Hospital
{
    internal sealed partial class HospitalMod
    {
        [Serializable]
        internal sealed class Employee
        {
            public string id, name, role, department, status, blocked;
            public int rank, free, capacity;
            public string[] skills, eligible;
        }

        [Serializable]
        internal sealed class Course
        {
            public string id, name, effect, locked;
            public string[] roles, requires;
        }

        [Serializable]
        internal sealed class Ward
        {
            public string type, name, course;
            public string[] roles;
            public int count;
        }

        private static readonly Role[] StaffRoles = { Role.Doctor, Role.Nurse, Role.Assistant, Role.Janitor };

        private static string RoleName(Role role)
        {
            switch (role)
            {
                case Role.Doctor: return "医生";
                case Role.Nurse: return "护士";
                case Role.Assistant: return "助理";
                case Role.Janitor: return "勤杂工";
                default: return "其他";
            }
        }

        private static string Plain(string text) => Regex.Replace(text ?? "", "<[^>]*>", "").Trim();
        private static string StaffId(Staff member) => member.ID.ToString(CultureInfo.InvariantCulture);
        private static string CourseId(QualificationDefinition q) => q?.NameLocalised.Term ?? "";
        private static IEnumerable<Staff> Employees(Level level) =>
            level.CharacterManager.StaffMembers.Where(s => s != null && s.Definition != null && s.Level == level);

        // Use the same source as TrainingMenu.CalculateAvailableCourses. A course
        // already on an employee can remain visible after an unlock change, but
        // that alone must never make it available for another employee.
        private static IEnumerable<IGrouping<string, QualificationDefinition>> Catalog(Level level) =>
            level.JobApplicantManager.Qualifications.List.Keys
                .Concat(Employees(level).SelectMany(s => s.Qualifications).Select(slot => slot?.Definition))
                .Concat(OpenRooms(level).SelectMany(r => r.StaffJobs).Select(job => job?.QualificationInstance))
                .Where(q => !string.IsNullOrEmpty(CourseId(q))).Distinct().GroupBy(CourseId);

        private static IEnumerable<QualificationDefinition> Offered(Level level) =>
            Catalog(level).Where(group => group.Count() == 1).Select(group => group.First())
                .Where(q => level.JobApplicantManager.Qualifications.List.ContainsKey(q));

        private static bool Supports(QualificationDefinition q, Role role) =>
            (q.StaffType == Role.None || q.StaffType == role) &&
            (q.AdditionalStaffTypes == null || q.AdditionalStaffTypes.Length == 0 || q.AdditionalStaffTypes.Contains(role));

        private static QualificationDefinition[] Prerequisites(QualificationDefinition q) =>
            q.RequiredQualifications == null ? new QualificationDefinition[0] :
            q.RequiredQualifications.Where(x => x != null && x.Instance != null).Select(x => x.Instance).ToArray();

        private static string CourseLock(Level level, QualificationDefinition q, Role[] roles)
        {
            if (roles.Length == 0) return "本院没有适用岗位";
            // Isolate the level's own research, room and illness gates. The
            // temporary list is never attached to a member or sent to the game.
            var assumed = Prerequisites(q).Select(p => new QualificationSlot(p, true)).ToList();
            if (q.RequiredResearchProject != null && q.RequiredResearchProject.Instance != null &&
                !level.Metagame.HasCompletedResearchProject(q.RequiredResearchProject.Instance))
                return "需要完成前置研究";
            if (q.RequiredRoomUnlocked != null && q.RequiredRoomUnlocked.Instance != null &&
                !level.Metagame.HasUnlocked(q.RequiredRoomUnlocked.Instance))
                return "未解锁" + Plain(q.RequiredRoomUnlocked.Instance.GetLocalisedName());
            return roles.Any(r => q.ValidForExcludeIncomplete(r, assumed.Count + 1, assumed, level.Metagame, level))
                ? "" : "本院科室或病种条件未满足";
        }

        private Course[] CourseRows(Level level)
        {
            var offered = level.JobApplicantManager.Qualifications.List;
            return Catalog(level).OrderBy(g => g.Key, StringComparer.Ordinal).Select(g =>
            {
                var q = g.First();
                var roles = StaffRoles.Where(role => Supports(q, role)).ToArray();
                string locked = g.Count() != 1 ? "课程标识重复，已停用" :
                    !offered.ContainsKey(q) ? "当前医院未开设此课程" : CourseLock(level, q, roles);
                return new Course
                {
                    id = g.Key, name = Plain(q.NameLocalised.Translation), effect = Plain(q.GetTooltipText()),
                    roles = roles.Select(RoleName).ToArray(), locked = locked,
                    requires = Prerequisites(q).Select(CourseId).Distinct().ToArray()
                };
            }).ToArray();
        }

        private static string StaffLock(Staff s)
        {
            if (!StaffRoles.Contains(s.Definition._type) || s.IsRoboJanitor()) return "特殊岗位不可培养";
            if (s.HasBeenFired() || s.HasResigned() || s.ReasonForLeaving != Character.ReasonForLeavingHospital.None)
                return "员工已离职或正在离院";
            if (s.CurrentMode == Staff.Mode.Training) return "正在授课";
            if (s.CurrentMode == Staff.Mode.Trained || s.Qualifications.Any(q => q == null || !q.IsComplete()))
                return "存在未完成的培训";
            if (s.HasEmbarkedAmbulance()) return "正在出勤";
            if (s.CurrentMode != Staff.Mode.Work || s.HasPendingModeChange()) return "请等员工回到工作状态";
            if (!s.IsReadyForTraining() || s.ModifiersComponent == null) return "员工尚未准备好培训";
            if (!s.CanPickup() || (s.CurrentJob != null && !s.CurrentJob.CanLeave()))
                return "正在接诊或执行不可中断的任务";
            return "";
        }

        private static bool CanTeach(Staff s, QualificationDefinition q)
        {
            // Validate against the real completed courses; an incomplete or
            // already occupied slot may not be repurposed by this editor.
            return s.NumFreeQualificationSlots > 0 && !q.HasQualification(s.Qualifications)
                && q.ValidForExcludeIncomplete(s);
        }

        private Employee[] StaffRows(Level level)
        {
            var offered = Offered(level).ToArray();
            return Employees(level).OrderBy(s => s.ID).Select(s =>
            {
                var jobRoom = (s.CurrentJob as JobRoom)?.Room;
                var status = s.CurrentMode == Staff.Mode.Break ? "休息" :
                    s.CurrentMode == Staff.Mode.Training ? "授课" :
                    s.CurrentMode == Staff.Mode.Trained ? "培训" :
                    s.HasBeenFired() || s.HasResigned() ? "离职" :
                    s.HasEmbarkedAmbulance() ? "出勤" : s.CurrentJob == null ? "待命" : "在岗";
                var blocked = StaffLock(s);
                var skills = s.Qualifications.Where(slot => slot != null && slot.IsComplete())
                    .Select(slot => CourseId(slot.Definition)).ToArray();
                var eligible = blocked.Length == 0 ? offered.Where(q => CanTeach(s, q))
                    .Select(CourseId).OrderBy(id => id, StringComparer.Ordinal).ToArray() : new string[0];
                return new Employee
                {
                    id = StaffId(s), name = Plain(s.Name), role = RoleName(s.Definition._type), rank = s.Rank + 1,
                    status = status, blocked = blocked, department = jobRoom != null
                        ? Plain(jobRoom.Definition.GetLocalisedName())
                        : s.CurrentJob != null ? Plain(s.CurrentJob.Description(s.Gender)) : "未分配",
                    skills = skills, free = Math.Max(0, s.NumFreeQualificationSlots),
                    capacity = s.MaxQualifications, eligible = eligible
                };
            }).ToArray();
        }

        private static IEnumerable<Room> OpenRooms(Level level) => level.WorldState.AllRooms.Where(r =>
            r != null && r.Definition != null && r.IsOpen && r.StaffJobs != null && r.StaffJobs.Count > 0);

        private Ward[] WardRows(Level level)
        {
            // Group required positions only. A ward with two distinct jobs
            // (e.g. a theatre) can legitimately have two staffing needs.
            var positions = OpenRooms(level).SelectMany(room =>
                room.StaffJobs.Where(job => job != null && job.Definition != null).Select(job => new
                {
                    type = room.Definition._type.ToString(), name = Plain(room.Definition.GetLocalisedName()),
                    role = job.Definition._type, alt = job.AlternativeDefinition?._type ?? Role.None,
                    course = CourseId(job.QualificationInstance)
                }));
            return positions.GroupBy(p => p).OrderBy(g => g.Key.type, StringComparer.Ordinal)
                .ThenBy(g => g.Key.role).Select(g => new Ward
                {
                    name = g.Key.name, type = g.Key.type, count = g.Count(), course = g.Key.course,
                    roles = new[] { g.Key.role, g.Key.alt }.Where(r => r != Role.None).Distinct().Select(RoleName).ToArray()
                }).ToArray();
        }

        private Action ApplyTraining(Level level, Training[] orders)
        {
            Require(orders != null && orders.Length <= 128, "每批最多培训 128 人。");
            var employees = Employees(level).ToDictionary(StaffId);
            var courses = Offered(level).ToDictionary(CourseId);
            var seen = new HashSet<string>();
            foreach (var order in orders)
            {
                Require(order != null && !string.IsNullOrEmpty(order.staff) && !string.IsNullOrEmpty(order.course)
                    && seen.Add(order.staff), "员工或课程无效，每人每次限一门。");
                Require(employees.ContainsKey(order.staff) && courses.ContainsKey(order.course), "员工或课程已变化，请刷新。");
                var s = employees[order.staff];
                string reason = StaffLock(s);
                Require(reason.Length == 0, s.Name + " · " + reason);
                Require(s.NumFreeQualificationSlots > 0, s.Name + " · 培训槽已满。");
                Require(CanTeach(s, courses[order.course]), s.Name + " · 岗位、已有资格或前置条件不允许该课程。");
            }

            var undo = new Stack<Action>();
            Action rollback = () =>
            {
                var errors = new List<Exception>();
                while (undo.Count > 0)
                {
                    try { undo.Pop()(); }
                    catch (Exception e) { errors.Add(e); }
                }
                if (errors.Count > 0) throw new AggregateException("培训回滚异常，请勿存档并恢复备份。", errors);
            };
            try
            {
                foreach (var order in orders)
                {
                    var s = employees[order.staff];
                    var q = courses[order.course];
                    int count = s.Qualifications.Count;
                    var modifiers = s.ModifiersComponent.Modifiers;
                    int oldLength = modifiers.Count;
                    undo.Push(() =>
                    {
                        if (s.Qualifications.Count == count + 1 && s.Qualifications[count].Definition == q)
                            s.Qualifications.RemoveAt(count);
                    });
                    try { s.Debug_AssignQualification(q); }
                    finally
                    {
                        // Even on failure the game may have appended some effects.
                        // Remove by index to preserve earlier copies of a shared modifier.
                        for (int i = oldLength; i < modifiers.Count; i++)
                        {
                            int index = i;
                            var effect = modifiers[i];
                            undo.Push(() =>
                            {
                                modifiers.RemoveAt(index);
                                effect.Remove(s);
                            });
                        }
                    }
                    Require(s.Qualifications.Count == count + 1 && s.HasCompletedQualification(q)
                        && s.Qualifications[count].Definition == q && s.NumFreeQualificationSlots >= 0
                        && modifiers.Skip(oldLength).SequenceEqual((q.Modifiers ?? new CharacterModifier[0]).Where(m => m != null)),
                        s.Name + " · 资质读回异常。");
                }
                return rollback;
            }
            catch
            {
                rollback();
                throw;
            }
        }
    }
}
