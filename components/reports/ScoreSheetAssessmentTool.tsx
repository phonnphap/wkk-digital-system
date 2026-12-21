"use client";

import { useEffect, useMemo, useState } from "react";

type Student = { id: string; prefix?: string; first_name: string; last_name: string; seat_number: number };
type Item = { key: string; label: string };
type AssessmentType = "read_think_write" | "characteristics";
type ScoreMap = Record<string, Record<string, number>>;
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

type Criterion = { max_percent: number; min_percent: number; grade: string };

function calcAge(birthDateStr: string): number {
  const bd = new Date(birthDateStr);
  const now = new Date();
  let age = now.getFullYear() - bd.getFullYear();
  const m = now.getMonth() - bd.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < bd.getDate())) age--;
  return age;
}

// คำนำหน้าอัตโนมัติจากเพศ+อายุ (เกิน 15 ปี => นาย/นางสาว) เหมือน Vp7Report
function computePrefix(gender: string | null, birthDate: string | null, fallback: string | null): string {
  if (gender === "male") return birthDate && calcAge(birthDate) > 15 ? "นาย" : fallback || "เด็กชาย";
  if (gender === "female") return birthDate && calcAge(birthDate) > 15 ? "นางสาว" : fallback || "เด็กหญิง";
  return fallback ?? "";
}

function getGradeFromCriteria(percentage: number, criteria: Criterion[]): string {
  const sorted = [...criteria].sort((a, b) => b.min_percent - a.min_percent);
  for (const c of sorted) {
    if (percentage >= c.min_percent && percentage <= c.max_percent) return c.grade;
  }
  return "-";
}

function levelFromPercent(pct: number): { level: number; label: string } {
  if (pct >= 86) return { level: 3, label: "ดีเยี่ยม" };
  if (pct >= 70) return { level: 2, label: "ดี" };
  if (pct >= 50) return { level: 1, label: "ผ่าน" };
  return { level: 0, label: "ไม่ผ่าน" };
}
// แปลงเกรด -> ระดับ 0..3 (แก้เกณฑ์ตรงนี้ได้)
function levelFromGrade(grade: string | undefined): number | null {
  if (!grade || grade === "-") return null;
  const g = Number(grade);
  if (Number.isNaN(g)) return 0;          // ร, มส, มผ ฯลฯ
  if (g >= 3.5) return 3;
  if (g >= 2.5) return 2;
  if (g >= 1) return 1;
  return 0;
}
function levelFromAttendance(rate: number | null | undefined, passThreshold: number): number | null {
  if (rate === null || rate === undefined) return null;
  if (rate < passThreshold) return 0;
  if (rate >= 90) return 3;
  if (rate >= 80) return 2;
  return 1;
}

function detectPassFail(gradingMode?: string, subjectCode?: string): boolean {
  if (gradingMode === "pass_fail") return true;
  const code = (subjectCode ?? "").trim();
  return code.startsWith("ก") || code.includes("มทร");
}

export default function ScoreSheetAssessmentTool({
  sectionId, assessmentType, title, classroomLabel, subjectTitle, items, maxPerItem,
  students, currentUserId, readOnly, onBack,
  midtermMaxScore = 0,
  finalMaxScore = 30,
  gradeRoundingMode = "truncate", showSpecialScores = true,
  subjectCode, gradingMode = "numeric", passThresholdPercent = 50,
}: {
  sectionId: string;
  assessmentType: AssessmentType;
  title: string;
  classroomLabel?: string;
  subjectTitle: string;
  items: Item[];
  maxPerItem: number;
  students: Student[];
  currentUserId?: string;
  readOnly?: boolean;
  onBack: () => void;
midtermMaxScore?: number;
  finalMaxScore?: number;
  gradeRoundingMode?: "round_up" | "truncate";
    showSpecialScores?: boolean;
  subjectCode?: string;
  gradingMode?: "numeric" | "pass_fail";
  passThresholdPercent?: number;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [scores, setScores] = useState<ScoreMap>({});
    const [prefixMap, setPrefixMap] = useState<Record<string, string>>({});
  const [gradeMap, setGradeMap] = useState<Record<string, string>>({});
    const [attendanceRateMap, setAttendanceRateMap] = useState<Record<string, number | null>>({});
  const isPassFail = detectPassFail(gradingMode, subjectCode);
  const maxTotal = items.length * maxPerItem;
  // ปุ่มลัด: maxPerItem ... 1 (เช่น 3 2 1)
  const quickValues = useMemo(
    () => Array.from({ length: maxPerItem }, (_, i) => maxPerItem - i),
    [maxPerItem]
  );

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/student-assessments?subject_section_id=${sectionId}&assessment_type=${assessmentType}`);
        const json = await res.json();
        const map: ScoreMap = {};
        (json.rows ?? []).forEach((r: any) => { map[r.student_id] = r.item_scores ?? {}; });
        setScores(map);
      } catch {
        // เริ่มจากค่าว่างถ้าโหลดไม่สำเร็จ
      } finally {
        setLoading(false);
      }
    })();
  }, [sectionId, assessmentType]);
    useEffect(() => {
    (async () => {
      // --- คำนำหน้า ---
      try {
        const ids = students.map(s => s.id);
        if (ids.length > 0) {
          const { data } = await supabase
            .from("students")
            .select("id, birth_date, gender")
            .in("id", ids);
          const pm: Record<string, string> = {};
          (data ?? []).forEach((r: any) => {
            const st = students.find(s => s.id === r.id);
            pm[r.id] = computePrefix(r.gender ?? null, r.birth_date ?? null, st?.prefix ?? null);
          });
          setPrefixMap(pm);
        }
      } catch (e) {
        console.warn("โหลดคำนำหน้าไม่สำเร็จ:", e);
      }

            // --- วิชาผ่าน/ไม่ผ่าน: ใช้อัตราเข้าเรียนแทนเกรด ---
      if (isPassFail) {
        try {
          const res = await fetch(`/api/subject-attendance/summary?subject_section_id=${sectionId}`);
          const json = await res.json();
          if (res.ok) {
            const total = (json.dates ?? []).length;
            const present: Record<string, number> = {};
            (json.records ?? []).forEach((r: any) => {
              if (["present", "late", "excused"].includes(r.status)) {
                present[r.student_id] = (present[r.student_id] ?? 0) + 1;
              }
            });
            const rm: Record<string, number | null> = {};
            students.forEach(s => {
              rm[s.id] = total > 0 ? ((present[s.id] ?? 0) / total) * 100 : null;
            });
            setAttendanceRateMap(rm);
          }
        } catch (e) {
          console.warn("โหลดการเข้าเรียนไม่สำเร็จ:", e);
        }
        return;
      }
      try {
        const res = await fetch(`/api/subject-grades/summary?subject_section_id=${sectionId}`);
        const json = await res.json();
        if (!res.ok) return;

        const assignments: any[] = (json.assignments ?? []).filter((a: any) => a.status !== "draft");
        const submissions: any[] = json.submissions ?? [];
        const examScores: any[] = json.examScores ?? [];
        const scoreEvents: any[] = json.scoreEvents ?? [];
        const presets: any[] = json.presets ?? [];
        const criteria: Criterion[] = json.criteria ?? [];

        const isW = (a: any) => !!(a.allow_weight && a.weight_percent != null && (a.max_score ?? 0) > 0);
        const maxOf = (a: any) => (isW(a) ? a.weight_percent : a.max_score ?? 0);
        const scoreOf = (a: any, raw: number | null | undefined) => {
          if (raw == null) return 0;
          return isW(a) ? (raw / (a.max_score || 1)) * a.weight_percent : raw;
        };

        const grandMax =
          assignments.reduce((s, a) => s + maxOf(a), 0) +
  midtermMaxScore +
  finalMaxScore;

        const gm: Record<string, string> = {};
students.forEach(s => {
  const unit =
    assignments.reduce((sum, a) => {
      const sub = submissions.find(x => x.student_id === s.id && x.assignment_id === a.id);
      return sum + scoreOf(a, sub?.score);
    }, 0) +
        (showSpecialScores
      ? scoreEvents
          .filter(ev => ev.student_id === s.id && presets.some(p => p.id === ev.preset_id))
          .reduce((sum, ev) => sum + ev.points, 0)
      : 0);
  const mid = examScores.find(e => e.student_id === s.id && e.exam_type === "midterm")?.score ?? 0;
  const fin = examScores.find(e => e.student_id === s.id && e.exam_type === "final")?.score ?? 0;

  const totalRaw = Math.round((unit + mid + fin) * 100) / 100;
  const total = totalRaw % 1 !== 0
      ? (gradeRoundingMode === "round_up" ? Math.ceil(totalRaw) : Math.floor(totalRaw))
    : totalRaw;

  const pct = grandMax > 0 ? (total / grandMax) * 100 : 0;
  gm[s.id] = getGradeFromCriteria(pct, criteria);
});
setGradeMap(gm);
      } catch (e) {
        console.warn("โหลดเกรดไม่สำเร็จ:", e);
      }
    })();
        }, [sectionId, students, midtermMaxScore, finalMaxScore, gradeRoundingMode, showSpecialScores, isPassFail]);

  function setScore(studentId: string, itemKey: string, value: number) {
    if (readOnly) return;
    const clamped = Math.max(0, Math.min(maxPerItem, Number.isNaN(value) ? 0 : value));
    setScores(prev => ({ ...prev, [studentId]: { ...(prev[studentId] ?? {}), [itemKey]: clamped } }));
  }

  async function postRow(studentId: string, itemScores: Record<string, number>) {
    const res = await fetch("/api/student-assessments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject_section_id: sectionId,
        student_id: studentId,
        assessment_type: assessmentType,
        item_scores: itemScores,
        updated_by: currentUserId || null,
      }),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
  }

  async function saveRow(studentId: string) {
    if (readOnly) return;
    setSaving(true);
    try {
      await postRow(studentId, scores[studentId] ?? {});
    } catch (e: any) {
      alert("บันทึกไม่สำเร็จ: " + (e?.message ?? "unknown error"));
    } finally {
      setSaving(false);
    }
  }

  // ★ ตั้งคะแนนทีเดียวทั้งห้อง — itemKey = undefined หมายถึงทุกข้อ, ระบุ itemKey = เฉพาะคอลัมน์นั้น
  async function applyToAll(value: number, itemKey?: string) {
    if (readOnly) return;
    const targetText = itemKey
      ? `ข้อ "${items.find(i => i.key === itemKey)?.label}"`
      : "ทุกข้อ";
    if (!confirm(`ตั้งคะแนน ${targetText} ของนักเรียนทุกคนเป็น ${value} ?\n(แก้รายคนภายหลังได้)`)) return;

    const next: ScoreMap = {};
    students.forEach(s => {
      const cur = scores[s.id] ?? {};
      const row: Record<string, number> = { ...cur };
      (itemKey ? [itemKey] : items.map(i => i.key)).forEach(k => { row[k] = value; });
      // เติมข้อที่ยังไม่มีค่าให้เป็น 0 กัน undefined
      items.forEach(it => { if (row[it.key] === undefined) row[it.key] = 0; });
      next[s.id] = row;
    });
    setScores(next);

    setSaving(true);
    try {
      await Promise.all(students.map(s => postRow(s.id, next[s.id])));
    } catch (e: any) {
      alert("บันทึกไม่สำเร็จ: " + (e?.message ?? "unknown error"));
    } finally {
      setSaving(false);
    }
  }

    function autoLevelOf(studentId: string): number | null {
    return isPassFail
      ? levelFromAttendance(attendanceRateMap[studentId], passThresholdPercent)
      : levelFromGrade(gradeMap[studentId]);
  }

  // ★ คำนวณจากเกรดอัตโนมัติ
async function autoFromGrade(onlyEmpty: boolean) {
  if (readOnly) return;
  const msg = onlyEmpty
    ? "คำนวณคะแนนจากเกรด เฉพาะนักเรียนที่ยังไม่มีคะแนน ?"
    : "คำนวณคะแนนจากเกรดให้นักเรียนทุกคน (ทับคะแนนเดิม) ?";
  if (!confirm(msg + "\n(แก้รายคนภายหลังได้)")) return;

  const next: ScoreMap = { ...scores };
  const changed: string[] = [];

  students.forEach(s => {
    const hasData = Object.keys(scores[s.id] ?? {}).length > 0;
    if (onlyEmpty && hasData) return;
    const level = autoLevelOf(s.id);
    if (level === null) return;                       // ยังไม่มีเกรด -> ข้าม
    const v = Math.min(maxPerItem, level);
    const row: Record<string, number> = {};
    items.forEach(it => { row[it.key] = v; });
    next[s.id] = row;
    changed.push(s.id);
  });

  if (changed.length === 0) {
    alert("ไม่มีนักเรียนที่ต้องคำนวณ (อาจยังไม่มีเกรด หรือมีคะแนนอยู่แล้ว)");
    return;
  }
  setScores(next);
  setSaving(true);
  try {
    await Promise.all(changed.map(id => postRow(id, next[id])));
  } catch (e: any) {
    alert("บันทึกไม่สำเร็จ: " + (e?.message ?? "unknown error"));
  } finally {
    setSaving(false);
  }
}

  const rows = useMemo(() => {
    return students.map(s => {
      const rowScores = scores[s.id] ?? {};
      const total = items.reduce((sum, it) => sum + (rowScores[it.key] ?? 0), 0);
      const percent = maxTotal > 0 ? (total / maxTotal) * 100 : 0;
      const { level, label } = levelFromPercent(percent);
      return { student: s, rowScores, total, percent, level, label };
    });
  }, [students, scores, items, maxTotal]);

  async function handleExportExcel() {
    const XLSX = await import("xlsx");
    const sheetRows = rows.map((r, i) => {
      const row: Record<string, string | number> = {
        "เลขที่": i + 1,
        "ชื่อ-สกุล": `${r.student.prefix ?? ""}${r.student.first_name} ${r.student.last_name}`.trim(),
      };
      items.forEach(it => { row[it.label] = r.rowScores[it.key] ?? 0; });
      row["คะแนน"] = r.total;
      row["ร้อยละ"] = Number(r.percent.toFixed(2));
      row["ระดับ"] = r.level;
      row["ผลการประเมิน"] = r.percent >= 50 ? "ผ่าน" : "ไม่ผ่าน";
      return row;
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetRows), "ประเมิน");
    XLSX.writeFile(wb, `${title}_${classroomLabel ?? ""}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  function handlePrint() {
    window.print();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2 print:hidden">
        <div>
          <button onClick={onBack} className="text-m font-black text-slate-400 hover:text-slate-600 mb-1">← กลับ</button>
          <h2 className="font-black text-slate-800 text-lg">{title}</h2>
          <p className="text-slate-400 text-m font-bold">
            {subjectTitle} · {classroomLabel} · {readOnly ? "ดูอย่างเดียว" : "คลิกที่ช่องคะแนนเพื่อแก้ไข"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handlePrint} className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 font-black text-base">
            🖨️ พิมพ์
          </button>
          <button onClick={handleExportExcel} className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-blue-500 hover:from-indigo-600 hover:to-blue-600 text-white font-black text-base">
            📊 Export
          </button>
        </div>
      </div>

      {/* ★ ปุ่มเลือกทั้งหมด */}
      {!readOnly && !loading && (
        <div className="print:hidden flex items-center gap-2 flex-wrap bg-fuchsia-50 border border-fuchsia-100 rounded-2xl px-4 py-3">
          <span className="font-black text-fuchsia-700 text-base">ตั้งทุกคน ทุกข้อ เป็น:</span>
          {quickValues.map(v => (
            <button
              key={v}
              onClick={() => applyToAll(v)}
              disabled={saving}
              className="w-11 h-11 rounded-xl bg-white border-2 border-fuchsia-200 hover:bg-fuchsia-500 hover:text-white hover:border-fuchsia-500 disabled:opacity-50 text-fuchsia-600 font-black text-lg transition"
            >
              {v}
            </button>
          ))}
          <span className="text-slate-400 font-bold text-m">แล้วค่อยคลิกแก้รายคนที่ต่างออกไปในตารางด้านล่าง</span>
          <div className="w-full flex items-center gap-2 flex-wrap pt-2 border-t border-fuchsia-100">
  <span className="font-black text-indigo-700 text-base">🤖 ประเมินจากเกรดอัตโนมัติ:</span>
  <button
    onClick={() => autoFromGrade(true)}
    disabled={saving || (isPassFail ? Object.keys(attendanceRateMap).length === 0 : Object.keys(gradeMap).length === 0)}
    className="px-3 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-white font-black text-m"
  >
    เฉพาะคนที่ยังไม่มีคะแนน
  </button>
  <button
    onClick={() => autoFromGrade(false)}
    disabled={saving}
    className="px-3 py-2 rounded-xl bg-white border-2 border-indigo-300 hover:bg-indigo-50 disabled:opacity-50 text-indigo-600 font-black text-m"
  >
    ทับทุกคน
  </button>
  <span className="text-slate-400 font-bold text-m">
  {isPassFail
    ? `วิชาผ่าน/ไม่ผ่าน ใช้อัตราเข้าเรียน: ต่ำกว่า ${passThresholdPercent}% = 0 · ตั้งแต่ 90% = 3 · ตั้งแต่ 80% = 2 · นอกนั้น = 1`
    : "เกรด 3.5–4 = 3 · 2.5–3 = 2 · 1–2 = 1 · 0/ร/มส = 0"}
</span>
</div>
        </div>
      )}

      {loading ? (
        <div className="text-center py-16 text-slate-300 font-bold text-base">กำลังโหลด...</div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 overflow-auto max-h-[75vh]">
          <table className="w-full min-w-[720px] border-collapse text-m">
            <thead className="sticky top-0 z-10 bg-gradient-to-r from-indigo-50 to-fuchsia-50">
              <tr>
                <th className="px-3 py-3 text-left font-black text-slate-600 sticky left-0 bg-indigo-50">เลขที่ / ชื่อ-สกุล</th>
                {items.map(it => (
                  <th key={it.key} className="px-3 py-3 text-center font-black text-slate-600 min-w-[80px]">
                    {it.label}<p className="text-[12px] text-slate-400 font-bold">เต็ม {maxPerItem}</p>
                    {/* ★ ปุ่มลัดทั้งคอลัมน์ */}
                    {!readOnly && (
                      <div className="flex justify-center gap-1 mt-1 print:hidden">
                        {quickValues.map(v => (
                          <button
                            key={v}
                            onClick={() => applyToAll(v, it.key)}
                            disabled={saving}
                            title={`ทุกคนได้ ${v} ในข้อนี้`}
                            className="w-6 h-6 rounded-md bg-white border border-slate-200 hover:bg-fuchsia-500 hover:text-white hover:border-fuchsia-500 text-slate-500 text-[12px] font-black disabled:opacity-50"
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    )}
                  </th>
                ))}
                <th className="px-3 py-3 text-center font-black text-emerald-700 min-w-[70px]">คะแนน<p className="text-[12px] text-emerald-400 font-bold">เต็ม {maxTotal}</p></th>
                <th className="px-3 py-3 text-center font-black text-slate-600 min-w-[60px]">ร้อยละ</th>
                <th className="px-3 py-3 text-center font-black text-fuchsia-700 min-w-[90px]">ผลการประเมิน</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.student.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                  <td className="px-3 py-2 sticky left-0 bg-white">
  <div className="flex items-center gap-2 whitespace-nowrap">
    <span className="font-black text-slate-500">{i + 1}.</span>
    <span className="font-bold text-slate-700">
      {prefixMap[r.student.id] ?? r.student.prefix ?? ""}{r.student.first_name} {r.student.last_name}
    </span>
    {isPassFail ? (
  <span
    title="อัตราเข้าเรียนของวิชานี้"
    className={`inline-block min-w-[2rem] text-center px-2 py-0.5 rounded-lg text-[13px] font-black ${
      attendanceRateMap[r.student.id] == null || attendanceRateMap[r.student.id]! < passThresholdPercent
        ? "bg-red-50 text-red-600"
        : "bg-amber-50 text-amber-700"
    }`}
  >
    เข้าเรียน {attendanceRateMap[r.student.id] == null ? "-" : attendanceRateMap[r.student.id]!.toFixed(0) + "%"}
  </span>
) : (
  <span
    title="เกรดปัจจุบันจากตารางคะแนนรวม"
    className={`inline-block min-w-[2rem] text-center px-2 py-0.5 rounded-lg text-[13px] font-black ${
      ["0", "ร", "มส", "-"].includes(gradeMap[r.student.id] ?? "-")
        ? "bg-red-50 text-red-600"
        : "bg-amber-50 text-amber-700"
    }`}
  >
    เกรด {gradeMap[r.student.id] ?? "-"}
  </span>
)}
  </div>
</td>
                  {items.map(it => (
                    <td key={it.key} className="text-center px-2 py-2">
                      {readOnly ? (
                        <span className="font-black">{r.rowScores[it.key] ?? 0}</span>
                      ) : (
                        <input
                          type="number" min={0} max={maxPerItem}
                          value={r.rowScores[it.key] ?? 0}
                          onChange={e => setScore(r.student.id, it.key, Number(e.target.value))}
                          onBlur={() => saveRow(r.student.id)}
                          className="w-14 text-center border-2 border-slate-200 rounded-lg py-1 text-m font-black focus:outline-none focus:border-fuchsia-300"
                        />
                      )}
                    </td>
                  ))}          
                  <td className="text-center px-3 py-2 font-black text-emerald-600">{r.total}</td>
                  <td className="text-center px-3 py-2 font-bold text-slate-500">{r.percent.toFixed(1)}%</td>
                  <td className="text-center px-3 py-2">
                    <span className={`inline-block px-2.5 py-1 rounded-full font-black ${
                      r.percent >= 50 ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"
                    }`}>
                      {r.label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {saving && <p className="text-[14px] text-slate-400 font-bold print:hidden">กำลังบันทึก...</p>}
    </div>
  );
}