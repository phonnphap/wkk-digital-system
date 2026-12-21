"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useMemo, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AttendanceTool from "@/components/attendance/AttendanceTool";
import AssignmentsTool from "@/components/assignments/AssignmentsTool";
import AttendanceOverviewTool from "@/components/attendance/AttendanceOverviewTool";
import GradeOverviewTool from "@/components/attendance/GradeOverviewTool";
import InsightsTool from "@/components/insights/InsightsTool";
import ReportsHubTool from "@/components/reports/ReportsHubTool";
import { resolveRosterClassroomIds } from "@/lib/smartclass/rosterClassroom";
import { withDisplayPrefix } from "@/lib/student-prefix";

const supabase = createClient();
// สถานะที่ถือว่า "ไม่มาเรียน" (สาย = มา) แก้ตามต้องการได้ เช่นเอา "excused" ออกถ้าไปกิจกรรมยังให้คะแนนได้
const NOT_PRESENT_STATUSES = ["absent", "leave", "excused"];

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type Subject = {
  id: string;
  subject_code: string;
  name_th: string;
  grading_structure?: string;
formative_max_score?: number;
midterm_max_score?: number;
final_max_score?: number;
  subject_type: "basic" | "additional";
  credit_hours: number | null;
  hours_per_year: number | null;
  score_group_code: string | null;
  score_group_weight_percent?: number | null;
  grading_mode: "numeric" | "pass_fail";          // ★ เพิ่ม
  pass_threshold_percent: number;
  is_archived?: boolean;              // ★ เพิ่ม
  archived_semester?: number | null;  // ★ เพิ่ม
};
type Classroom = { id: string; room_name?: string; grade_group?: string };
type SectionRow = {
  id: string;
  join_code: string;
  classroom_id: string;
  student_portal_enabled: boolean;
  student_submit_enabled: boolean; // ★ เพิ่ม
  allow_late_submission: boolean;
  student_access_mode?: "name_only" | "name_and_id" | "id_and_dob";
  show_special_scores?: boolean;
  show_assignment_scores?: boolean;
};
type Student = { id: string; prefix?: string; gender?: string | null; birth_date?: string | null; first_name: string; last_name: string; nick_name?: string; seat_number: number; avatar_url?: string };
type ScorePreset = { id: string; label: string; points: number; emoji: string; sort_order: number };

type TabKey = "roster" | "attendance" | "random" | "tools";
type BannerMenuKey = "assignments" | "attendanceInfo" | "totalScore" | "insights" | "settings" | "reports";

const TABS: { key: TabKey; label: string; icon: string }[] = [
  { key: "roster", label: "รายชื่อ", icon: "👥" },
  { key: "attendance", label: "เช็กชื่อ", icon: "✅" },
  { key: "random", label: "สุ่มชื่อ", icon: "🎲" },
  { key: "tools", label: "เครื่องมือ", icon: "🧰" },
];

const BANNER_MENU: { key: BannerMenuKey; label: string; icon: string }[] = [
  { key: "settings", label: "ตั้งค่ารายวิชา", icon: "⚙️" },
  { key: "reports", label: "เอกสาร/รายงาน", icon: "📁" },
  { key: "assignments", label: "มอบหมายงาน", icon: "📌" },
  { key: "totalScore", label: "คะแนนรวม", icon: "⭐" },
  { key: "attendanceInfo", label: "ข้อมูลเช็กชื่อ", icon: "🗓️" },
  { key: "insights", label: "ข้อมูลเชิงลึก", icon: "📊" },
];

// Fallback presets shown even before the teacher has saved any of their own
const DEFAULT_PRESETS: Omit<ScorePreset, "id">[] = [
  { label: "Keep It Up", points: 1, emoji: "😌", sort_order: 0 },
  { label: "Good Job", points: 1, emoji: "😄", sort_order: 1 },
  { label: "Needs Improvement", points: -1, emoji: "😟", sort_order: 2 },
  { label: "Excellent", points: 1, emoji: "🙂", sort_order: 3 },
  { label: "Well Done", points: 1, emoji: "😎", sort_order: 4 },
];

const AVATAR_GRADIENTS = [
  "from-teal-400 to-emerald-400",
  "from-sky-400 to-blue-400",
  "from-violet-400 to-purple-400",
  "from-amber-400 to-orange-400",
  "from-pink-400 to-rose-400",
  "from-cyan-400 to-teal-400",
  "from-fuchsia-400 to-pink-400",
  "from-lime-400 to-green-400",
];
function avatarGradient(seed: number) {
  return AVATAR_GRADIENTS[seed % AVATAR_GRADIENTS.length];
}

const EMOJI_CHOICES = [
  "🙂", "😄", "😆", "😎", "🤩", "😍", "🥳", "👍", "👏", "💯",
  "⭐", "🌟", "🏆", "🎉", "✅", "💪", "🔥", "😌", "🤝", "📚",
  "😟", "😢", "😠", "👎", "⚠️", "🙄", "😴", "🤫", "❌", "🚫",
];

/* ---------------- เอฟเฟกต์เสียง (สังเคราะห์ด้วย Web Audio API ไม่ต้องพึ่งไฟล์เสียงภายนอก) ---------------- */

let _sharedAudioCtx: AudioContext | null = null;
function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return null;
    if (!_sharedAudioCtx) _sharedAudioCtx = new Ctx();
    if (_sharedAudioCtx.state === "suspended") _sharedAudioCtx.resume();
    return _sharedAudioCtx;
  } catch {
    return null;
  }
}

// เสียง "ตริ้ง/ปริ้ง" ตอนให้คะแนน
function playDing() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(1100, now);
    o.frequency.exponentialRampToValueAtTime(1760, now + 0.09);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.28, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.4);
  } catch {}
}

// เสียง "ปรบมือเย้ๆ" ตอนสุ่มชื่อได้ผู้ถูกเลือก
function playCheer() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const claps = 9;
    for (let i = 0; i < claps; i++) {
      const t = now + i * 0.055 + Math.random() * 0.02;
      const dur = 0.045;
      const bufferSize = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let j = 0; j < bufferSize; j++) {
        data[j] = (Math.random() * 2 - 1) * (1 - j / bufferSize);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1800 + Math.random() * 800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.35, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      src.start(t);
    }
    // เสียงโทน "เย้!" สั้นๆ ปิดท้าย
    const o = ctx.createOscillator();
    const g2 = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(520, now + 0.4);
    o.frequency.exponentialRampToValueAtTime(880, now + 0.62);
    g2.gain.setValueAtTime(0.0001, now + 0.4);
    g2.gain.exponentialRampToValueAtTime(0.22, now + 0.45);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
    o.connect(g2);
    g2.connect(ctx.destination);
    o.start(now + 0.4);
    o.stop(now + 0.8);
  } catch {}
}
// เพิ่ม constant + helper ไว้นอก component หรือบนสุดของไฟล์ก็ได้
const CREDIT_HOURS_PER_UNIT = 40; // 1 หน่วยกิต = 40 ชม./ปี
function computeCreditFromHours(hours: number): number {
  const raw = hours / CREDIT_HOURS_PER_UNIT;
  return Math.round(raw * 2) / 2; // ปัดให้เป็นขั้นละ 0.5 (0.5, 1.0, 1.5, ...)
}
// เสียงไฟล์จริงตอนให้คะแนน: บวก -> point +.mp3, ลบ -> point -.mp3 (อยู่ใน public/sounds/)
// เผื่อโหลดไฟล์ไม่สำเร็จ (ยังไม่ได้วางไฟล์ไว้ใน public/sounds/) จะ fallback ไปใช้เสียงสังเคราะห์ playDing() แทนอัตโนมัติ
function playPointSound(points: number) {
  if (typeof window === "undefined") return;
  const fileName = points > 0 ? "point +.mp3" : "point -.mp3";
  const url = "/sounds/" + encodeURIComponent(fileName);
  try {
    const audio = new Audio(url);
    audio.volume = 0.9;
    audio.onerror = () => playDing();
    audio.play().catch(() => playDing());
  } catch {
    playDing();
  }
}

// เสียงกริ่งเตือนจริงจากไฟล์ bell.mp3 (public/sounds/bell.mp3)
// ใช้ตอน: จับเวลาหมดเวลา และ ตรวจจับเสียงดังเกินค่าที่ตั้งไว้
// เผื่อโหลดไฟล์ไม่สำเร็จ จะ fallback ไปใช้เสียงสังเคราะห์ playDing() แทนอัตโนมัติ
function playBellSound() {
  if (typeof window === "undefined") return;
  try {
    const audio = new Audio("/sounds/bell.mp3");
    audio.volume = 1;
    audio.onerror = () => playDing();
    audio.play().catch(() => playDing());
  } catch {
    playDing();
  }
}

// เสียงไฟล์จริงตอนสุ่มชื่อได้ผลลัพธ์ จากไฟล์ random.mp3 (public/sounds/random.mp3)
// เผื่อโหลดไฟล์ไม่สำเร็จ จะ fallback ไปใช้เสียงปรบมือสังเคราะห์ playCheer() แทนอัตโนมัติ
function playRandomResultSound() {
  if (typeof window === "undefined") return;
  try {
    const audio = new Audio("/sounds/random.mp3");
    audio.volume = 0.9;
    audio.onerror = () => playCheer();
    audio.play().catch(() => playCheer());
  } catch {
    playCheer();
  }
}

function EmojiPicker({ value, onChange }: { value: string; onChange: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-12 h-11 text-center border-2 border-slate-200 rounded-lg text-xlbg-white hover:border-fuchsia-300"
      >
        {value}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 top-full left-0 mt-1 w-56 bg-white rounded-xl border border-slate-200 shadow-xl p-2 grid grid-cols-6 gap-1">
            {EMOJI_CHOICES.map(e => (
              <button
                key={e}
                type="button"
                onClick={() => { onChange(e); setOpen(false); }}
                className="text-xlrounded-lg hover:bg-fuchsia-50 py-1"
              >
                {e}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function QrCodeModal({ inviteUrl, onClose }: { inviteUrl: string; onClose: () => void }) {
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(inviteUrl)}`;
  return (
    <div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xs p-6 text-center" onClick={e => e.stopPropagation()}>
        <h3 className="font-black text-slate-800 text-xlmb-3">📷 QR เข้าร่วมวิชา</h3>
        <img src={qrSrc} alt="QR Code" className="mx-auto rounded-xl border-2 border-slate-100" width={260} height={260} />
        <p className="text-slate-600 text-m mt-3">สแกนเพื่อเข้าร่วมวิชานี้</p>
        <button onClick={onClose} className="mt-4 w-full py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-base">ปิด</button>
      </div>
    </div>
  );
}


/* ---------------- การ์ดนักเรียน (ตามภาพต้นแบบ) ---------------- */

function StudentCard({
  student,
  index,
  score,
  selectMode,
  selected,
  absent,
  onClick,
}: {
  student: Student;
  index: number;
  score: number;
  selectMode: boolean;
  selected: boolean;
  absent?: boolean;  
  onClick: () => void;
}) {
  const gradient = avatarGradient(index);
  const badgeGradient =
    score > 0 ? "from-emerald-500 to-teal-400" : score < 0 ? "from-rose-500 to-red-400" : "from-slate-400 to-slate-300";
  const badgeIcon = score > 0 ? "⭐" : score < 0 ? "⚠️" : "•";
  return (
    <button
      onClick={absent ? undefined : onClick}
      disabled={absent}
      title={absent ? "นักเรียนไม่มาเรียนวันนี้ ให้คะแนนไม่ได้" : undefined}
      className={`relative rounded-2xl border-2 pt-7 pb-4 px-3 text-center transition-all ${
        absent
          ? "bg-slate-200 border-slate-300 grayscale opacity-60 cursor-not-allowed"
          : `bg-white hover:shadow-lg hover:-translate-y-1 ${
              selected ? "border-fuchsia-400 ring-4 ring-fuchsia-100 bg-fuchsia-50/40" : "border-slate-100 shadow-sm"
            }`
      }`}
    >
      <div
        className={`absolute -top-3.5 left-1/2 -translate-x-1/2 min-w-[40px] h-8 px-2.5 rounded-full bg-gradient-to-r ${badgeGradient} text-white text-base font-black flex items-center justify-center gap-1 shadow-lg ring-[3px] ring-white`}
      >
        <span className="text-[18px] leading-none">{badgeIcon}</span>
        <span>{score}</span>
      </div>

      {selectMode && (
        <div
          className={`absolute top-2 right-2 w-6 h-6 rounded-full border-2 flex items-center justify-center text-m font-black transition-colors ${
            selected ? "bg-fuchsia-500 border-fuchsia-500 text-white" : "border-slate-200 bg-white text-transparent"
          }`}
        >
          ✓
        </div>
      )}

      {student.avatar_url ? (
        <img src={student.avatar_url} className="w-20 h-20 rounded-full object-cover mx-auto border-2 border-white shadow" />
      ) : (
        <div className={`w-20 h-20 rounded-full bg-gradient-to-br ${gradient} text-white text-4xl font-black flex items-center justify-center mx-auto shadow-inner`}>
      {student.first_name[0]}
    </div>
      )}

      {student.prefix && <p className="text-slate-500 text-m font-bold mt-1">{student.prefix}</p>}
  <p className="text-slate-900 font-black text-2xl mt-0.5 truncate">{student.first_name} {student.last_name}</p>
  {student.nick_name && <p className="text-slate-500 text-[18px] font-bold mt-0.5">({student.nick_name})</p>}
  <p className="text-fuchsia-500 text-2xl font-black">เลขที่ {student.seat_number}</p>
{absent && (
        <p className="mt-1 inline-block px-2 py-0.5 rounded-full bg-slate-400 text-white text-m font-black">
          ไม่มาวันนี้
        </p>
      )}
    </button>
  );
}

/* ---------------- ป๊อปอัพให้/หักคะแนน ---------------- */

function ScoreModal({
  students,
  presets,
  usageCounts,
  onClose,
  onGiveScore,
  onAddPreset,
  onDeletePreset,
}: {
  students: Student[];
  presets: ScorePreset[];
  usageCounts: Record<string, number>;
  onClose: () => void;
  onGiveScore: (preset: ScorePreset | null, customPoints?: number) => void;
  onAddPreset: (label: string, points: number, emoji: string) => void;
  onDeletePreset: (presetId: string) => void;
}) {
  const [customPoints, setCustomPoints] = useState(0);
  const [addingPreset, setAddingPreset] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newPoints, setNewPoints] = useState(1);
  const [newEmoji, setNewEmoji] = useState("🙂");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const presetToDelete = presets.find(p => p.id === confirmDeleteId) ?? null;
  const single = students.length === 1 ? students[0] : null;

  function submitNewPreset() {
    if (!newLabel.trim()) return;
    onAddPreset(newLabel.trim(), newPoints, newEmoji);
    setNewLabel("");
    setNewPoints(1);
    setNewEmoji("🙂");
    setAddingPreset(false);
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col sm:flex-row"
        onClick={e => e.stopPropagation()}
      >
        <div className="sm:w-52 shrink-0 bg-slate-50 p-5 flex flex-col items-center text-center border-b sm:border-b-0 sm:border-r border-slate-100">
          {single ? (
            <>
              <div className="w-full rounded-t-xl bg-gradient-to-r from-fuchsia-500 to-pink-400 text-white font-black text-base py-1.5 mb-3 shadow">
                {usageCounts[single.id] ?? 0}
              </div>
              {single.avatar_url ? (
                <img src={single.avatar_url} className="w-20 h-20 rounded-full object-cover border-2 border-white shadow" />
              ) : (
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-fuchsia-400 to-purple-400 text-white text-2xl font-black flex items-center justify-center shadow-inner">
                  {single.first_name[0]}
                </div>
              )}
              <p className="mt-3 text-slate-900 font-black text-base">{single.first_name} {single.last_name}</p>
              {single.nick_name && <p className="text-slate-600 text-[18px] font-bold mt-0.5">({single.nick_name})</p>}
              <p className="text-fuchsia-500 text-m font-black">เลขที่ {single.seat_number}</p>
            </>
          ) : (
            <>
              <p className="text-4xl mb-2">👥</p>
              <p className="text-slate-900 font-black text-base">เลือกไว้ {students.length} คน</p>
              <p className="text-slate-600 text-m font-bold mt-1">คะแนนจะถูกให้กับทุกคนที่เลือก</p>
            </>
          )}
        </div>

        <div className="flex-1 p-5 max-h-[80vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-black text-slate-800 text-xl">Give Your Student A Score!</h3>
            <button onClick={onClose} className="text-slate-600 hover:text-slate-600 text-xl leading-none">✕</button>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
            <button
              onClick={() => setAddingPreset(true)}
              className="rounded-xl border-2 border-dashed border-slate-300 text-slate-600 hover:border-fuchsia-400 hover:text-fuchsia-500 hover:bg-fuchsia-50/60 flex flex-col items-center justify-center py-4 gap-1 transition-colors"
            >
              <span className="text-2xl leading-none">+</span>
            </button>

            {presets.map(p => (
              <div
                key={p.id}
                className="group relative rounded-xl border-2 border-slate-200 hover:border-fuchsia-400 hover:bg-fuchsia-50/60 flex flex-col items-center justify-center py-4 gap-1 transition-colors"
              >
                <button
                  type="button"
                  onClick={e => { e.stopPropagation(); setConfirmDeleteId(p.id); }}
                  title="ลบการ์ดนี้"
                  className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-red-500 hover:border-red-500 hover:text-white flex items-center justify-center text-[18px] opacity-0 group-hover:opacity-100 transition-opacity shadow"
                >
                  🗑
                </button>
                <span
                  className={`absolute -top-2 -right-2 w-5 h-5 rounded-full text-[18px] font-black text-white flex items-center justify-center shadow ${
                    p.points >= 0 ? "bg-emerald-500" : "bg-rose-500"
                  }`}
                >
                  {p.points >= 0 ? `+${p.points}` : p.points}
                </span>
                <button onClick={() => onGiveScore(p)} className="flex flex-col items-center gap-1 w-full">
                  <span className="text-2xl leading-none">{p.emoji}</span>
                  <span className="text-[18px] font-black text-slate-600 text-center leading-tight px-1">{p.label}</span>
                </button>
              </div>
            ))}
          </div>

          {addingPreset && (
            <div className="mt-4 rounded-xl border-2 border-fuchsia-200 bg-fuchsia-50/40 p-3 space-y-2">
              <p className="font-black text-fuchsia-700 text-m">เพิ่มการ์ดให้คะแนนใหม่</p>
              <div className="flex gap-2">
                <EmojiPicker value={newEmoji} onChange={setNewEmoji} />
                <input
                  value={newLabel}
                  onChange={e => setNewLabel(e.target.value)}
                  placeholder="เช่น ตอบคำถาม, พูดคำหยาบ"
                  className="flex-1 border-2 border-slate-200 rounded-lg px-3 py-1.5 text-base font-bold bg-white"
                />
                <input
                  type="number"
                  value={newPoints}
                  onChange={e => setNewPoints(Number(e.target.value))}
                  className="w-16 border-2 border-slate-200 rounded-lg px-2 py-1.5 text-base font-bold text-center bg-white"
                />
              </div>
              <div className="flex gap-2">
                <button onClick={submitNewPreset} className="flex-1 py-2 rounded-lg bg-fuchsia-500 hover:bg-fuchsia-600 text-white font-black text-m">
                  บันทึกการ์ด
                </button>
                <button onClick={() => setAddingPreset(false)} className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-500 font-black text-m">
                  ยกเลิก
                </button>
              </div>
            </div>
          )}
          {presetToDelete && (
            <div
              className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4"
              onClick={() => setConfirmDeleteId(null)}
            >
              <div
                className="bg-white rounded-2xl shadow-2xl w-full max-w-xs p-5 text-center"
                onClick={e => e.stopPropagation()}
              >
                <p className="text-3xl mb-2">{presetToDelete.emoji}</p>
                <h4 className="font-black text-slate-800 text-base mb-1">ลบการ์ด "{presetToDelete.label}"?</h4>
                <p className="text-slate-600 text-m font-bold mb-4">การ์ดนี้จะถูกลบออกจากรายการให้คะแนนถาวร</p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setConfirmDeleteId(null)}
                    className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-base"
                  >
                    ยกเลิก
                  </button>
                  <button
                    onClick={() => {
                      onDeletePreset(presetToDelete.id);
                      setConfirmDeleteId(null);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-black text-base"
                  >
                    ลบเลย
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 mt-5">
            <input
              type="number"
              value={customPoints}
              onChange={e => setCustomPoints(Number(e.target.value))}
              className="w-24 border-2 border-slate-200 rounded-xl px-3 py-2.5 text-base font-bold text-center"
            />
            <button
              onClick={() => onGiveScore(null, customPoints)}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 hover:from-fuchsia-600 hover:to-pink-600 text-white font-black text-base shadow"
            >
              Give Score ★
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- แท็บ สุ่มชื่อ ---------------- */

type RandomMode = "circle" | "slide" | "card" | "deck" | "stick";

type WheelEntry = {
  id: string;
  label: string;
  first_name: string;
  avatar_url?: string;
};

const WHEEL_COLORS = [
  "#f472b6", "#a78bfa", "#38bdf8", "#4ade80",
  "#facc15", "#fb923c", "#f87171", "#2dd4bf",
];

const MODE_INFO: Record<RandomMode, { label: string; icon: string; bg: string; text: string }> = {
  circle: { label: "วงเวียนสุ่มชื่อ", icon: "🎡", bg: "bg-amber-50", text: "text-amber-700" },
  slide: { label: "สไลด์สุ่มชื่อ", icon: "🃏", bg: "bg-violet-50", text: "text-violet-700" },
  card: { label: "การ์ดสุ่มชื่อ", icon: "🗂️", bg: "bg-rose-50", text: "text-rose-700" },
  deck: { label: "ไพ่ยิปซีสุ่มชื่อ", icon: "🔮", bg: "bg-teal-50", text: "text-teal-700" },
  stick: { label: "เสี่ยงเซียมซี", icon: "🎋", bg: "bg-red-50", text: "text-red-700" },
};

function buildEntries(students: Student[]): WheelEntry[] {
  return students.map(s => ({
    id: s.id,
    label: `${s.seat_number}. ${s.first_name} ${s.last_name}`,
    first_name: s.first_name,
    avatar_url: s.avatar_url,
  }));
}

/* ---------------- แท็บ สุ่มชื่อ (หลัก) ---------------- */
/* หมายเหตุ: โหมด (mode) ยกไปควบคุมจาก dropdown ของแท็บล่าง "สุ่มชื่อ" ในหน้าหลักแล้ว
   ที่นี่รับ mode มาจาก props แทน ไม่มี dropdown ซ้อนภายในอีก */

function RandomPickerTab({
  students,
  mode,
  onOpenScore,
  scoreModalOpen,
}: {
  students: Student[];
  mode: RandomMode;
  onOpenScore?: (student: Student) => void;
  scoreModalOpen?: boolean;
}) {
  const [entries, setEntries] = useState<WheelEntry[]>(() => buildEntries(students));
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [winner, setWinner] = useState<WheelEntry | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [autoSwap, setAutoSwap] = useState(false);
  const [scoredWinnerId, setScoredWinnerId] = useState<string | null>(null);
  const autoSwapRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setEntries(buildEntries(students));
    setRemovedIds(new Set());
    setWinner(null);
  }, [students]);

  // เมื่อได้ผู้ถูกสุ่มคนใหม่ ให้เคลียร์สถานะ "ให้คะแนนแล้ว" ของรอบก่อนหน้า
  useEffect(() => {
    setScoredWinnerId(null);
  }, [winner?.id]);

  // สลับชื่ออัตโนมัติ: สุ่มสลับลำดับ entries เป็นระยะ ๆ จนกว่าจะกดปิด
  useEffect(() => {
    if (autoSwap) {
      autoSwapRef.current = setInterval(() => {
        setEntries(prev => [...prev].sort(() => Math.random() - 0.5));
      }, 700);
    } else if (autoSwapRef.current) {
      clearInterval(autoSwapRef.current);
      autoSwapRef.current = null;
    }
    return () => {
      if (autoSwapRef.current) {
        clearInterval(autoSwapRef.current);
        autoSwapRef.current = null;
      }
    };
  }, [autoSwap]);

  const pool = useMemo(() => entries.filter(e => !removedIds.has(e.id)), [entries, removedIds]);
  const matchedStudent = useMemo(
    () => (winner ? students.find(s => s.id === winner.id) ?? null : null),
    [winner, students]
  );

  function updateLabel(id: string, label: string) {
    setEntries(prev => prev.map(e => (e.id === id ? { ...e, label } : e)));
  }
  function deleteEntry(id: string) {
    setEntries(prev => prev.filter(e => e.id !== id));
    setRemovedIds(prev => { const n = new Set(prev); n.delete(id); return n; });
  }
  function addEntry() {
    const label = window.prompt("พิมพ์ชื่อที่ต้องการเพิ่มเข้ารายการ");
    if (!label?.trim()) return;
    setEntries(prev => [...prev, { id: `custom-${Date.now()}`, label: label.trim(), first_name: label.trim() }]);
  }
  function resetEntries() {
    setEntries(buildEntries(students));
    setRemovedIds(new Set());
    setWinner(null);
  }
  function clearAllEntries() {
    if (!window.confirm("ล้างรายชื่อทั้งหมดออกจากรายการนี้หรือไม่?")) return;
    setEntries([]);
    setRemovedIds(new Set());
    setWinner(null);
  }
  function removeWinnerFromPool() {
    if (!winner) return;
    setRemovedIds(prev => new Set(prev).add(winner.id));
    setWinner(null);
  }
  function keepWinnerInPool() {
    setWinner(null);
  }
  function giveScoreToWinner() {
    if (matchedStudent && onOpenScore && winner) {
      onOpenScore(matchedStudent);
      setScoredWinnerId(winner.id);
      // หมายเหตุ: ไม่เคลียร์ winner ที่นี่ เพื่อให้การ์ดผลสุ่มยังอยู่ต่อ
      // ครูจะเลือก "เก็บไว้" หรือ "เอาออก" เองอีกทีหลังปิดหน้าต่างให้คะแนน
    }
  }

  return (
    <div className="space-y-3">
      {/* แถบสถานะบาง ๆ ด้านบน: แสดงโหมดปัจจุบัน (เลือกจาก dropdown ของแท็บล่างแล้ว) + จำนวนคนคงเหลือ */}
      <div className="bg-white rounded-2xl border border-slate-200 px-4 py-2.5 flex items-center justify-between flex-wrap gap-2">
        <div className={`flex items-center gap-2 px-4 py-2 rounded-full border-2 border-current font-black text-base ${MODE_INFO[mode].bg} ${MODE_INFO[mode].text}`}>
          <span className="text-xl">{MODE_INFO[mode].icon}</span>
          {MODE_INFO[mode].label}
        </div>
        <span className="text-m text-slate-600 font-bold">เหลือ {pool.length}/{entries.length} คน</span>
      </div>

      {/* ผังหลัก: เกมสุ่ม 75% ซ้าย + กรอบจัดการรายชื่อ 25% ขวา */}
      <div className="flex flex-col lg:flex-row gap-3 items-start">
        <div className="w-full lg:w-[75%] min-h-[60vh] flex items-center justify-center">
          {mode === "circle" && (
            <WheelPicker pool={pool} spinning={spinning} setSpinning={setSpinning} setWinner={setWinner} />
          )}
          {mode === "slide" && (
            <SlidePicker pool={pool} spinning={spinning} setSpinning={setSpinning} setWinner={setWinner} />
          )}
          {mode === "card" && (
            <CardPicker pool={pool} spinning={spinning} setSpinning={setSpinning} setWinner={setWinner} />
          )}
          {mode === "deck" && (
            <DeckPicker pool={pool} spinning={spinning} setSpinning={setSpinning} setWinner={setWinner} removedCount={removedIds.size} />
          )}
          {mode === "stick" && (
            <StickPicker pool={pool} spinning={spinning} setSpinning={setSpinning} setWinner={setWinner} />
          )}
        </div>

        {/* กรอบจัดการรายชื่อ */}
        <div className="w-full lg:w-[25%] shrink-0 bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:sticky lg:top-4 lg:max-h-[75vh]">
          <p className="font-black text-slate-900 text-base mb-3">📋 จัดการรายชื่อ ({entries.length})</p>
          <div className="grid grid-cols-2 gap-2 mb-2">
            <button
              onClick={() => setAutoSwap(v => !v)}
              className={`py-2 rounded-lg font-black text-m transition-colors ${
                autoSwap ? "bg-fuchsia-500 hover:bg-fuchsia-600 text-white" : "bg-slate-100 hover:bg-slate-200 text-slate-600"
              }`}
            >
              🔀 {autoSwap ? "กำลังสลับ..." : "สลับ"}
            </button>
            <button onClick={addEntry} className="py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-black text-m">
              + เพิ่มชื่อ
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 mb-3">
            <button onClick={resetEntries} className="py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-m">
              ↺ รีเซ็ต
            </button>
            <button onClick={clearAllEntries} className="py-2 rounded-lg bg-rose-500 hover:bg-rose-600 text-white font-black text-m">
              🗑 ล้างทั้งหมด
            </button>
          </div>
          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[50vh] lg:max-h-none">
            {entries.length === 0 && (
              <p className="text-center text-slate-300 text-m font-bold py-6">ไม่มีรายชื่อในรายการ</p>
            )}
            {entries.map(e => (
              <div
                key={e.id}
                className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 ${
                  removedIds.has(e.id) ? "bg-slate-50 border-slate-100 opacity-50" : "border-slate-200"
                }`}
              >
                <input
                  value={e.label}
                  onChange={ev => updateLabel(e.id, ev.target.value)}
                  className="flex-1 text-m font-bold border-0 focus:outline-none focus:ring-1 focus:ring-fuchsia-300 rounded px-1 py-1 min-w-0"
                />
                {removedIds.has(e.id) && (
                  <button
                    onClick={() => setRemovedIds(prev => { const n = new Set(prev); n.delete(e.id); return n; })}
                    className="text-[18px] font-black text-emerald-500 whitespace-nowrap"
                  >
                    คืน
                  </button>
                )}
                <button onClick={() => deleteEntry(e.id)} className="text-slate-300 hover:text-red-500 text-m shrink-0">✕</button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ป๊อปอัพผลการสุ่ม กลางจอ — ยังคงอยู่จนกว่าครูจะเลือก "เก็บไว้" หรือ "เอาออก" เอง
          (จะซ่อนชั่วคราวระหว่างที่หน้าต่างให้คะแนนเปิดอยู่ แล้วกลับมาแสดงใหม่หลังปิด) */}
      {winner && !spinning && !scoreModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={keepWinnerInPool}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm p-8 text-center border-4 border-emerald-200" onClick={e => e.stopPropagation()}>
            <p className="text-5xl mb-3">🎉</p>
            {winner.avatar_url ? (
              <img src={winner.avatar_url} className="w-24 h-24 rounded-full object-cover mx-auto border-4 border-emerald-300 mb-3" />
            ) : (
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-emerald-400 to-teal-400 text-white text-3xl font-black flex items-center justify-center mx-auto mb-3">
                {winner.first_name[0]}
              </div>
            )}
            <p className="text-2xl font-black text-slate-800">{winner.label}</p>
            <p className="text-slate-600 text-m font-bold mt-1">คือคนที่ถูกสุ่มเลือก</p>
            {scoredWinnerId === winner.id && (
              <p className="mt-2 inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-600 text-m font-black">✅ ให้คะแนนแล้ว</p>
            )}

            <div className={`grid gap-2 mt-6 ${matchedStudent && onOpenScore ? "grid-cols-3" : "grid-cols-2"}`}>
              <button onClick={keepWinnerInPool} className="py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-m">
                เก็บไว้
              </button>
              {matchedStudent && onOpenScore && (
                <button
                  onClick={giveScoreToWinner}
                  className="py-3 rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 hover:from-fuchsia-600 hover:to-pink-600 text-white font-black text-m"
                >
                  ⭐ ให้คะแนน
                </button>
              )}
              <button onClick={removeWinnerFromPool} className="py-3 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-black text-m">
                🗑 เอาออก
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- โหมดวงเวียน (SVG spinning wheel) ---------------- */

function WheelPicker({
  pool, spinning, setSpinning, setWinner,
}: {
  pool: WheelEntry[];
  spinning: boolean;
  setSpinning: (v: boolean) => void;
  setWinner: (w: WheelEntry | null) => void;
}) {
  const [rotation, setRotation] = useState(0);
  const size = 460;
  const cx = size / 2, cy = size / 2, r = size / 2 - 6;
  const n = pool.length;
  const segAngle = n > 0 ? 360 / n : 0;

  function polar(angleDeg: number, radius: number): [number, number] {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return [cx + radius * Math.cos(rad), cy + radius * Math.sin(rad)];
  }

  function spin() {
    if (spinning || n === 0) return;
    setSpinning(true);
    setWinner(null);
    const winIdx = Math.floor(Math.random() * n);
    const targetMid = winIdx * segAngle + segAngle / 2;
    const remainder = (360 - targetMid) % 360;
    const currentMod = ((rotation % 360) + 360) % 360;
    let delta = remainder - currentMod;
    if (delta <= 0) delta += 360;
    const extraSpins = 6;
    const newRotation = rotation + extraSpins * 360 + delta;
    setRotation(newRotation);
    window.setTimeout(() => {
      playRandomResultSound();
      setWinner(pool[winIdx]);
      setSpinning(false);
    }, 4200);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 flex flex-col items-center gap-6 w-full max-w-3xl">
      {n === 0 ? (
        <p className="text-slate-600 font-bold text-base py-10">ไม่มีนักเรียนในรายการ</p>
      ) : (
        <div className="relative" style={{ width: size, height: size, maxWidth: "100%" }}>
          <div className="absolute left-1/2 -top-1 -translate-x-1/2 z-10 text-4xl drop-shadow" style={{ transform: "translateX(-50%) rotate(180deg)" }}>
            🔻
          </div>
          <svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${size} ${size}`}
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? "transform 4s cubic-bezier(0.17,0.67,0.12,0.99)" : "none",
            }}
          >
            {pool.map((e, i) => {
              const startAngle = i * segAngle;
              const endAngle = (i + 1) * segAngle;
              const [x1, y1] = polar(startAngle, r);
              const [x2, y2] = polar(endAngle, r);
              const largeArc = segAngle > 180 ? 1 : 0;
              const midAngle = startAngle + segAngle / 2;
              const [tx, ty] = polar(midAngle, r * 0.64);
              return (
                <g key={e.id}>
                  <path
                    d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`}
                    fill={WHEEL_COLORS[i % WHEEL_COLORS.length]}
                    stroke="white"
                    strokeWidth={2}
                  />
                  <text
                    x={tx}
                    y={ty}
                    fontSize={13}
                    fontWeight={900}
                    fill="white"
                    textAnchor="middle"
                    transform={`rotate(${midAngle}, ${tx}, ${ty})`}
                  >
                    {e.label.length > 14 ? e.label.slice(0, 13) + "…" : e.label}
                  </text>
                </g>
              );
            })}
          </svg>
          <button
            onClick={spin}
            disabled={spinning}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full bg-white border-4 border-fuchsia-400 shadow-lg font-black text-fuchsia-600 text-base disabled:opacity-60"
          >
            {spinning ? "..." : "หมุน"}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- โหมดสไลด์ (การ์ดเลื่อนไปด้านข้าง) ---------------- */

function SlidePicker({
  pool, spinning, setSpinning, setWinner,
}: {
  pool: WheelEntry[];
  spinning: boolean;
  setSpinning: (v: boolean) => void;
  setWinner: (w: WheelEntry | null) => void;
}) {
  const [speed, setSpeed] = useState<"slow" | "fast">("slow");
  const [offset, setOffset] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const CARD_W = 120, GAP = 14, STEP = CARD_W + GAP, REPEATS = 10;

  const track = useMemo(() => Array.from({ length: REPEATS }, () => pool).flat(), [pool]);

  function spin() {
    if (spinning || pool.length === 0) return;
    setSpinning(true);
    setWinner(null);
    const winIdx = Math.floor(Math.random() * pool.length);
    const occurrence = pool.length * (REPEATS - 2) + winIdx;
    const containerWidth = containerRef.current?.clientWidth ?? 800;
    const center = containerWidth / 2;
    const targetOffset = -(occurrence * STEP + CARD_W / 2 - center);
    setOffset(targetOffset);
    const duration = speed === "fast" ? 1800 : 4000;
    window.setTimeout(() => {
      playRandomResultSound();
      setWinner(pool[winIdx]);
      setSpinning(false);
    }, duration);
  }

  function restart() {
    setOffset(0);
    setWinner(null);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 w-full">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex gap-2">
          <button onClick={() => setSpeed("slow")} className={`px-4 py-2 rounded-lg font-black text-base ${speed === "slow" ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"}`}>ช้า</button>
          <button onClick={() => setSpeed("fast")} className={`px-4 py-2 rounded-lg font-black text-base ${speed === "fast" ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"}`}>ไว</button>
        </div>
        <button onClick={restart} className="px-3 py-2 rounded-lg bg-slate-100 text-slate-500 font-black text-m">↺ เริ่มใหม่</button>
      </div>

      <div className="relative h-44 overflow-hidden rounded-xl bg-slate-50" ref={containerRef}>
        <div className="absolute left-1/2 top-0 bottom-0 w-1 bg-emerald-400 z-10 -translate-x-1/2" />
        <div
          className="absolute inset-y-0 left-0 flex items-center gap-3.5 px-2"
          style={{
            transform: `translateX(${offset}px)`,
            transition: spinning ? `transform ${speed === "fast" ? 1.8 : 4}s cubic-bezier(0.15,0.65,0.15,1)` : "none",
          }}
        >
          {track.map((e, i) => (
            <div key={i} style={{ width: CARD_W }} className="shrink-0 h-36 rounded-xl border-2 border-slate-200 bg-white flex flex-col items-center justify-center text-center px-1">
              {e.avatar_url ? (
                <img src={e.avatar_url} className="w-14 h-14 rounded-full object-cover" />
              ) : (
                <div className="w-14 h-14 rounded-full bg-gradient-to-br from-sky-400 to-blue-400 text-white text-xlfont-black flex items-center justify-center">
                  {e.first_name[0]}
                </div>
              )}
              <p className="text-m font-black text-slate-600 mt-2 truncate w-full">{e.label}</p>
            </div>
          ))}
        </div>
      </div>

      {pool.length === 0 && <p className="text-center text-slate-600 text-base font-bold mt-3">ไม่มีนักเรียนในรายการ</p>}

      <button
        onClick={spin}
        disabled={spinning || pool.length === 0}
        className="w-full mt-5 py-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-600 text-white font-black text-xl"
      >
        {spinning ? "กำลังสุ่ม..." : "🃏 สุ่มชื่อ"}
      </button>
    </div>
  );
}

/* ---------------- โหมดการ์ด (คลิกใบไหน เปิดใบนั้นได้เลย) ---------------- */

function CardPicker({
  pool, spinning, setSpinning, setWinner,
}: {
  pool: WheelEntry[];
  spinning: boolean;
  setSpinning: (v: boolean) => void;
  setWinner: (w: WheelEntry | null) => void;
}) {
  const [displayList, setDisplayList] = useState<WheelEntry[]>(pool);
  const [flippedId, setFlippedId] = useState<string | null>(null);

  useEffect(() => {
    setDisplayList(pool);
    setFlippedId(null);
  }, [pool]);

  function shuffle() {
    if (spinning) return;
    setFlippedId(null);
    setWinner(null);
    setDisplayList(prev => [...prev].sort(() => Math.random() - 0.5));
  }

  // คลิกใบไหน ใบนั้นเปิดได้เลย (ไม่ต้องกดปุ่มเปิดไพ่แยกอีก)
  function pickCard(entry: WheelEntry) {
    if (spinning || flippedId) return;
    setSpinning(true);
    setWinner(null);
    setFlippedId(entry.id);
    window.setTimeout(() => {
      playRandomResultSound();
      setWinner(entry);
      setSpinning(false);
    }, 600);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 w-full">
      <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-3 mb-5">
        {displayList.map(e => {
          const isFlipped = flippedId === e.id;
          return (
            <div
              key={e.id}
              className="relative h-28 cursor-pointer"
              style={{ perspective: "600px" }}
              onClick={() => pickCard(e)}
            >
              <div
                className="absolute inset-0 rounded-xl transition-transform duration-500"
                style={{ transformStyle: "preserve-3d", transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)" }}
              >
                <div
                  className="absolute inset-0 rounded-xl bg-gradient-to-br from-fuchsia-400 to-purple-400 flex items-center justify-center text-white text-3xl hover:brightness-110"
                  style={{ backfaceVisibility: "hidden" }}
                >
                  🎴
                </div>
                <div
                  className="absolute inset-0 rounded-xl bg-white border-2 border-emerald-300 flex flex-col items-center justify-center px-1"
                  style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
                >
                  {e.avatar_url ? (
                    <img src={e.avatar_url} className="w-10 h-10 rounded-full object-cover" />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-emerald-400 text-white text-base font-black flex items-center justify-center">
                      {e.first_name[0]}
                    </div>
                  )}
                  <p className="text-[18px] font-black text-slate-600 mt-1 truncate w-full text-center">{e.label}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {pool.length === 0 && <p className="text-center text-slate-600 text-base font-bold py-6">ไม่มีนักเรียนในรายการ</p>}

      <button
        onClick={shuffle}
        disabled={spinning || pool.length === 0}
        className="w-full py-4 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 font-black"
      >
        🔀 สับไพ่
      </button>
    </div>
  );
}

/* ---------------- โหมดไพ่ยิปซี (สับแล้วกางเป็นครึ่งวงกลม เม้าท์ชี้แล้วยกขึ้น คลิกแล้วเปิด) ---------------- */

function DeckPicker({
  pool, spinning, setSpinning, setWinner, removedCount,
}: {
  pool: WheelEntry[];
  spinning: boolean;
  setSpinning: (v: boolean) => void;
  setWinner: (w: WheelEntry | null) => void;
  removedCount: number;
}) {
  const [order, setOrder] = useState<WheelEntry[]>(pool);
  const [fanned, setFanned] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [flippedId, setFlippedId] = useState<string | null>(null);
  const fanRef = useRef<HTMLDivElement>(null);
  const [fanWidth, setFanWidth] = useState(1000);

  useEffect(() => {
    setOrder(pool);
    setFanned(false);
    setFlippedId(null);
  }, [pool]);

  // วัดความกว้างจริงของกรอบพื้นที่กางไพ่ เพื่อคำนวณรัศมีให้พัดไพ่กว้างเต็มกรอบเสมอ (responsive)
  useEffect(() => {
    function measure() {
      if (fanRef.current) setFanWidth(fanRef.current.clientWidth);
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [fanned, order.length]);

  function shuffleDeck() {
    if (spinning) return;
    setFlippedId(null);
    setWinner(null);
    setOrder([...pool].sort(() => Math.random() - 0.5));
    setFanned(true);
  }

  function resetDeck() {
    setFanned(false);
    setFlippedId(null);
    setOrder(pool);
  }

  // คลิกใบไหนในกอง ใบนั้นถูกดึงออกมาเปิด
  function pickCard(entry: WheelEntry) {
    if (spinning || flippedId) return;
    setSpinning(true);
    setWinner(null);
    setFlippedId(entry.id);
    window.setTimeout(() => {
      playRandomResultSound();
      setWinner(entry);
      setOrder(prev => prev.filter(e => e.id !== entry.id));
      setSpinning(false);
    }, 700);
  }

  const stackCount = Math.max(1, Math.min(order.length, 7));

  // ขนาดการ์ด: คงเดิม (ผู้ใช้ยืนยันว่าโอเคแล้ว)
  const cardW = fanWidth < 640 ? 88 : fanWidth < 1024 ? 116 : 148;
  const cardH = cardW * 1.55;

  // มุมรวมของพัดไพ่: ลดความโค้งลงจากเดิม ไม่กางกว้างจนเกินไป
  const fanCount = order.length;
  const totalSpread = Math.min(112, Math.max(28, fanCount * 6));
  const maxAngleRad = ((totalSpread / 2) * Math.PI) / 180;

  // รัศมีของพัดไพ่: คำนวณแบบกันไพ่ล้นกรอบซ้าย/ขวา โดยคิดรวมความกว้างของการ์ดที่หมุนแล้วด้วย ไม่ใช่แค่จุดหมุน
  const pad = 16;
  const cornerReach = maxAngleRad > 0
    ? cardH * Math.sin(maxAngleRad) + (cardW / 2) * Math.cos(maxAngleRad)
    : cardW / 2;
  const maxRadiusFit = maxAngleRad > 0
    ? Math.max(60, (fanWidth / 2 - pad - cornerReach) / Math.sin(maxAngleRad))
    : fanWidth;
  const radius = Math.min(fanWidth * 0.4, 480, maxRadiusFit);
  const fanHeight = Math.round(radius + cardH * 0.85);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 flex flex-col items-center gap-6 w-full">
      <div className="flex items-center gap-8">
        <div className="text-center">
          <p className="text-m font-black text-emerald-600">ในกอง</p>
          <p className="text-2xl font-black text-slate-900">{order.length}</p>
        </div>
        <div className="text-center">
          <p className="text-m font-black text-rose-500">ดึงออกแล้ว</p>
          <p className="text-2xl font-black text-slate-900">{removedCount}</p>
        </div>
      </div>

      {!fanned ? (
        // สถานะเริ่มต้น: ไพ่เรียงกันเป็นกอง
        <div className="relative h-56 w-40 flex items-center justify-center">
          {order.length === 0 ? (
            <p className="text-slate-300 font-bold text-base text-center px-4">กองไพ่หมดแล้ว<br />กด "สับไพ่" เพื่อเริ่มใหม่</p>
          ) : (
            Array.from({ length: stackCount }).map((_, i) => (
              <div
                key={i}
                className="absolute w-32 h-48 rounded-2xl border-2 border-white shadow-lg bg-gradient-to-br from-indigo-400 via-purple-500 to-fuchsia-500 flex items-center justify-center text-white text-5xl"
                style={{
                  transform: `translate(${i * 2}px, ${-i * 2.5}px) rotate(${(i - stackCount / 2) * 1.5}deg)`,
                  zIndex: stackCount - i,
                }}
              >
                {i === 0 ? "🔮" : ""}
              </div>
            ))
          )}
        </div>
      ) : (
        // สถานะกางไพ่: กางเป็นรูปพัดครึ่งวงกลม กว้างเต็มกรอบพื้นที่จริง (วัดความกว้างจาก fanRef)
        <div ref={fanRef} className="relative w-full" style={{ height: fanHeight }}>
          {order.length === 0 && (
            <p className="absolute inset-0 flex items-center justify-center text-slate-300 font-bold text-base text-center px-4">
              กองไพ่หมดแล้ว<br />กด "สับไพ่" เพื่อเริ่มใหม่
            </p>
          )}
          {order.map((e, i) => {
            const n = order.length;
            const mid = (n - 1) / 2;
            const spread = n > 1 ? totalSpread / (n - 1) : 0;
            const angle = (i - mid) * spread;
            const rad = (angle * Math.PI) / 180;
            const dx = Math.sin(rad) * radius;
            const dy = Math.cos(rad) * radius;
            const isHover = hoverId === e.id;
            const isFlipped = flippedId === e.id;
            return (
              <div
                key={e.id}
                onMouseEnter={() => setHoverId(e.id)}
                onMouseLeave={() => setHoverId(null)}
                onClick={() => pickCard(e)}
                className="absolute bottom-0 cursor-pointer transition-transform duration-300"
                style={{
                  left: `calc(50% + ${dx}px)`,
                  bottom: `${dy}px`,
                  transform: `translateX(-50%) rotate(${angle}deg) ${isHover && !isFlipped ? "translateY(-40px)" : ""}`,
                  transformOrigin: "bottom center",
                  zIndex: isHover ? 100 : i,
                }}
              >
                <div className="relative" style={{ width: cardW, height: cardH, perspective: "600px" }}>
                  <div
                    className="absolute inset-0 rounded-2xl transition-transform duration-500"
                    style={{ transformStyle: "preserve-3d", transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)" }}
                  >
                    <div
                      className="absolute inset-0 rounded-2xl border-2 border-white shadow-lg bg-gradient-to-br from-indigo-400 via-purple-500 to-fuchsia-500 flex items-center justify-center text-white"
                      style={{ backfaceVisibility: "hidden", fontSize: cardW * 0.32 }}
                    >
                      🔮
                    </div>
                    <div
                      className="absolute inset-0 rounded-2xl border-2 border-emerald-300 bg-white flex flex-col items-center justify-center px-2"
                      style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
                    >
                      {e.avatar_url ? (
                        <img src={e.avatar_url} className="rounded-full object-cover" style={{ width: cardW * 0.4, height: cardW * 0.4 }} />
                      ) : (
                        <div
                          className="rounded-full bg-emerald-400 text-white font-black flex items-center justify-center"
                          style={{ width: cardW * 0.4, height: cardW * 0.4, fontSize: cardW * 0.16 }}
                        >
                          {e.first_name[0]}
                        </div>
                      )}
                      <p className="font-black text-slate-600 mt-2 truncate w-full text-center" style={{ fontSize: cardW * 0.1 }}>{e.label}</p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex gap-3 w-full max-w-xs">
        <button
          onClick={shuffleDeck}
          disabled={spinning || pool.length === 0}
          className="flex-1 py-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 font-black text-base"
        >
          🔀 สับไพ่
        </button>
        {fanned && (
          <button
            onClick={resetDeck}
            className="flex-1 py-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-black text-base"
          >
            📥 รวมกอง
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------------- โหมดเสี่ยงเซียมซี (เขย่ากระบอก แล้วแตะไม้ที่โผล่ขึ้นมาเพื่อเปิดผล) ---------------- */

function StickPicker({
  pool, spinning, setSpinning, setWinner,
}: {
  pool: WheelEntry[];
  spinning: boolean;
  setSpinning: (v: boolean) => void;
  setWinner: (w: WheelEntry | null) => void;
}) {
  const STICK_COUNT = 18;
  const [shaking, setShaking] = useState(false);
  const [shakeDeg, setShakeDeg] = useState(0);
  const [poppedIdx, setPoppedIdx] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [drawnEntry, setDrawnEntry] = useState<WheelEntry | null>(null);

  useEffect(() => {
    setPoppedIdx(null);
    setRevealed(false);
    setDrawnEntry(null);
    setShaking(false);
  }, [pool]);

  useEffect(() => {
    if (!shaking) return;
    const iv = setInterval(() => setShakeDeg(Math.random() * 8 - 4), 55);
    return () => clearInterval(iv);
  }, [shaking]);

  function shakeCup() {
    if (spinning || pool.length === 0) return;
    setSpinning(true);
    setShaking(true);
    setWinner(null);
    setPoppedIdx(null);
    setRevealed(false);
    setDrawnEntry(null);
    window.setTimeout(() => {
      setShaking(false);
      setShakeDeg(0);
      setPoppedIdx(Math.floor(Math.random() * STICK_COUNT));
      setSpinning(false);
    }, 1300);
  }

  function drawStick() {
    if (spinning || poppedIdx === null || revealed || pool.length === 0) return;
    setSpinning(true);
    const entry = pool[Math.floor(Math.random() * pool.length)];
    setDrawnEntry(entry);
    setRevealed(true);
    window.setTimeout(() => {
      playRandomResultSound();
      setWinner(entry);
      setSpinning(false);
    }, 650);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 flex flex-col items-center gap-6 w-full max-w-2xl">
      {pool.length === 0 ? (
        <p className="text-slate-600 font-bold text-base py-10">ไม่มีนักเรียนในรายการ</p>
      ) : (
        <>
          <p className="text-slate-600 text-m font-bold text-center -mb-2">
            🎋 เขย่ากระบอกให้ไม้เซียมซีโผล่ขึ้นมา 1 อัน แล้วแตะที่ไม้นั้นเพื่อเปิดดูว่าใครถูกเลือก
          </p>
          <div
            className="relative"
            style={{ transform: `rotate(${shakeDeg}deg)`, transition: shaking ? "none" : "transform 0.2s" }}
          >
            <div className="relative w-56 h-64 flex items-end justify-center">
              {/* ไม้เซียมซีในกระบอก */}
              <div className="absolute bottom-6 flex items-end justify-center" style={{ width: 210 }}>
                {Array.from({ length: STICK_COUNT }).map((_, i) => {
                  const isPopped = poppedIdx === i;
                  const angle = (i - STICK_COUNT / 2) * 2.4;
                  const baseHeight = 132 + (i % 5) * 6;
                  return (
                    <div
                      key={i}
                      onClick={isPopped && !revealed ? drawStick : undefined}
                      className={`shrink-0 rounded-t-full border border-amber-700/40 shadow-sm transition-all duration-500 ${
                        isPopped ? "cursor-pointer" : ""
                      }`}
                      style={{
                        width: 7,
                        height: isPopped ? baseHeight + 55 : baseHeight,
                        marginLeft: i === 0 ? 0 : -3,
                        background: "linear-gradient(180deg,#fde68a 0%,#d9a441 70%,#b9812a 100%)",
                        transform: `rotate(${angle}deg) translateY(${isPopped ? -30 : 0}px)`,
                        zIndex: isPopped ? 50 : i,
                        boxShadow: isPopped ? "0 0 16px rgba(251,191,36,0.95)" : undefined,
                      }}
                    />
                  );
                })}
              </div>
              {/* ตัวกระบอกเซียมซี */}
              <div className="relative w-44 h-40 rounded-b-3xl rounded-t-xl bg-gradient-to-b from-red-500 to-red-700 border-4 border-yellow-400 shadow-xl flex items-start justify-center overflow-hidden">
                <div className="mt-3 text-yellow-200 text-2xl font-black tracking-widest" style={{ writingMode: "vertical-rl" }}>
                  籤
                </div>
              </div>
            </div>
          </div>

          {poppedIdx !== null && !revealed && (
            <p className="text-amber-600 font-black text-base animate-pulse">👆 มีไม้เซียมซีโผล่ขึ้นมาแล้ว แตะที่ไม้เพื่อเปิดดูผล</p>
          )}

          {revealed && drawnEntry && (
            <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-6 py-4 text-center shadow-inner">
              {drawnEntry.avatar_url ? (
                <img src={drawnEntry.avatar_url} className="w-16 h-16 rounded-full object-cover mx-auto border-2 border-white shadow" />
              ) : (
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-amber-400 to-red-400 text-white text-xl font-black flex items-center justify-center mx-auto shadow-inner">
                  {drawnEntry.first_name[0]}
                </div>
              )}
              <p className="font-black text-slate-900 text-base mt-2">{drawnEntry.label}</p>
            </div>
          )}

          <button
            onClick={shakeCup}
            disabled={spinning}
            className="w-full max-w-xs py-4 rounded-xl bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-600 hover:to-amber-600 disabled:opacity-60 text-white font-black text-xlshadow"
          >
            {shaking ? "กำลังเขย่า..." : "🎋 เขย่ากระบอกเซียมซี"}
          </button>
        </>
      )}
    </div>
  );
}

/* ---------------- แท็บ เครื่องมือ (จับเวลาลอย / ตรวจจับเสียงดัง / จัดกลุ่ม) ---------------- */

const SENSITIVITY_MODES: { key: string; label: string; threshold: number }[] = [
  { key: "silent", label: "Silent", threshold: 25 },
  { key: "whisper", label: "Whisper", threshold: 40 },
  { key: "group", label: "Group", threshold: 55 },
  { key: "party", label: "Party", threshold: 75 },
];

/* ---------------- ตัวจับเวลาลอย: ย่อ/ขยาย/เต็มจอ/ลากย้ายได้ ใช้งานได้ทุกแท็บ ---------------- */

function FloatingTimer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [minimized, setMinimized] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [position, setPosition] = useState({ x: 24, y: 96 });
  const [minutesInput, setMinutesInput] = useState(0);
  const [secondsInput, setSecondsInput] = useState(10);
  const [remaining, setRemaining] = useState(10);
  const [running, setRunning] = useState(false);
  const dragInfo = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    if (!running) return;
    const iv = setInterval(() => {
      setRemaining(r => {
        if (r <= 1) {
          setRunning(false);
          playBellSound();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [running]);

  function applyCustomTime() {
    const total = Math.max(0, minutesInput) * 60 + Math.max(0, Math.min(59, secondsInput));
    setRemaining(total);
    setRunning(false);
  }
  function addSeconds(sec: number) {
    setRemaining(r => Math.max(0, r + sec));
  }
  function resetTimer() {
    const total = Math.max(0, minutesInput) * 60 + Math.max(0, Math.min(59, secondsInput));
    setRemaining(total);
    setRunning(false);
  }

  function onDragStart(e: any) {
    if (fullscreen) return;
    dragInfo.current = { startX: e.clientX, startY: e.clientY, origX: position.x, origY: position.y };
    window.addEventListener("mousemove", onDragMove);
    window.addEventListener("mouseup", onDragEnd);
  }
  function onDragMove(e: MouseEvent) {
    if (!dragInfo.current) return;
    const dx = e.clientX - dragInfo.current.startX;
    const dy = e.clientY - dragInfo.current.startY;
    setPosition({ x: Math.max(0, dragInfo.current.origX + dx), y: Math.max(0, dragInfo.current.origY + dy) });
  }
  function onDragEnd() {
    dragInfo.current = null;
    window.removeEventListener("mousemove", onDragMove);
    window.removeEventListener("mouseup", onDragEnd);
  }
  useEffect(() => () => {
    window.removeEventListener("mousemove", onDragMove);
    window.removeEventListener("mouseup", onDragEnd);
  }, []);

  if (!open) return null;

  const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = String(remaining % 60).padStart(2, "0");

  // สถานะย่อ: ลอยเป็นวงกลมมุมจอ กดเพื่อขยายกลับ ใช้งานได้ต่อเนื่องแม้สลับแท็บ/เมนูอื่น
  if (minimized) {
    return (
      <button
        onClick={() => setMinimized(false)}
        className="fixed bottom-24 right-5 z-[75] w-16 h-16 rounded-full bg-gradient-to-br from-cyan-400 to-sky-500 text-white shadow-2xl flex flex-col items-center justify-center font-black hover:scale-105 transition-transform"
        title="เปิดตัวจับเวลา"
      >
        <span className="text-[18px] leading-none">⏱️</span>
        <span className="tabular-nums text-m leading-tight">{mm}:{ss}</span>
      </button>
    );
  }

  const wrapperClass = fullscreen
    ? "fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
    : "fixed z-[75]";
  const wrapperStyle = fullscreen ? {} : { left: position.x, top: position.y };

  return (
    <div className={wrapperClass} style={wrapperStyle}>
      <div className={`bg-gradient-to-br from-cyan-400 to-sky-500 rounded-3xl shadow-2xl p-4 ${fullscreen ? "w-full max-w-sm" : "w-72"}`}>
        <div className="flex items-center justify-between mb-3 cursor-move select-none" onMouseDown={onDragStart}>
          <p className="text-white font-black text-base flex items-center gap-1.5">⏱️ จับเวลา</p>
          <div className="flex items-center gap-1.5">
            <button onClick={() => setFullscreen(v => !v)} title={fullscreen ? "ย่อกลับ" : "เต็มจอ"} className="w-7 h-7 rounded-lg bg-white/25 hover:bg-white/40 text-white flex items-center justify-center text-m">
              {fullscreen ? "⤡" : "⤢"}
            </button>
            {!fullscreen && (
              <button onClick={() => setMinimized(true)} title="ย่อ" className="w-7 h-7 rounded-lg bg-white/25 hover:bg-white/40 text-white flex items-center justify-center text-m">
                –
              </button>
            )}
            <button onClick={onClose} title="ปิด" className="w-7 h-7 rounded-lg bg-white/25 hover:bg-white/40 text-white flex items-center justify-center text-m">
              ✕
            </button>
          </div>
        </div>

        <div className={`bg-cyan-50 rounded-2xl text-center tabular-nums font-black mb-3 ${fullscreen ? "py-10 text-7xl" : "py-6 text-5xl"} ${remaining === 0 ? "text-red-500" : "text-slate-800"}`}>
          {mm}:{ss}
        </div>

        <div className="flex items-center justify-center gap-3 mb-3">
          <button
            onClick={() => setRunning(r => !r)}
            disabled={remaining === 0}
            className="w-12 h-12 rounded-full bg-white text-emerald-500 flex items-center justify-center text-xl shadow disabled:opacity-50"
          >
            {running ? "⏸" : "▶"}
          </button>
          <button onClick={resetTimer} className="w-12 h-12 rounded-full bg-white text-red-500 flex items-center justify-center text-xl shadow">
            ↻
          </button>
        </div>

        <div className="flex items-center justify-center gap-2 mb-3">
          <span className="text-white/90 text-[18px] font-black">SEC:</span>
          {[5, 10, 30].map(s => (
            <button key={s} onClick={() => addSeconds(s)} className="px-2.5 py-1 rounded-lg bg-white/25 hover:bg-white/40 text-white text-[18px] font-black">
              +{s}s
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="bg-white rounded-xl px-2 py-1.5 flex items-center justify-between">
            <button onClick={() => setMinutesInput(m => Math.max(0, m - 1))} className="text-slate-600 font-black px-1">–</button>
            <span className="text-[18px] font-black text-slate-600">Minutes: {minutesInput}</span>
            <button onClick={() => setMinutesInput(m => m + 1)} className="text-slate-600 font-black px-1">+</button>
          </div>
          <div className="bg-white rounded-xl px-2 py-1.5 flex items-center justify-between">
            <button onClick={() => setSecondsInput(s => Math.max(0, s - 5))} className="text-slate-600 font-black px-1">–</button>
            <span className="text-[18px] font-black text-slate-600">Seconds: {secondsInput}</span>
            <button onClick={() => setSecondsInput(s => Math.min(59, s + 5))} className="text-slate-600 font-black px-1">+</button>
          </div>
        </div>
        <button onClick={applyCustomTime} className="w-full mt-2 py-2 rounded-xl bg-white/90 hover:bg-white text-sky-600 font-black text-m">
          ตั้งเวลาใหม่
        </button>
      </div>
    </div>
  );
}

/* ---------------- ตัวตรวจจับเสียงดัง: กราฟ + บันทึกเหตุการณ์ + โหมดความไว ---------------- */

function NoiseDetectorPanel({ onClose }: { onClose: () => void }) {
  const [active, setActive] = useState(false);
  const [level, setLevel] = useState(0);
  const [history, setHistory] = useState<number[]>([]);
  const [modeKey, setModeKey] = useState<string>("group");
  const [customThreshold, setCustomThreshold] = useState(60);
  const [sustainSec, setSustainSec] = useState(0);
  const [log, setLog] = useState<{ time: string; level: number; limit: number }[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const sampleIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sustainIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const levelRef = useRef(0);

  const threshold = modeKey === "custom" ? customThreshold : (SENSITIVITY_MODES.find(m => m.key === modeKey)?.threshold ?? 55);
  const thresholdRef = useRef(threshold);
  useEffect(() => { thresholdRef.current = threshold; }, [threshold]);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      function loop() {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        const pct = Math.min(100, Math.round((avg / 255) * 100));
        levelRef.current = pct;
        setLevel(pct);
        rafRef.current = requestAnimationFrame(loop);
      }
      loop();
      setActive(true);

      sampleIntervalRef.current = setInterval(() => {
        setHistory(prev => {
          const next = [...prev, levelRef.current];
          return next.length > 48 ? next.slice(next.length - 48) : next;
        });
      }, 300);

      sustainIntervalRef.current = setInterval(() => {
        setSustainSec(prev => {
          if (levelRef.current > thresholdRef.current) {
            const next = prev + 1;
            if (next >= 5) {
              playBellSound();
              const now = new Date();
              const timeStr = now.toLocaleTimeString("th-TH", { hour12: false });
              setLog(l => [{ time: timeStr, level: levelRef.current, limit: thresholdRef.current }, ...l].slice(0, 20));
              return 0;
            }
            return next;
          }
          return 0;
        });
      }, 1000);
    } catch {
      alert("ไม่สามารถเข้าถึงไมโครโฟนได้ กรุณาอนุญาตการใช้งานไมค์");
    }
  }

  function stop() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (sampleIntervalRef.current) clearInterval(sampleIntervalRef.current);
    if (sustainIntervalRef.current) clearInterval(sustainIntervalRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    setActive(false);
    setLevel(0);
    setSustainSec(0);
  }

  useEffect(() => () => stop(), []);

  return (
    <div className="fixed inset-0 z-[65] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5">
          <div>
            <h3 className="font-black text-slate-800 text-2xl flex items-center gap-2">🔊 Noise Detector</h3>
            {sustainSec > 0 && (
              <p className="text-amber-500 font-bold text-m mt-1 flex items-center gap-1">⚠️ Getting loud... {sustainSec}s</p>
            )}
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center">✕</button>
        </div>

        <div className="flex flex-col lg:flex-row gap-4 p-6">
          {/* กราฟระดับเสียง */}
          <div className="flex-1 relative rounded-2xl bg-slate-50 border border-slate-100 h-64 sm:h-80 overflow-hidden">
            <div className="absolute left-0 right-0 border-t-2 border-dashed border-red-300" style={{ top: `${100 - threshold}%` }}>
              <span className="absolute right-2 -top-5 text-[18px] font-black text-red-400 bg-red-50 px-1.5 py-0.5 rounded">Limit: {threshold}%</span>
            </div>
            <div className="absolute inset-0 flex items-end gap-1 px-3 pb-3">
              {history.length === 0 && (
                <p className="w-full text-center text-slate-300 font-bold text-base self-center">กดเริ่มตรวจจับเพื่อดูกราฟเสียง</p>
              )}
              {history.map((h, i) => (
                <div
                  key={i}
                  className={`flex-1 rounded-t-sm transition-all ${h > threshold ? "bg-red-400" : "bg-sky-300"}`}
                  style={{ height: `${Math.max(2, h)}%` }}
                />
              ))}
            </div>
          </div>

          {/* บันทึกเหตุการณ์เสียงดัง */}
          <div className="w-full lg:w-72 shrink-0 rounded-2xl border border-slate-100 bg-white flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <p className="font-black text-slate-900 text-base flex items-center gap-1.5">🕓 Noise Log</p>
              <button onClick={() => setLog([])} className="text-red-400 hover:text-red-500 text-m font-black flex items-center gap-1">🗑 Clear</button>
            </div>
            <div className="flex-1 overflow-y-auto max-h-64">
              <div className="grid grid-cols-3 gap-2 px-4 py-2 text-[18px] font-black text-slate-600">
                <span>Time</span><span className="text-center">Level</span><span className="text-right">Limit</span>
              </div>
              {log.length === 0 ? (
                <p className="text-center text-slate-300 text-m font-bold py-8">ยังไม่มีบันทึกเสียงดัง</p>
              ) : (
                log.map((l, i) => (
                  <div key={i} className="grid grid-cols-3 gap-2 px-4 py-1.5 text-m font-bold">
                    <span className="text-slate-500">{l.time}</span>
                    <span className="text-center text-red-500 font-black">{l.level}%</span>
                    <span className="text-right text-slate-600">{l.limit}%</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* แถบควบคุมด้านล่าง */}
        <div className="flex flex-col sm:flex-row items-center gap-4 px-6 py-5 border-t border-slate-100 bg-slate-50">
          <button
            onClick={active ? stop : start}
            className={`px-6 py-3 rounded-2xl font-black text-base text-white shrink-0 flex items-center gap-2 ${active ? "bg-red-500 hover:bg-red-600" : "bg-emerald-500 hover:bg-emerald-600"}`}
          >
            {active ? "🔇 STOP" : "🎙️ START"}
          </button>

          <div className="flex-1 w-full">
            <p className="text-[18px] font-black text-slate-600 mb-1.5 flex items-center gap-1">⚙️ Sensitivity Mode</p>
            <div className="flex items-center gap-2 flex-wrap">
              {SENSITIVITY_MODES.map(m => (
                <button
                  key={m.key}
                  onClick={() => setModeKey(m.key)}
                  className={`px-4 py-2 rounded-xl font-black text-m ${modeKey === m.key ? "bg-blue-500 text-white" : "bg-white border border-slate-200 text-slate-500 hover:bg-slate-100"}`}
                >
                  {m.label}
                </button>
              ))}
              <button
                onClick={() => setModeKey("custom")}
                className={`px-4 py-2 rounded-xl font-black text-m ${modeKey === "custom" ? "bg-blue-500 text-white" : "bg-white border border-slate-200 text-slate-500 hover:bg-slate-100"}`}
              >
                Custom
              </button>
              {modeKey === "custom" && (
                <input
                  type="range" min={10} max={95} value={customThreshold}
                  onChange={e => setCustomThreshold(Number(e.target.value))}
                  className="w-28"
                />
              )}
            </div>
          </div>

          <div className="flex flex-col items-center gap-1 shrink-0">
            <p className="text-[18px] font-black text-slate-600">Volume</p>
            <div className="w-4 h-20 rounded-full bg-slate-200 overflow-hidden flex flex-col-reverse">
              <div className={`w-full transition-all ${level > threshold ? "bg-red-400" : "bg-emerald-400"}`} style={{ height: `${level}%` }} />
            </div>
            <p className="text-[18px] font-black text-slate-600">{level}%</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function GroupingBox({ students }: { students: Student[] }) {
  const [numGroups, setNumGroups] = useState(4);
  const [groups, setGroups] = useState<Student[][]>([]);

  function generate() {
    const shuffled = [...students].sort(() => Math.random() - 0.5);
    const result: Student[][] = Array.from({ length: numGroups }, () => []);
    shuffled.forEach((s, i) => result[i % numGroups].push(s));
    setGroups(result);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4">
      <p className="font-black text-slate-900 text-base mb-3">👨‍👩‍👧‍👦 สร้างกลุ่ม</p>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-m font-bold text-slate-500">จำนวนกลุ่ม</span>
        <input type="number" min={2} max={Math.max(2, students.length)} value={numGroups}
          onChange={e => setNumGroups(Math.max(2, Number(e.target.value) || 2))}
          className="w-16 border-2 border-slate-200 rounded-lg px-2 py-1 text-base font-bold text-center" />
        <button onClick={generate} disabled={students.length === 0}
          className="ml-auto px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-200 text-white font-black text-m">
          🔀 สุ่มแบ่งกลุ่ม
        </button>
      </div>
      {groups.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {groups.map((g, i) => (
            <div key={i} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
              <p className="text-m font-black text-emerald-600 mb-1.5">กลุ่มที่ {i + 1} ({g.length} คน)</p>
              <div className="space-y-1">
                {g.map(s => (
                  <p key={s.id} className="text-m font-bold text-slate-600 truncate">• {s.first_name} {s.last_name}</p>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* แถบเครื่องมือ: จัดเป็นแถวเดียว 3 ช่อง เลือกกดเครื่องมือไหนก็ได้
   - จับเวลา: เปิดวิดเจ็ตลอย (FloatingTimer) ที่หน้าเพจหลัก ใช้ต่อได้แม้สลับแท็บ/เมนูอื่น
   - ตรวจจับเสียงดัง / สร้างกลุ่ม: เปิดแผงเครื่องมือด้านล่างในแท็บนี้ */
function ToolsTab({ students, onOpenTimer }: { students: Student[]; onOpenTimer: () => void }) {
  const [activeTool, setActiveTool] = useState<"noise" | "group" | null>(null);

  const TOOL_CARDS: { key: "timer" | "noise" | "group"; label: string; icon: string; bg: string }[] = [
    { key: "timer", label: "จับเวลา", icon: "⏱️", bg: "bg-gradient-to-br from-cyan-400 to-sky-500" },
    { key: "noise", label: "ตรวจจับเสียงดัง", icon: "🔊", bg: "bg-gradient-to-br from-rose-400 to-red-500" },
    { key: "group", label: "สร้างกลุ่ม", icon: "👨‍👩‍👧‍👦", bg: "bg-gradient-to-br from-emerald-400 to-teal-500" },
  ];

  function handleCardClick(key: "timer" | "noise" | "group") {
    if (key === "timer") {
      onOpenTimer();
      return;
    }
    setActiveTool(prev => (prev === key ? null : key));
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {TOOL_CARDS.map(c => (
          <button
            key={c.key}
            onClick={() => handleCardClick(c.key)}
            className={`rounded-2xl ${c.bg} text-white p-6 sm:p-7 flex flex-col items-center justify-center gap-2 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all ${
              activeTool === c.key ? "ring-4 ring-white/60" : ""
            }`}
          >
            <span className="text-3xl sm:text-4xl">{c.icon}</span>
  <span className="font-black text-base sm:text-base text-center">{c.label}</span>
          </button>
        ))}
      </div>

      {activeTool === "noise" && <NoiseDetectorPanel onClose={() => setActiveTool(null)} />}
      {activeTool === "group" && <GroupingBox students={students} />}
      {activeTool === null && (
        <p className="text-center text-slate-300 text-m font-bold py-6">เลือกเครื่องมือด้านบนเพื่อเริ่มใช้งาน</p>
      )}
    </div>
  );
}

/* ---------------- แท็บ คะแนนรวม (จากเมนูมุมซ้ายล่างของแบนเนอร์) ---------------- */

function TotalScoreTab({ students, studentScores }: { students: Student[]; studentScores: Record<string, number> }) {
  const sorted = [...students].sort((a, b) => (studentScores[b.id] ?? 0) - (studentScores[a.id] ?? 0));
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-6">
      <h2 className="font-black text-slate-900 text-base flex items-center gap-1.5 mb-4">⭐ คะแนนรวมของนักเรียน</h2>
      {sorted.length === 0 ? (
        <p className="text-center text-slate-600 font-bold text-base py-8">ยังไม่มีนักเรียนในวิชานี้</p>
      ) : (
        <div className="divide-y divide-slate-50">
          {sorted.map((s, i) => (
            <div key={s.id} className="flex items-center gap-3 py-2.5">
              <span className="w-6 text-center text-m font-black text-slate-300">{i + 1}</span>
              {s.avatar_url ? (
                <img src={s.avatar_url} className="w-9 h-9 rounded-full object-cover" />
              ) : (
                <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${avatarGradient(i)} text-white text-m font-black flex items-center justify-center`}>
                  {s.first_name[0]}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-base font-black text-slate-900 truncate">{s.first_name} {s.last_name}</p>
                <p className="text-[18px] text-slate-600 font-bold">เลขที่ {s.seat_number}</p>
              </div>
              <span className="px-3 py-1 rounded-full bg-gradient-to-r from-fuchsia-500 to-pink-400 text-white text-m font-black shrink-0">
                {studentScores[s.id] ?? 0} คะแนน
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- แท็บ ตั้งค่ารายวิชา (จากเมนูมุมซ้ายล่างของแบนเนอร์) ---------------- */

function SubjectSettingsTab({
  subject, classroom, section, readOnly, canToggleArchive, onSubjectSaved, onSectionSaved,
}: {
  subject: Subject | null;
  classroom: Classroom | null;
  section: SectionRow;
  readOnly?: boolean;
  canToggleArchive?: boolean;
  onSubjectSaved: (updated: Partial<Subject>) => void;
  onSectionSaved: (updated: Partial<SectionRow>) => void;
}) {
  const [subjectType, setSubjectType] = useState<"basic" | "additional">(subject?.subject_type ?? "basic");
  const [creditHours, setCreditHours] = useState<string>(subject?.credit_hours != null ? String(subject.credit_hours) : "");
  const [hoursPerYear, setHoursPerYear] = useState<string>(subject?.hours_per_year != null ? String(subject.hours_per_year) : "");
  const [scoreGroupCode, setScoreGroupCode] = useState<string>(subject?.score_group_code ?? "");
  const [gradingMode, setGradingMode] = useState<"numeric" | "pass_fail">(subject?.grading_mode ?? "numeric");
  const [passThreshold, setPassThreshold] = useState<string>(String(subject?.pass_threshold_percent ?? 50));
  const [studentPortalEnabled, setStudentPortalEnabled] = useState<boolean>(section.student_portal_enabled ?? true);
  const [studentSubmitEnabled, setStudentSubmitEnabled] = useState<boolean>(
  (section as any).student_submit_enabled ?? true
);
const [showSpecialScores, setShowSpecialScores] = useState<boolean>(
  section.show_special_scores ?? true
);
// ★ เพิ่ม: ควบคุมว่านักเรียนจะเห็นคะแนนรายชิ้นงานจริง หรือเห็นแค่สถานะ "ส่งแล้ว/ไม่ส่ง"
const [showAssignmentScores, setShowAssignmentScores] = useState<boolean>(
  section.show_assignment_scores ?? true
);
const [autoCredit, setAutoCredit] = useState(true);
  const [allowLateSubmission, setAllowLateSubmission] = useState<boolean>(section.allow_late_submission ?? true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [studentAccessMode, setStudentAccessMode] = useState<
  "name_only" | "name_and_id" | "id_and_dob"
>(section.student_access_mode ?? "name_only");
  const gradingStructure = "formative_midterm_final" as const;
const [gradeRounding, setGradeRounding] = useState<"round_up" | "truncate">(
  (subject as any)?.grade_rounding_mode ?? "truncate"
);
  const useMidterm = true;
  const [formativeMax, setFormativeMax] = useState(String(subject?.formative_max_score ?? 70));
const [midtermMax,   setMidtermMax]   = useState(String(subject?.midterm_max_score ?? 0));
const [finalMax,     setFinalMax]     = useState(String(subject?.final_max_score ?? 30));
  const scoreSum =
    (Number(formativeMax) || 0) + (useMidterm ? (Number(midtermMax) || 0) : 0) + (Number(finalMax) || 0);
  const scoreSumInvalid = Math.abs(scoreSum - 100) > 0.01;   // ★ ต้องรวมให้ได้ 100 พอดี
  const [scorePeriodMode, setScorePeriodMode] = useState<"semester" | "yearly">(
  (subject as any)?.score_period_mode ?? "semester"
);
const [selectedSemester, setSelectedSemester] = useState<1 | 2>(
  (subject as any)?.default_semester ?? 1
);
  const dirty =
    subjectType !== (subject?.subject_type ?? "basic") ||
    creditHours !== (subject?.credit_hours != null ? String(subject.credit_hours) : "") ||
    hoursPerYear !== (subject?.hours_per_year != null ? String(subject.hours_per_year) : "") ||
    scoreGroupCode !== (subject?.score_group_code ?? "") ||
    gradingMode !== (subject?.grading_mode ?? "numeric") ||
    gradeRounding !== ((subject as any)?.grade_rounding_mode ?? "truncate") ||
    scorePeriodMode !== ((subject as any)?.score_period_mode ?? "semester") ||
    selectedSemester !== ((subject as any)?.default_semester ?? 1) ||
    studentAccessMode !== (section.student_access_mode ?? "name_only") ||
    passThreshold !== String(subject?.pass_threshold_percent ?? 50) ||
    studentPortalEnabled !== (section.student_portal_enabled ?? true) ||
    studentSubmitEnabled !== ((section as any).student_submit_enabled ?? true) ||
    allowLateSubmission !== (section.allow_late_submission ?? true) ||
    formativeMax !== String(subject?.formative_max_score ?? 70) ||
midtermMax   !== String(subject?.midterm_max_score ?? 0) ||
finalMax     !== String(subject?.final_max_score ?? 30) ||
    showSpecialScores !== (section.show_special_scores ?? true) ||
    showAssignmentScores !== (section.show_assignment_scores ?? true);
    const [groupName, setGroupName] = useState("");
const [mainSubjectCode, setMainSubjectCode] = useState("");
const [groupMembers, setGroupMembers] = useState <
  { id: string; subject_code: string; name_th: string; score_group_weight_percent: number }[]
>([]);
const [suggestedGroup, setSuggestedGroup] = useState<{ id: string; subject_code: string; name_th: string }[]>([]);
const [memberWeightEdits, setMemberWeightEdits] = useState<Record<string, string>>({});
const [savingGroup, setSavingGroup] = useState(false);
const [groupError, setGroupError] = useState<string | null>(null);

useEffect(() => {
  if (!scoreGroupCode) {
    setGroupMembers([]);
    setGroupName("");
    setMainSubjectCode("");
    return;
  }
  (async () => {
    const { data: groupRow } = await supabase
      .from("subject_score_groups")
      .select("group_code, display_name")
      .eq("group_code", scoreGroupCode)
      .maybeSingle();
    setGroupName(groupRow?.display_name ?? "");
    setMainSubjectCode("");

    const { data: memberRows } = await supabase
      .from("subjects")
      .select("id, subject_code, name_th, score_group_weight_percent")
      .eq("score_group_code", scoreGroupCode);
    setGroupMembers((memberRows ?? []) as any);
  })();
}, [scoreGroupCode]);

useEffect(() => {
  if (!subject?.subject_code || subject.subject_code.length < 6) return;
  if (scoreGroupCode) { setSuggestedGroup([]); return; }
  const prefix = subject.subject_code.slice(0, 6);
  supabase
    .from("subjects")
    .select("id, subject_code, name_th")
    .like("subject_code", `${prefix}%`)
    .neq("id", subject.id)
    .then(({ data }) => setSuggestedGroup(data ?? []));
}, [subject?.subject_code, subject?.id, scoreGroupCode]);

const allGroupSubjects = useMemo(() => {
  if (!subject) return [];
  const others = groupMembers.filter(m => m.id !== subject.id);
  const selfInGroup = groupMembers.find(m => m.id === subject.id);
  return [
    { id: subject.id, subject_code: subject.subject_code, name_th: subject.name_th,
      score_group_weight_percent: selfInGroup?.score_group_weight_percent ?? (subject as any).score_group_weight_percent  ?? 100 },
    ...others,
  ];
}, [groupMembers, subject]);

useEffect(() => {
  const edits: Record<string, string> = {};
  allGroupSubjects.forEach(s => { edits[s.id] = String(s.score_group_weight_percent ?? 100); });
  setMemberWeightEdits(prev => ({ ...edits, ...prev })); // เก็บค่าที่ผู้ใช้เพิ่งพิมพ์ไว้ไม่ให้หาย
}, [allGroupSubjects.map(s => s.id).join(",")]);

const weightSum = allGroupSubjects.reduce((sum, s) => sum + (Number(memberWeightEdits[s.id]) || 0), 0);
const weightSumInvalid = allGroupSubjects.length > 1 && Math.abs(weightSum - 100) > 0.01;

async function saveScoreGroup(withSubjectIds?: string[]) {
  if (!subject) return;
  const code = scoreGroupCode.trim() || subject.subject_code.slice(0, 6);
  const targets = withSubjectIds
    ? allGroupSubjects.concat(
        suggestedGroup.filter(s => withSubjectIds.includes(s.id))
          .map(s => ({ id: s.id, subject_code: s.subject_code, name_th: s.name_th,
                       score_group_weight_percent: Number(memberWeightEdits[s.id]) || 0 }))
      )
    : allGroupSubjects;

  const sum = targets.reduce((s, t) => s + (Number(memberWeightEdits[t.id]) || 0), 0);
  if (targets.length > 1 && Math.abs(sum - 100) > 0.01) {
    setGroupError("% คะแนนรวมของทุกวิชาในกลุ่มต้องรวมกันได้ 100 พอดี");
    return;
  }

  setSavingGroup(true);
  setGroupError(null);
  try {
    // ★ รวม upsert กลุ่ม + อัปเดต subjects เข้าไปใน RPC เดียว (SECURITY DEFINER)
    // เพราะตาราง subject_score_groups ไม่มี INSERT/UPDATE policy ให้ client เรียกตรงๆ
    // และ subjects ก็ติด RLS เมื่อรวมกลุ่มข้ามครูผู้สอน
    const { error: rpcErr } = await supabase.rpc("set_subject_score_group", {
      p_subject_ids: targets.map(t => t.id),
      p_group_code: code,
      p_weights: targets.map(t => ({
        subject_id: t.id,
        weight_percent: Number(memberWeightEdits[t.id]) || 0,
      })),
      p_display_name: groupName.trim() || targets.map(s => s.name_th).join(" / "),
    });
    if (rpcErr) throw rpcErr;

    setScoreGroupCode(code);
    onSubjectSaved({ score_group_code: code, score_group_weight_percent: Number(memberWeightEdits[subject.id]) || 100 } as any);
  } catch (e: any) {
    setGroupError(e?.message ?? "บันทึกกลุ่มคะแนนไม่สำเร็จ");
  } finally {
    setSavingGroup(false);
  }
}
function handleHoursPerYearChange(v: string) {
  setHoursPerYear(v);
  if (autoCredit) {
    const num = Number(v);
    setCreditHours(v.trim() === "" || Number.isNaN(num) ? "" : String(computeCreditFromHours(num)));
  }
}

function handleAutoCreditToggle(checked: boolean) {
  setAutoCredit(checked);
  if (checked && hoursPerYear.trim() !== "") {
    setCreditHours(String(computeCreditFromHours(Number(hoursPerYear))));
  }
}
const isArchived = !!subject?.is_archived;
const [archiving, setArchiving] = useState(false);

async function toggleArchive(next: boolean) {
  if (!subject || !canToggleArchive) return;
  const sem = (subject as any).default_semester ?? selectedSemester;
  const msg = next
    ? `เก็บวิชานี้เข้าคลัง (ภาคเรียนที่ ${sem}) ใช่ไหม?\nทุกห้องที่สอนวิชานี้จะกลายเป็นดูอย่างเดียว`
    : "นำวิชานี้ออกจากคลัง และกลับมาแก้ไขได้ตามปกติใช่ไหม?";
  if (!window.confirm(msg)) return;

  setArchiving(true);
  setError(null);
  const patch = next
    ? { is_archived: true, archived_semester: sem, archived_at: new Date().toISOString() }
    : { is_archived: false, archived_semester: null, archived_at: null };
  const { error: err } = await supabase.from("subjects").update(patch).eq("id", subject.id);
  setArchiving(false);
  if (err) { setError(err.message ?? "เก็บเข้าคลังไม่สำเร็จ"); return; }
  onSubjectSaved(patch as any);
}
async function removeFromGroup() {
  if (!subject) return;
  if (!window.confirm("นำวิชานี้ออกจากกลุ่มรวมคะแนนหรือไม่?")) return;

  const { error: rpcErr } = await supabase.rpc("remove_subject_from_score_group", {
    p_subject_id: subject.id,
  });
  if (rpcErr) {
    setGroupError(rpcErr.message ?? "นำวิชาออกจากกลุ่มไม่สำเร็จ");
    return;
  }

  setScoreGroupCode("");
  setGroupMembers([]);
  onSubjectSaved({ score_group_code: null } as any);
}

    function applyRounding(percent: number, mode: "up" | "truncate"): number {
  return mode === "up" ? Math.ceil(percent) : Math.floor(percent);
}

  async function handleSave() {
    if (!subject || readOnly) return;
    if (scoreSumInvalid) {
      setError("คะแนนแต่ละส่วนต้องรวมกันได้ 100 พอดี");
      return;
    }
    setSaving(true);
    setError(null);

    const structure = {
  grading_structure: "formative_midterm_final",
  formative_max_score: Number(formativeMax) || 0,
  midterm_max_score: Number(midtermMax) || 0,
  final_max_score: Number(finalMax) || 0,
};

const subjectUpdate = {
  subject_type: subjectType,
  credit_hours: creditHours.trim() === "" ? null : Number(creditHours),
  hours_per_year: hoursPerYear.trim() === "" ? null : Number(hoursPerYear),
  score_group_code: scoreGroupCode.trim() === "" ? null : scoreGroupCode.trim(),
  grading_mode: gradingMode,
  grade_rounding_mode: gradeRounding,
  pass_threshold_percent: Math.max(0, Math.min(100, Number(passThreshold) || 50)),
  score_period_mode: scorePeriodMode,
  default_semester: scorePeriodMode === "semester" ? selectedSemester : null,
  ...structure,            // ← แทน structure,
};

const sectionUpdate = {
  student_portal_enabled: studentPortalEnabled,
  student_submit_enabled: studentSubmitEnabled,
  allow_late_submission: allowLateSubmission,
  student_access_mode: studentAccessMode,
  show_special_scores: showSpecialScores,
  show_assignment_scores: showAssignmentScores,
  ...structure,            // ← เพิ่ม เพราะหน้ารายงาน/คะแนนรวมอ่านจาก section
};

    try {
      const [{ error: subjErr }, { error: secErr }] = await Promise.all([
        supabase.from("subjects").update(subjectUpdate).eq("id", subject.id),
        supabase.from("subject_sections").update(sectionUpdate).eq("id", section.id),
      ]);
      if (subjErr) throw subjErr;
      if (secErr) throw secErr;

      onSubjectSaved(subjectUpdate);
onSectionSaved({ ...sectionUpdate, ...structure } as any);
      setSavedAt(Date.now());
    } catch (e: any) {
      setError(e?.message ?? "บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-black text-slate-900 text-base flex items-center gap-1.5">⚙️ ตั้งค่ารายวิชา</h2>
        {readOnly && (
          <span className="text-[18px] font-black text-slate-600 bg-slate-50 px-2.5 py-1 rounded-full">
            ดูอย่างเดียว
          </span>
        )}
      </div>

      {/* ข้อมูลพื้นฐาน (แก้ไม่ได้ในหน้านี้) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
          <p className="text-[18px] font-black text-slate-600">รหัสวิชา</p>
          <p className="text-base font-black text-slate-900 mt-0.5">{subject?.subject_code ?? "-"}</p>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
          <p className="text-[18px] font-black text-slate-600">ชื่อวิชา</p>
          <p className="text-base font-black text-slate-900 mt-0.5">{subject?.name_th ?? "-"}</p>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
          <p className="text-[18px] font-black text-slate-600">ห้องเรียน</p>
          <p className="text-base font-black text-slate-900 mt-0.5">{classroom?.grade_group} {classroom?.room_name}</p>
        </div>
      </div>

      {/* ฟอร์มแก้ไข */}
      <div className="space-y-5">
        {/* ประเภทวิชา */}
        <div>
          <p className="text-m font-black text-slate-500 mb-2">ประเภทวิชา</p>
          <div className="flex gap-2">
            {[
              { key: "basic", label: "รายวิชาพื้นฐาน" },
              { key: "additional", label: "รายวิชาเพิ่มเติม" },
            ].map(opt => (
              <button
                key={opt.key}
                type="button"
                disabled={readOnly}
                onClick={() => setSubjectType(opt.key as "basic" | "additional")}
                className={`px-4 py-2 rounded-xl font-black text-m border-2 transition-colors disabled:opacity-50 ${
                  subjectType === opt.key
                    ? "bg-fuchsia-500 border-fuchsia-500 text-white"
                    : "bg-white border-slate-200 text-slate-500 hover:border-fuchsia-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div>
  <p className="text-m font-black text-slate-500 mb-2">รอบการบันทึกคะแนน</p>
  <div className="flex gap-2">
    {[
      { key: "semester", label: "แยกเทอม 1-2 (มัธยม)" },
      { key: "yearly", label: "ตลอดปีการศึกษา (อนุบาล-ประถม)" },
    ].map(opt => (
      <button key={opt.key} type="button" disabled={readOnly}
        onClick={() => setScorePeriodMode(opt.key as any)}
        className={`px-4 py-2 rounded-xl font-black text-m border-2 disabled:opacity-50 ${
          scorePeriodMode === opt.key ? "bg-fuchsia-500 border-fuchsia-500 text-white" : "bg-white border-slate-200 text-slate-500"
        }`}>
        {opt.label}
      </button>
    ))}
  </div>
    {(scorePeriodMode === "semester" || isArchived) && (
  <div className={`rounded-xl border-2 border-dashed p-3 ${isArchived ? "border-slate-300 bg-slate-100" : "border-amber-200 bg-amber-50/50"}`}>
    <p className="text-m font-black text-slate-600 mb-1">📦 คลังวิชาที่สอนจบแล้ว</p>
    <p className="text-[18px] text-slate-600 font-bold mb-2">
      {isArchived
        ? `วิชานี้เก็บเข้าคลังแล้ว (ภาคเรียนที่ ${subject?.archived_semester ?? "-"}) ทุกห้องดูข้อมูลได้แต่แก้ไขไม่ได้`
        : "เมื่อสอนจบแล้ว เก็บเข้าคลังได้ ทุกห้องของวิชานี้จะย้ายไปอยู่ส่วน \"สอนจบแล้ว\" ในหน้ารวมวิชา และเปลี่ยนเป็นดูอย่างเดียว"}
    </p>
    {canToggleArchive && (
      <button
        type="button"
        onClick={() => toggleArchive(!isArchived)}
        disabled={archiving}
        className={`px-4 py-2 rounded-xl font-black text-m text-white disabled:opacity-50 ${
          isArchived ? "bg-emerald-500 hover:bg-emerald-600" : "bg-amber-500 hover:bg-amber-600"
        }`}
      >
        {archiving ? "กำลังบันทึก..." : isArchived ? "↩️ นำออกจากคลัง" : "📦 เก็บเข้าคลัง"}
      </button>
    )}
  </div>
)}
  {/* ★ เพิ่ม: เลือกเทอมเมื่อเป็นมัธยม */}
  {scorePeriodMode === "semester" && (
    <div className="flex gap-2 mt-2">
      {[1, 2].map(sem => (
        <button key={sem} type="button" disabled={readOnly}
          onClick={() => setSelectedSemester(sem as 1 | 2)}
          className={`px-4 py-2 rounded-xl font-black text-m border-2 disabled:opacity-50 ${
            selectedSemester === sem ? "bg-indigo-500 border-indigo-500 text-white" : "bg-white border-slate-200 text-slate-500"
          }`}>
          ภาคเรียนที่ {sem}
        </button>
      ))}
    </div>
  )}

  <p className="text-[18px] text-slate-600 font-bold mt-1.5">
    "ตลอดปีการศึกษา" = วิชานี้จะมีห้อง/section เดียวคลุมทั้งปี ไม่ต้องสร้างซ้ำตอนขึ้นเทอม 2
  </p>
</div>
        {/* หน่วยกิต + ชม./ปี */}
        <div className="grid grid-cols-2 gap-3">
  <div>
    <p className="text-m font-black text-slate-500 mb-2">จำนวนหน่วยกิต</p>
    <input
      type="number" step="0.5" min="0"
      disabled={readOnly || autoCredit}
      value={creditHours}
      onChange={e => setCreditHours(e.target.value)}
      placeholder="เช่น 1.0"
      className="w-full border-2 border-slate-200 rounded-xl px-3 py-2.5 text-base font-bold disabled:bg-slate-50 disabled:text-slate-600"
    />
  </div>
  <div>
    <p className="text-m font-black text-slate-500 mb-2">จำนวนชั่วโมง/ปี</p>
    <input
      type="number" min="0"
      disabled={readOnly}
      value={hoursPerYear}
      onChange={e => handleHoursPerYearChange(e.target.value)}
      placeholder="เช่น 40"
      className="w-full border-2 border-slate-200 rounded-xl px-3 py-2.5 text-base font-bold disabled:bg-slate-50 disabled:text-slate-600"
    />
  </div>
</div>

<label className="flex items-center gap-2">
  <input
    type="checkbox"
    disabled={readOnly}
    checked={autoCredit}
    onChange={e => handleAutoCreditToggle(e.target.checked)}
    className="w-4 h-4 accent-fuchsia-500"
  />
  <span className="text-[18px] font-bold text-slate-600">
    คำนวณหน่วยกิตอัตโนมัติจากชั่วโมง/ปี (40 ชม./ปี = 1 หน่วยกิต, ปัดขั้นละ 0.5)
  </span>
</label>
        {/* ★ เพิ่มใหม่: รูปแบบการตัดเกรด */}
        <div>
          <p className="text-m font-black text-slate-500 mb-2">รูปแบบการวัดผล</p>
          <div className="flex gap-2 mb-2">
            {[
              { key: "numeric", label: "ตัดเกรด 0–4 (ปกติ)" },
              { key: "pass_fail", label: "ผ่าน/ไม่ผ่าน (เช่น ชุมนุม, ลูกเสือ, แนะแนว)" },
            ].map(opt => (
              <button
                key={opt.key}
                type="button"
                disabled={readOnly}
                onClick={() => setGradingMode(opt.key as "numeric" | "pass_fail")}
                className={`px-4 py-2 rounded-xl font-black text-m border-2 transition-colors disabled:opacity-50 ${
                  gradingMode === opt.key
                    ? "bg-fuchsia-500 border-fuchsia-500 text-white"
                    : "bg-white border-slate-200 text-slate-500 hover:border-fuchsia-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {gradingMode === "pass_fail" && (
            <div className="rounded-xl border-2 border-dashed border-fuchsia-200 bg-fuchsia-50/40 p-3 flex items-center gap-2">
              <span className="text-m font-black text-fuchsia-600">เกณฑ์ "ผ่าน" ต้องมีอัตราเข้าเรียนอย่างน้อย</span>
              <input
                type="number" min={0} max={100} disabled={readOnly}
                value={passThreshold}
                onChange={e => setPassThreshold(e.target.value)}
                className="w-16 text-center border-2 border-fuchsia-200 rounded-lg py-1 text-m font-black disabled:bg-slate-50"
              />
              <span className="text-m font-black text-fuchsia-600">%</span>
            </div>
          )}
          <p className="text-[18px] text-slate-600 font-bold mt-1.5">
            วิชาแบบ "ผ่าน/ไม่ผ่าน" จะไม่ถูกนำไปคิดรวมในเกรดเฉลี่ยของนักเรียน และหน้า "คะแนนรวม" จะตัดสินผ่าน/ไม่ผ่านจากอัตราเข้าเรียนแทนคะแนนสอบ
          </p>
        </div>
        {/* ★ เพิ่มใหม่: โครงสร้างคะแนน — แสดงเฉพาะตอนตัดเกรดแบบ numeric */}
        {gradingMode === "numeric" && (
          <div>
  <p className="text-m font-black text-slate-500 mb-2">โครงสร้างคะแนน (เต็ม 100) — เก็บ + กลางภาค + ปลายภาค</p>

            <div className={`grid gap-2 ${useMidterm ? "grid-cols-3" : "grid-cols-2"}`}>
              <div className="bg-slate-50 border-2 border-slate-100 rounded-xl px-3 py-2">
                <p className="text-[18px] font-black text-slate-600 mb-1">คะแนนเก็บ</p>
                <input
                  type="number" min={0} max={100} disabled={readOnly}
                  value={formativeMax} onChange={e => setFormativeMax(e.target.value)}
                  className="w-full text-center border-2 border-slate-200 rounded-lg py-1 text-base font-black bg-white disabled:bg-slate-50"
                />
              </div>
              {useMidterm && (
                <div className="bg-slate-50 border-2 border-slate-100 rounded-xl px-3 py-2">
                  <p className="text-[18px] font-black text-slate-600 mb-1">กลางภาค</p>
                  <input
                    type="number" min={0} max={100} disabled={readOnly}
                    value={midtermMax} onChange={e => setMidtermMax(e.target.value)}
                    className="w-full text-center border-2 border-slate-200 rounded-lg py-1 text-base font-black bg-white disabled:bg-slate-50"
                  />
                </div>
              )}
              <div className="bg-slate-50 border-2 border-slate-100 rounded-xl px-3 py-2">
                <p className="text-[18px] font-black text-slate-600 mb-1">ปลายภาค</p>
                <input
                  type="number" min={0} max={100} disabled={readOnly}
                  value={finalMax} onChange={e => setFinalMax(e.target.value)}
                  className="w-full text-center border-2 border-slate-200 rounded-lg py-1 text-base font-black bg-white disabled:bg-slate-50"
                />
              </div>
            </div>

            <p className={`text-[18px] font-black mt-1.5 ${scoreSumInvalid ? "text-amber-500" : "text-emerald-500"}`}>
              {scoreSumInvalid ? `⚠️ รวมตอนนี้ = ${scoreSum} (ต้องรวมให้ได้ 100 พอดี)` : "✅ รวม 100 พอดี"}
            </p>
            <p className="text-[18px] text-slate-600 font-bold mt-1">
              คะแนนเก็บจะถูกคำนวณจากคะแนนงานทั้งหมดที่ให้ไว้ แล้วสเกลให้พอดีกับคะแนนเต็มที่ตั้งไว้ตรงนี้อัตโนมัติ
            </p>
          </div>
        )}
        <div>
  <p className="text-m font-black text-slate-500 mb-2">การปัดเศษคะแนน/เกรด</p>
  <div className="flex gap-2">
    {[
  { key: "round_up", label: "ปัดขึ้นเมื่อมีเศษ" },
  { key: "truncate", label: "ตัดเศษทิ้ง" },
].map(opt => (
  <button key={opt.key} type="button" disabled={readOnly}
    onClick={() => setGradeRounding(opt.key as any)}
    className={`px-4 py-2 rounded-xl font-black text-m border-2 disabled:opacity-50 ${
      gradeRounding === opt.key ? "bg-fuchsia-500 border-fuchsia-500 text-white" : "bg-white border-slate-200 text-slate-500"
    }`}>
    {opt.label}
  </button>
))}
  </div>
</div>
        {/* รหัสกลุ่มรวมคะแนน */}
        <div>
  <p className="text-m font-black text-slate-500 mb-1.5">
    รหัสกลุ่มรวมคะแนน <span className="font-bold text-slate-600">(ไม่บังคับ)</span>
  </p>

  {!scoreGroupCode ? (
    suggestedGroup.length === 0 ? (
      <p className="text-[18px] text-slate-600 font-bold">
        ไม่พบวิชาอื่นที่รหัสขึ้นต้นตรงกัน ({subject?.subject_code?.slice(0, 6)}) — ถ้าต้องการรวมคะแนนกับวิชาอื่น ให้ไปตั้งค่าที่วิชานั้นแทน หรือกรอกรหัสกลุ่มด้วยตัวเองด้านล่าง
      </p>
    ) : (
      <div className="rounded-xl border-2 border-dashed border-violet-200 bg-violet-50/40 p-3">
        <p className="text-[18px] font-black text-violet-600 mb-2">
          ⚡ พบวิชาอื่นที่รหัสขึ้นต้นเหมือนกัน ({subject?.subject_code?.slice(0, 6)}) — ต้องการรวมคะแนนด้วยกันไหม?
        </p>
        <div className="space-y-2 mb-2">
          <input
            value={groupName}
            onChange={e => setGroupName(e.target.value)}
            placeholder="ชื่อกลุ่มคะแนนรวม เช่น สุขศึกษาและพลศึกษา"
            className="w-full border-2 border-slate-200 rounded-lg px-3 py-1.5 text-m font-bold bg-white"
          />
          <input
            value={mainSubjectCode}
            onChange={e => setMainSubjectCode(e.target.value)}
            placeholder="รหัสวิชาหลัก เช่น พ11101"
            className="w-full border-2 border-slate-200 rounded-lg px-3 py-1.5 text-m font-bold bg-white"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 bg-white rounded-lg border border-violet-100 px-3 py-2">
            <span className="text-m font-bold text-slate-600 flex-1">
              {subject?.subject_code} · {subject?.name_th} (วิชานี้)
            </span>
            <input
              type="number" min={0} max={100} placeholder="%"
              value={memberWeightEdits[subject?.id ?? ""] ?? ""}
              onChange={e => setMemberWeightEdits(prev => ({ ...prev, [subject!.id]: e.target.value }))}
              className="w-20 text-center border-2 border-slate-200 rounded-lg py-1 text-m font-black"
            />
            <span className="text-m font-bold text-slate-600">%</span>
          </div>
          {suggestedGroup.map(s => (
            <div key={s.id} className="flex items-center gap-2 bg-white rounded-lg border border-violet-100 px-3 py-2">
              <span className="text-m font-bold text-slate-600 flex-1">{s.subject_code} · {s.name_th}</span>
              <input
                type="number" min={0} max={100} placeholder="%"
                value={memberWeightEdits[s.id] ?? ""}
                onChange={e => setMemberWeightEdits(prev => ({ ...prev, [s.id]: e.target.value }))}
                className="w-20 text-center border-2 border-slate-200 rounded-lg py-1 text-m font-black"
              />
              <span className="text-m font-bold text-slate-600">%</span>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => saveScoreGroup(suggestedGroup.map(s => s.id))}
          disabled={savingGroup}
          className="mt-2 w-full py-2 rounded-lg bg-violet-500 hover:bg-violet-600 disabled:opacity-50 text-white font-black text-m"
        >
          {savingGroup ? "กำลังบันทึก..." : "✅ ใช้กลุ่มนี้ + บันทึกน้ำหนักคะแนน"}
        </button>
      </div>
    )
  ) : (
    <div className="rounded-xl border-2 border-fuchsia-200 bg-fuchsia-50/40 p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-m font-black text-fuchsia-600">รหัสกลุ่ม: {scoreGroupCode}</span>
        <button type="button" onClick={removeFromGroup} className="text-m font-black text-red-500">🗑 นำออกจากกลุ่ม</button>
      </div>
      <div className="space-y-2 mb-2">
        <input
          value={groupName}
          onChange={e => setGroupName(e.target.value)}
          placeholder="ชื่อกลุ่มคะแนนรวม เช่น สุขศึกษาและพลศึกษา"
          className="w-full border-2 border-fuchsia-200 rounded-lg px-3 py-1.5 text-m font-bold bg-white"
        />
        <input
          value={mainSubjectCode}
          onChange={e => setMainSubjectCode(e.target.value)}
          placeholder="รหัสวิชาหลัก เช่น พ11101"
          className="w-full border-2 border-fuchsia-200 rounded-lg px-3 py-1.5 text-m font-bold bg-white"
        />
      </div>
      <div className="space-y-1.5">
        {allGroupSubjects.map(s => (
          <div key={s.id} className="flex items-center gap-2 bg-white rounded-lg border border-fuchsia-100 px-3 py-2">
            <span className="text-m font-bold text-slate-600 flex-1">
              {s.subject_code} · {s.name_th}{s.id === subject?.id ? " (วิชานี้)" : ""}
            </span>
            <input
              type="number" min={0} max={100} placeholder="%"
              value={memberWeightEdits[s.id] ?? ""}
              onChange={e => setMemberWeightEdits(prev => ({ ...prev, [s.id]: e.target.value }))}
              className="w-20 text-center border-2 border-fuchsia-200 rounded-lg py-1 text-m font-black"
            />
            <span className="text-m font-bold text-slate-600">%</span>
          </div>
        ))}
      </div>
      <p className={`text-[18px] font-black mt-1.5 ${weightSumInvalid ? "text-amber-500" : "text-emerald-500"}`}>
        {weightSumInvalid ? `⚠️ รวมตอนนี้ = ${weightSum} (ต้องรวมให้ได้ 100 พอดี)` : "✅ รวม 100 พอดี"}
      </p>
      <button
        type="button"
        onClick={() => saveScoreGroup()}
        disabled={savingGroup || weightSumInvalid}
        className="mt-2 w-full py-2 rounded-lg bg-fuchsia-500 hover:bg-fuchsia-600 disabled:opacity-50 text-white font-black text-m"
      >
        {savingGroup ? "กำลังบันทึก..." : "💾 บันทึกกลุ่มคะแนนรวม"}
      </button>
    </div>
  )}

  {groupError && <p className="text-[18px] font-black text-red-500 mt-1.5">⚠️ {groupError}</p>}

  <p className="text-[18px] text-slate-600 font-bold mt-1.5">
    วิชาที่ตั้งรหัสกลุ่มเดียวกัน ระบบจะรวมคะแนนกันในหน้า ปพ.5 ให้ทุกห้อง/ทุกครูที่สอนวิชานี้อัตโนมัติ
  </p>
</div>

        <div className="h-px bg-slate-100" />

        {/* การตั้งค่า section: login นักเรียน */}
        <div className="space-y-3">
  <p className="text-m font-black text-slate-500">การเข้าถึงของนักเรียน</p>

  {/* ★ เพิ่ม: เลือกรูปแบบการยืนยันตัวตน นร. */}
  <div>
  <p className="text-[18px] font-black text-slate-600 mb-1.5">รูปแบบการยืนยันตัวตนก่อนเข้าดูข้อมูล</p>
  <div className="space-y-2">
    {[
      {
        key: "name_only",
        title: "1. เลือกชื่อจากรายชื่อ",
        desc: "นร. เลือกชื่อตัวเองจากรายชื่อในห้อง แล้วเข้าดูงาน/การมาเรียน/คะแนนได้ทันที",
      },
      {
        key: "name_and_id",
        title: "2. เลือกชื่อ + กรอกรหัสนักเรียน",
        desc: "นร. เลือกชื่อตัวเอง แล้วกรอกรหัสประจำตัว (student_code) เพื่อยืนยันก่อนเข้าดูข้อมูล",
      },
      {
        key: "id_and_dob",
        title: "3. กรอกรหัสนักเรียน + วันเกิด",
        desc: "นร. กรอกรหัสประจำตัว (student_code) และวันเกิด (birth_date) ของตัวเองเพื่อเข้าสู่ระบบ (ไม่ต้องเลือกชื่อ)",
      },
    ].map(opt => (
      <label
        key={opt.key}
        className={`flex items-start gap-3 rounded-xl border-2 px-4 py-3 cursor-pointer transition-colors ${
          studentAccessMode === opt.key
            ? "border-fuchsia-400 bg-fuchsia-50/50"
            : "border-slate-100 hover:border-slate-200"
        } ${readOnly ? "opacity-60 pointer-events-none" : ""}`}
      >
        <input
          type="radio"
          name="student_access_mode"
          disabled={readOnly}
          checked={studentAccessMode === opt.key}
          onChange={() => setStudentAccessMode(opt.key as typeof studentAccessMode)}
          className="mt-1 w-4 h-4 accent-fuchsia-500 shrink-0"
        />
        <div>
          <p className="text-base font-black text-slate-900">{opt.title}</p>
          <p className="text-[18px] text-slate-600 font-bold mt-0.5">{opt.desc}</p>
        </div>
      </label>
    ))}
  </div>
</div>
<label className="flex items-center justify-between rounded-xl border-2 border-slate-100 px-4 py-3 cursor-pointer">
  <div>
    <p className="text-base font-black text-slate-900">แสดงคะแนนพิเศษในหน้าคะแนนรวม</p>
    <p className="text-[18px] text-slate-600 font-bold mt-0.5">
      ปิดไว้ถ้าไม่ต้องการให้คะแนนพิเศษ (การ์ดให้คะแนนบวก/ลบ) แสดงในตารางคะแนนรวม และไม่นำไปนับรวมกับคะแนนสรุป
    </p>
  </div>
  <input
    type="checkbox"
    disabled={readOnly}
    checked={showSpecialScores}
    onChange={e => setShowSpecialScores(e.target.checked)}
    className="w-5 h-5 accent-fuchsia-500 shrink-0"
  />
</label>
<label className="flex items-center justify-between rounded-xl border-2 border-slate-100 px-4 py-3 cursor-pointer">
  <div>
    <p className="text-base font-black text-slate-900">แสดงคะแนนชิ้นงานแต่ละชิ้นให้นักเรียนเห็น</p>
    <p className="text-[18px] text-slate-600 font-bold mt-0.5">
      ปิดไว้ถ้าไม่ต้องการให้นักเรียนเห็นคะแนนรายชิ้น — นักเรียนจะเห็นแค่ ✅ "ส่งงานแล้ว" หรือ "ไม่ส่งงาน"
      แทน (ครูยังเห็นคะแนนทุกชิ้นตามปกติเสมอ ไม่มีผลกับหน้าครู)
    </p>
  </div>
  <input
    type="checkbox"
    disabled={readOnly}
    checked={showAssignmentScores}
    onChange={e => setShowAssignmentScores(e.target.checked)}
    className="w-5 h-5 accent-fuchsia-500 shrink-0"
  />
</label>
          <label className="flex items-center justify-between rounded-xl border-2 border-slate-100 px-4 py-3 cursor-pointer">
  <div>
    <p className="text-base font-black text-slate-900">เปิดให้นักเรียนล็อกอินดูงาน</p>
    <p className="text-[18px] text-slate-600 font-bold mt-0.5">ปิดไว้ถ้ายังไม่พร้อมให้นักเรียนเข้าดูเนื้อหาวิชานี้</p>
  </div>
  <input
    type="checkbox"
    disabled={readOnly}
    checked={studentPortalEnabled}
    onChange={e => setStudentPortalEnabled(e.target.checked)}
    className="w-5 h-5 accent-fuchsia-500 shrink-0"
  />
</label>

<label className="flex items-center justify-between rounded-xl border-2 border-slate-100 px-4 py-3 cursor-pointer">
  <div>
    <p className="text-base font-black text-slate-900">เปิดให้นักเรียนล็อกอินส่งงาน</p>
    <p className="text-[18px] text-slate-600 font-bold mt-0.5">ปิดไว้ถ้ายังไม่ต้องการให้นักเรียนส่งงานผ่านระบบ (ยังดูงานได้ตามปกติ)</p>
  </div>
  <input
    type="checkbox"
    disabled={readOnly}
    checked={studentSubmitEnabled}
    onChange={e => setStudentSubmitEnabled(e.target.checked)}
    className="w-5 h-5 accent-fuchsia-500 shrink-0"
  />
</label>

<label className="flex items-center justify-between rounded-xl border-2 border-slate-100 px-4 py-3 cursor-pointer">
  <div>
    <p className="text-base font-black text-slate-900">อนุญาตให้ส่งงานย้อนหลัง (ส่งช้า)</p>
    <p className="text-[18px] text-slate-600 font-bold mt-0.5">ถ้าปิด นักเรียนจะส่งงานไม่ได้หลังพ้นกำหนดส่ง</p>
  </div>
  <input
    type="checkbox"
    disabled={readOnly}
    checked={allowLateSubmission}
    onChange={e => setAllowLateSubmission(e.target.checked)}
    className="w-5 h-5 accent-fuchsia-500 shrink-0"
  />
</label>
        </div>
      </div>

      {error && <p className="mt-4 text-m font-black text-red-500 bg-red-50 rounded-lg px-3 py-2">⚠️ {error}</p>}

      {!readOnly && (
        <div className="flex items-center gap-3 mt-6">
          <button
            onClick={handleSave}
            disabled={saving || !dirty || scoreSumInvalid} 
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 hover:from-fuchsia-600 hover:to-pink-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-base shadow"
          >
            {saving ? "กำลังบันทึก..." : "💾 บันทึกการตั้งค่า"}
          </button>
          {!dirty && savedAt && (
            <span className="text-m font-black text-emerald-500">✅ บันทึกแล้ว</span>
          )}
          {dirty && <span className="text-m font-bold text-amber-500">มีการแก้ไขที่ยังไม่ได้บันทึก</span>}
        </div>
      )}
    </div>
  );
}

/* ---------------- หน้าเพจหลัก ---------------- */

export default function SmartClassRosterPage() {
  const router = useRouter();
  const params = useParams();
  const subjectId = params?.subjectId as string;
  const sectionId = params?.sectionId as string;

  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState<Subject | null>(null);
  const [classroom, setClassroom] = useState<Classroom | null>(null);
  const [section, setSection] = useState<SectionRow | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<TabKey>("roster");
  const [bannerMenu, setBannerMenu] = useState<BannerMenuKey | null>(null);
  const [currentUserId, setCurrentUserId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [isViewer, setIsViewer] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [previousSectionId, setPreviousSectionId] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  type Period = { timetable_entry_id: string; slot_number?: number; start_time?: string; end_time?: string };
  const [periods, setPeriods] = useState<Period[]>([]);
  const [timetableEntryId, setTimetableEntryId] = useState("");
  const [homeroomMap, setHomeroomMap] = useState<Record<string, { status: "present" | "absent" | "late" | "leave" }>>({});
  const [absentIds, setAbsentIds] = useState<Set<string>>(new Set());

useEffect(() => {
  if (!section?.id) return;
  let cancelled = false;
  (async () => {
    const today = localToday();
    try {
      const pr = await fetch(`/api/timetable/periods?subject_section_id=${section.id}&attendance_date=${today}`);
      const pj = await pr.json();
      const list: Period[] = pj.periods ?? [];

      const perPeriod = await Promise.all(
        list.map(async p => {
          const r = await fetch(`/api/subject-attendance?timetable_entry_id=${p.timetable_entry_id}&attendance_date=${today}`);
          const j = await r.json();
          return (j.records ?? []) as { student_id: string; status: string }[];
        })
      );

      const checked = perPeriod.filter(rs => rs.length > 0); // เฉพาะคาบที่เช็กชื่อแล้ว
      const result = new Set<string>();
      if (checked.length > 0) {
        students.forEach(s => {
          const allNotPresent = checked.every(rs => {
            const rec = rs.find(r => r.student_id === s.id);
            return !!rec && NOT_PRESENT_STATUSES.includes(rec.status);
          });
          if (allNotPresent) result.add(s.id);
        });
      }
      if (!cancelled) setAbsentIds(result);
    } catch {
      if (!cancelled) setAbsentIds(new Set());
    }
  })();
  return () => { cancelled = true; };
}, [section?.id, students, tab, bannerMenu]); // โหลดใหม่ทุกครั้งที่สลับแท็บ จึงเห็นผลหลังบันทึกเช็กชื่อ

const presentStudents = useMemo(
  () => students.filter(s => !absentIds.has(s.id)),
  [students, absentIds]
);

  // --- ตัวจับเวลาลอย: เปิด/ปิดจากหน้าเพจหลัก ให้ใช้งานได้ต่อเนื่องแม้สลับแท็บ/เมนูอื่น ---
  const [timerOpen, setTimerOpen] = useState(false);

  // --- สุ่มชื่อ: โหมด + dropdown จากแท็บล่าง ---
  const [randomMode, setRandomMode] = useState<RandomMode>("circle");
  const [randomMenuOpen, setRandomMenuOpen] = useState(false);

  // --- คะแนน ---
  const [presets, setPresets] = useState<ScorePreset[]>([]);
  const [studentScores, setStudentScores] = useState<Record<string, number>>({});
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [scoreTargets, setScoreTargets] = useState<Student[] | null>(null);
  const [academicYearLabel, setAcademicYearLabel] = useState("");
  const [academicYearId, setAcademicYearId] = useState<string | null>(null);
  const [homeroomTeacherName, setHomeroomTeacherName] = useState("");
  const [subjectTeacherName, setSubjectTeacherName] = useState("");
  const isArchived = !!subject?.is_archived;
const readOnly = isAdmin || isArchived || isViewer;   // viewer = ดูอย่างเดียวในภาพรวม

  useEffect(() => {
  (async () => {
    if (!section) return;

    const { data: sectionFull } = await supabase
      .from("subject_sections")
      .select("academic_year_id, teacher_id, co_teacher_id")
      .eq("id", section.id)
      .maybeSingle();

    if (sectionFull?.academic_year_id) {
      setAcademicYearId(sectionFull.academic_year_id);
      const { data: year } = await supabase
        .from("academic_years")
        .select("year_name, semester")
        .eq("id", sectionFull.academic_year_id)
        .maybeSingle();
      if (year) setAcademicYearLabel(`${year.year_name} ภาคเรียนที่ ${year.semester}`);
    }

    // ดึงครูครั้งเดียว: ครูผู้สอน 2 คน + ครูประจำชั้น 2 คน
    let homeroomIds: string[] = [];
    if (classroom) {
      const { data: room } = await supabase
        .from("classrooms")
        .select("homeroom_teacher_id, homeroom_teacher_2_id")
        .eq("id", classroom.id)
        .maybeSingle();
      homeroomIds = [room?.homeroom_teacher_id, room?.homeroom_teacher_2_id]
        .filter((v): v is string => !!v);
    }
    const subjectIds = [sectionFull?.teacher_id, sectionFull?.co_teacher_id]
      .filter((v): v is string => !!v);

    const allIds = Array.from(new Set([...homeroomIds, ...subjectIds]));
    if (allIds.length === 0) {
      setHomeroomTeacherName("");
      setSubjectTeacherName("");
      return;
    }

    const { data: users } = await supabase
      .from("users")
      .select("id, title, first_name, last_name")
      .in("id", allIds);

    const nameOf = (id: string) => {
      const u = (users ?? []).find((x: any) => x.id === id);
      return u ? `${u.title ?? ""}${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() : "";
    };

    // คั่นด้วยขึ้นบรรทัดใหม่ เพื่อให้ InfoBox แสดงทีละคน
    setHomeroomTeacherName(homeroomIds.map(nameOf).filter(Boolean).join("\n"));
    setSubjectTeacherName(subjectIds.map(nameOf).filter(Boolean).join("\n"));
  })();
}, [section, classroom]);

  useEffect(() => {
    (async () => {
      if (!sectionId) return;

      // ★ แก้: เพิ่ม student_submit_enabled เข้า select ด้วย (เดิมไม่มี ทำให้หลัง refresh
// ค่านี้เป็น undefined เสมอ แล้ว SubjectSettingsTab fallback เป็น true ทุกครั้ง
// ทั้งที่ใน DB บันทึกเป็น false ไปแล้วจริง ๆ ตอนกดบันทึกก่อนหน้านี้)
const { data: sec } = await supabase
  .from("subject_sections")
  .select("id, join_code, classroom_id, student_portal_enabled, student_submit_enabled, allow_late_submission, student_access_mode, grading_structure, formative_max_score, midterm_max_score, final_max_score, show_special_scores, show_assignment_scores")
  .eq("id", sectionId).maybeSingle();
setSection(sec as SectionRow);

const [{ data: subj }, { data: room }] = await Promise.all([
  supabase.from("subjects")
  .select("id, subject_code, name_th, subject_type, credit_hours, hours_per_year, score_group_code, score_group_weight_percent, grading_mode, pass_threshold_percent, score_period_mode, default_semester, grade_rounding_mode, is_archived, archived_semester, grading_structure, formative_max_score, midterm_max_score, final_max_score")
  .eq("id", subjectId).maybeSingle(),
        sec?.classroom_id
          ? supabase.from("classrooms").select("id, room_name, grade_group").eq("id", sec.classroom_id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      setSubject(subj as Subject);
      setClassroom(room as Classroom);

      if (sec?.classroom_id) {
  const rosterMap = await resolveRosterClassroomIds(supabase, [sec.classroom_id]);
  const rosterId = rosterMap[sec.classroom_id] ?? sec.classroom_id;

  const { data: studentsData, error: stuErr } = await supabase
    .from("students")
        .select("id, prefix, gender, birth_date, first_name, last_name, nick_name, seat_number, avatar_url")
    .eq("classroom_id", rosterId).is("moved_out_at", null)
    .order("seat_number");
  if (stuErr) console.error("โหลดนักเรียนไม่สำเร็จ:", stuErr);
  setStudents(((studentsData ?? []) as Student[]).map(s => withDisplayPrefix(s)));
}

      if (sec?.id) {
        try {
          const { data: presetRows } = await supabase
            .from("score_presets").select("id, label, points, emoji, sort_order")
            .eq("subject_section_id", sec.id).order("sort_order");
          if (presetRows && presetRows.length > 0) {
            setPresets(presetRows as ScorePreset[]);
          } else {
            setPresets(DEFAULT_PRESETS.map((p, i) => ({ ...p, id: `local-${i}` })));
          }

          const { data: eventRows } = await supabase
            .from("score_events").select("student_id, points")
            .eq("subject_section_id", sec.id);
          const totals: Record<string, number> = {};
          (eventRows ?? []).forEach((r: any) => { totals[r.student_id] = (totals[r.student_id] ?? 0) + r.points; });
          setStudentScores(totals);
        } catch {
          setPresets(DEFAULT_PRESETS.map((p, i) => ({ ...p, id: `local-${i}` })));
        }
      }

      setLoading(false);
    })();
  }, [subjectId, sectionId]);

  useEffect(() => {
    (async () => {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (authUser) {
        const { data: profile } = await supabase.from("users").select("id, role").eq("auth_id", authUser.id).maybeSingle();
        if (profile) {
          setCurrentUserId(profile.id);
          setIsAdmin(!!profile.role && ["admin", "executive"].includes(profile.role));
        }
      }
    })();
  }, []);

  useEffect(() => {
  (async () => {
    if (!sectionId || !currentUserId) return;
    const { data: sec } = await supabase.from("subject_sections")
      .select("teacher_id, co_teacher_id, previous_section_id, subject_id, classroom_id")
      .eq("id", sectionId).maybeSingle();
    setPreviousSectionId(sec?.previous_section_id ?? null);

    // 1) เป็นครูหลัก/ครูร่วมของ section
    let owner = sec?.teacher_id === currentUserId || sec?.co_teacher_id === currentUserId;

    // 2) ★ ไม่อยู่ใน section แต่มีชื่อในตารางสอนของวิชา+ห้องนี้ (รวมครูพี่เลี้ยง = teacher_id_2)
    //    เช็คห้องเดียวกันทุกเทอม (ห้อง อ./ป. ใช้ section ของเทอม 1 ทั้งปี)
    if (!owner && sec?.classroom_id) {
      const { data: room } = await supabase.from("classrooms")
        .select("grade_group, room_name").eq("id", sec.classroom_id).maybeSingle();
      let roomIds = [sec.classroom_id];
      if (room?.room_name) {
        const { data: sibs } = await supabase.from("classrooms").select("id")
          .eq("grade_group", room.grade_group ?? "").eq("room_name", room.room_name);
        roomIds = [...new Set([...roomIds, ...(sibs ?? []).map((r: any) => r.id)])];
      }
      const { data: te } = await supabase.from("timetable_entries").select("id")
        .eq("subject_id", sec.subject_id ?? subjectId).in("classroom_id", roomIds)
        .or(`teacher_id.eq.${currentUserId},teacher_id_2.eq.${currentUserId}`).limit(1);
      owner = !!te && te.length > 0;
    }

    setIsOwner(owner);
    if (owner) { setIsViewer(false); return; }

    // 3) ดูอย่างเดียว เฉพาะคนที่ได้สิทธิ์ viewer จริง (ครูเทอมก่อน)
    const { data: acc } = await supabase.from("section_teacher_access")
      .select("id").eq("section_id", sectionId).eq("teacher_id", currentUserId)
      .eq("access_level", "viewer").maybeSingle();
    setIsViewer(!!acc);
  })();
}, [sectionId, currentUserId, subjectId]);

  // แอดมิน/ผู้บริหาร ไม่มีแท็บล่าง เลยต้อง default ไปที่ "ข้อมูลเช็กชื่อ" เสมอ
  useEffect(() => {
    if (isAdmin && !bannerMenu) setBannerMenu("attendanceInfo");
  }, [isAdmin, bannerMenu]);

  useEffect(() => {
    (async () => {
      if (!section?.id || !selectedDate) { setPeriods([]); setTimetableEntryId(""); return; }
      const res = await fetch(`/api/timetable/periods?subject_section_id=${section.id}&attendance_date=${selectedDate}`);
      const json = await res.json();
      const list = json.periods ?? [];
      setPeriods(list);
      setTimetableEntryId(list.length > 0 ? list[0].timetable_entry_id : "");
    })();
  }, [section?.id, selectedDate]);

  useEffect(() => {
    (async () => {
      if (!section?.classroom_id || !selectedDate) { setHomeroomMap({}); return; }
      const { data } = await supabase
        .from("attendance_records")
        .select("student_id, status")
        .eq("classroom_id", section.classroom_id)
        .eq("attendance_date", selectedDate);
      const map: Record<string, { status: any }> = {};
      (data ?? []).forEach((r: any) => { map[r.student_id] = { status: r.status }; });
      setHomeroomMap(map);
    })();
  }, [section?.classroom_id, selectedDate]);

  const inviteUrl = useMemo(() => {
    if (typeof window === "undefined" || !section) return "";
    return `${window.location.origin}/join/${section.join_code}`;
  }, [section]);

  async function copyInvite() {
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  // --- helpers คะแนน ---
  function toggleSelectMode() {
    setSelectMode(v => !v);
    setSelectedIds(new Set());
  }
  function toggleStudentSelected(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }
  function toggleSelectAll() {
  setSelectedIds(prev =>
    prev.size === presentStudents.length ? new Set() : new Set(presentStudents.map(s => s.id))
  );
}
function handleCardClick(student: Student) {
  if (isArchived || absentIds.has(student.id)) return;
  if (selectMode) toggleStudentSelected(student.id);
  else setScoreTargets([student]);
}
function openScoreForSelected() {
  const chosen = presentStudents.filter(s => selectedIds.has(s.id));
  if (chosen.length > 0) setScoreTargets(chosen);
}

  // --- เมนูมุมซ้ายล่างของแบนเนอร์ ---
  function handleBannerMenuClick(key: BannerMenuKey) {
    setBannerMenu(key);
  }

  async function handleGiveScore(preset: ScorePreset | null, customPoints?: number) {
    if (!scoreTargets || !section?.id) return;
    const points = preset ? preset.points : (customPoints ?? 0);
    if (points === 0) return;
    const validTargets = scoreTargets.filter(s => !absentIds.has(s.id));
if (validTargets.length === 0) { setScoreTargets(null); return; }

    // เสียงไฟล์จริงตามเครื่องหมายคะแนน (บวก/ลบ) จาก public/sounds/
    playPointSound(points);

    let presetId: string | null = preset?.id ?? null;
    if (preset && preset.id.startsWith("local-")) {
      try {
        const { data } = await supabase
          .from("score_presets")
          .insert({ subject_section_id: section.id, label: preset.label, points: preset.points, emoji: preset.emoji, sort_order: preset.sort_order })
          .select().maybeSingle();
        if (data) {
          presetId = data.id;
          setPresets(prev => prev.map(p => (p.id === preset.id ? (data as ScorePreset) : p)));
        }
      } catch {
        presetId = null;
      }
    }

    const rows = validTargets.map(s => ({
      student_id: s.id,
      subject_section_id: section.id,
      preset_id: presetId,
      points,
      created_by: currentUserId || null,
    }));

    try {
      await supabase.from("score_events").insert(rows);
    } catch {
      // ถ้าตาราง score_events ยังไม่ถูกสร้าง ให้ยังอัปเดตหน้าจอไว้ก่อนเพื่อไม่บล็อกครู
    }

    setStudentScores(prev => {
      const next = { ...prev };
      validTargets.forEach(s => { next[s.id] = (next[s.id] ?? 0) + points; });
      return next;
    });
    setScoreTargets(null);
    setSelectMode(false);
    setSelectedIds(new Set());
  }

  async function handleAddPreset(label: string, points: number, emoji: string) {
    if (!section?.id) return;
    try {
      const { data } = await supabase
        .from("score_presets")
        .insert({ subject_section_id: section.id, label, points, emoji, sort_order: presets.length })
        .select().maybeSingle();
      if (data) setPresets(prev => [...prev, data as ScorePreset]);
    } catch {
      setPresets(prev => [...prev, { id: `local-${prev.length}`, label, points, emoji, sort_order: prev.length }]);
    }
  }

  async function handleDeletePreset(presetId: string) {
    const removed = presets.find(p => p.id === presetId) ?? null;
    setPresets(prev => prev.filter(p => p.id !== presetId));

    if (presetId.startsWith("local-")) return;

    try {
      const res = await fetch("/api/score-presets/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preset_id: presetId }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error ?? "ลบการ์ดไม่สำเร็จ");
      }
    } catch (e: any) {
      if (removed) setPresets(prev => [...prev, removed].sort((a, b) => a.sort_order - b.sort_order));
      alert("ลบการ์ดไม่สำเร็จ: " + (e?.message ?? "unknown error"));
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center font-['TH_Sarabun_New',_sans-serif]">
        <div className="text-fuchsia-500 font-black text-xlanimate-pulse">กำลังโหลดรายชื่อ...</div>
      </div>
    );
  }
  if (!section || !subject) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center font-['TH_Sarabun_New',_sans-serif]">
        <p className="text-red-500 font-black">❌ ไม่พบข้อมูลห้องนี้</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-fuchsia-50/40 pb-24 font-['TH_Sarabun_New',_sans-serif]">
      {showQr && <QrCodeModal inviteUrl={inviteUrl} onClose={() => setShowQr(false)} />}
      {scoreTargets && (
        <ScoreModal
          students={scoreTargets}
          presets={presets}
          usageCounts={studentScores}
          onClose={() => setScoreTargets(null)}
          onGiveScore={handleGiveScore}
          onAddPreset={handleAddPreset}
          onDeletePreset={handleDeletePreset}
        />
      )}

      {/* ตัวจับเวลาลอย: อยู่นอกเนื้อหาของแท็บ จึงใช้งานได้ต่อเนื่องแม้สลับแท็บ/เมนูอื่น */}
      <FloatingTimer open={timerOpen} onClose={() => setTimerOpen(false)} />

      <div className="bg-gradient-to-br from-purple-500 via-fuchsia-500 to-pink-500 px-4 pt-4 pb-6 print:hidden">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 mb-4">
          <button onClick={() => router.push("/dashboard")}
            title="กลับแดชบอร์ด"
            className="w-9 h-9 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-sm flex items-center justify-center text-white text-2xl transition-colors">🏠</button>
          <button onClick={() => router.push("/smartclass")}
            title="กลับหน้า Smart Class"
            className="w-9 h-9 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-sm flex items-center justify-center text-white text-2xl font-black transition-colors">📚</button>
            <button onClick={() => router.push(`/smartclass/${subjectId}`)}
              title="กลับหน้ารายห้องของวิชานี้"
              className="w-9 h-9 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-sm flex items-center justify-center text-white text-xltransition-colors">←</button>
                    </div>
          <div className="w-9 sm:hidden" />
        </div>

        <div className="text-center px-2">
          <h1 className="text-4xl sm:text-4xl font-black text-white leading-tight drop-shadow-sm">{subject.name_th}</h1>
<p className="text-white text-xlfont-black mt-1 leading-snug">
  {subject.subject_code} · {classroom?.grade_group} {classroom?.room_name} · 👥 {students.length} คน
</p>
{isArchived && (
  <p className="mt-2 inline-block px-4 py-1.5 rounded-full bg-white/90 text-slate-600 font-black text-base">
    📦 เก็บเข้าคลังแล้ว (ภาคเรียนที่ {subject.archived_semester ?? "-"}) · ดูข้อมูลได้อย่างเดียว
  </p>
)}
{isViewer && (
  <p className="mt-2 inline-block px-4 py-1.5 rounded-full bg-white/90 text-slate-600 font-black text-base">
    👁️ คุณเคยสอนวิชานี้ในเทอม 1 · ดูอย่างเดียว
    {previousSectionId && (
      <button onClick={() => router.push(`/smartclass/${subjectId}/${previousSectionId}`)}
        className="ml-2 underline text-fuchsia-600">ไปห้องเทอม 1 ที่แก้ไขได้</button>
    )}
  </p>
)}
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-between mt-4">
          <div className="flex items-center gap-2 flex-wrap justify-center">
            {(isAdmin ? BANNER_MENU.filter(m => ["attendanceInfo","totalScore","reports"].includes(m.key)) : BANNER_MENU).map(m => (
              <button
  key={m.key}
  onClick={() => handleBannerMenuClick(m.key)}
  className={`flex items-center gap-2 px-4 py-3 rounded-xl font-black text-m backdrop-blur-sm transition-colors ${
    bannerMenu === m.key ? "bg-white text-fuchsia-700 shadow-sm" : "bg-white/20 hover:bg-white/30 text-white"
  }`}
>
  <span className="text-base">{m.icon}</span>{m.label}
</button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-center">
            <div className="bg-white/20 backdrop-blur-sm rounded-xl px-4 py-2.5 flex items-center gap-2">
  <span className="text-white/80 text-m font-bold">รหัสเข้าวิชา</span>
  <span className="font-black text-white font-mono tracking-widest text-xl">{section.join_code}</span>
</div>
<button onClick={copyInvite} className="px-4 py-2.5 rounded-xl bg-white text-fuchsia-700 font-black text-m hover:bg-pink-50 shadow-sm transition-colors">
  {copied ? "✅ คัดลอกแล้ว" : "📋 คัดลอกลิงก์เชิญ"}
</button>
<button onClick={() => setShowQr(true)} className="px-4 py-2.5 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-sm text-white font-black text-m transition-colors">
  📷 QR
</button>
          </div>
        </div>
      </div>

      <main className={`p-4 lg:p-6 mx-auto w-full ${
        bannerMenu === "assignments" ? "max-w-[1600px]"
        : tab === "roster" || tab === "attendance" ? "max-w-[1600px]"
        : tab === "random" ? "max-w-[1900px]"
        : "max-w-4xl"
      }`}>
{bannerMenu === "assignments" && section && (
  <fieldset disabled={isArchived} className="min-w-0 border-0 p-0 m-0">
    <AssignmentsTool
      sectionId={section.id}
      subjectId={subjectId}
      students={students}
      currentUserId={currentUserId}
      academicYearId={academicYearId}
    />
  </fieldset>
)}
        {bannerMenu === "insights" && classroom && (
          <InsightsTool
            currentUserId={currentUserId}
            subjectId={subjectId}
            classroomId={classroom.id}
          />
        )}
        {bannerMenu === "reports" && section && (
  <ReportsHubTool
    sectionId={section.id}
    subjectId={subjectId}
    academicYearId={academicYearId}
    subjectTitle={subject.name_th}
    subjectCode={subject.subject_code}
    classroomLabel={`${classroom?.grade_group ?? ""} ${classroom?.room_name ?? ""}`}
    students={students}
    currentUserId={currentUserId}
    readOnly={readOnly}
    formativeMaxScore={(section as any).formative_max_score}
    midtermMaxScore={(section as any).midterm_max_score}
    finalMaxScore={(section as any).final_max_score}
    gradeRoundingMode={(subject as any).grade_rounding_mode === "round_up" ? "round_up" : "truncate"}
    showSpecialScores={section.show_special_scores ?? true}
    subjectTeacherName={subjectTeacherName}
    gradingMode={subject.grading_mode}
    passThresholdPercent={subject.pass_threshold_percent}
  />
)}
        {bannerMenu === "attendanceInfo" && section && (
          <AttendanceOverviewTool
            sectionId={section.id}
            subjectTitle={subject.name_th}
            subjectCode={subject.subject_code}
            joinCode={section.join_code}
            students={students}
            onCreateNew={() => { setBannerMenu(null); setTab("attendance"); }}
            onOpenSettings={() => setBannerMenu("settings")}
            onOpenDate={(date) => { setSelectedDate(date); setBannerMenu(null); setTab("attendance"); }}
            readOnly={readOnly}
          />
        )}
        {bannerMenu === "totalScore" && section && (
          <GradeOverviewTool
            sectionId={section.id}
            subjectTitle={subject.name_th}
            subjectCode={subject.subject_code}
            students={students}
            classroomLabel={`${classroom?.grade_group ?? ""} ${classroom?.room_name ?? ""}`}
            academicYearLabel={academicYearLabel}
            homeroomTeacherName={homeroomTeacherName}
            subjectTeacherName={subjectTeacherName}
            currentUserId={currentUserId}
            readOnly={readOnly}
            gradingMode={subject.grading_mode}
    passThresholdPercent={subject.pass_threshold_percent}
    gradingStructure={(section as any).grading_structure}   
    formativeMaxScore={(section as any).formative_max_score}
    midtermMaxScore={(section as any).midterm_max_score}
    finalMaxScore={(section as any).final_max_score} 
    showSpecialScores={section.show_special_scores ?? true}
    showAssignmentScores={section.show_assignment_scores ?? true}
    gradeRoundingMode={(subject as any).grade_rounding_mode ?? "truncate"}
          />
        )}
        {bannerMenu === "settings" && section && subject && (
  <SubjectSettingsTab
  subject={subject}
  classroom={classroom}
  section={section}
  readOnly={readOnly}
  canToggleArchive={!isAdmin}
  onSubjectSaved={(updated) => setSubject(prev => prev ? { ...prev, ...updated } : prev)}
  onSectionSaved={(updated) => setSection(prev => prev ? { ...prev, ...updated } : prev)}
/>
)}
        {!bannerMenu && !isAdmin && tab === "roster" && (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-6 w-full">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-5">
              <h2 className="font-black text-slate-900 text-m flex items-center gap-1.5">👥 รายชื่อนักเรียน</h2>
              <div className="flex items-center gap-2 flex-wrap">
                {selectMode && (
                  <button onClick={toggleSelectAll} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-m transition-colors">
                    {selectedIds.size === presentStudents.length ? "ยกเลิกเลือกทั้งหมด" : "เลือกทั้งหมด"}
                  </button>
                )}
                {selectMode && selectedIds.size > 0 && (
                  <button onClick={openScoreForSelected} className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-fuchsia-500 to-pink-500 hover:from-fuchsia-600 hover:to-pink-600 text-white font-black text-m shadow-sm transition-colors">
                    ⭐ ให้คะแนนที่เลือก ({selectedIds.size})
                  </button>
                )}
                {!isArchived && (
                <button
                  onClick={toggleSelectMode}
                  className={`px-3 py-1.5 rounded-lg font-black text-m shadow-sm transition-colors ${
                    selectMode ? "bg-fuchsia-500 hover:bg-fuchsia-600 text-white" : "bg-purple-50 hover:bg-purple-100 text-purple-600 border border-purple-200"
                  }`}
                >
                  {selectMode ? "✓ กำลังเลือกการ์ด" : "เลือกการ์ดนักเรียน"}
                </button>
                )}
              </div>
            </div>

            {students.length === 0 ? (
              <div className="text-center py-10 text-slate-600">
                <p className="text-3xl mb-2">📭</p>
                <p className="font-bold text-base">ยังไม่มีนักเรียนในห้องนี้</p>
              </div>
            ) : (
              <div className="grid gap-3 sm:gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {students.map((s, i) => (
                  <StudentCard
                    key={s.id}
                    student={s}
                    index={i}
                    score={studentScores[s.id] ?? 0}
                    selectMode={selectMode}
                    selected={selectedIds.has(s.id)}
                    absent={absentIds.has(s.id)} 
                    onClick={() => handleCardClick(s)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {!bannerMenu && !isAdmin && tab === "attendance" && (
  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
    <AttendanceTool
      sectionId={section.id}
      classroomId={section.classroom_id}
      date={selectedDate}
      students={students}
      currentUserId={currentUserId}
      referenceLabel="โฮมรูม"
      readOnly={isArchived || isViewer}
      onDateSwapped={(fromDate, toDate) => setSelectedDate(toDate)}
    />
  </div>
)}            
        {!bannerMenu && !isAdmin && tab === "random" && (
          <RandomPickerTab students={presentStudents} mode={randomMode}
  onOpenScore={isArchived ? undefined : s => setScoreTargets([s])}
  scoreModalOpen={!!scoreTargets} />
        )}
        {!bannerMenu && !isAdmin && tab === "tools" && (
          <ToolsTab students={students} onOpenTimer={() => setTimerOpen(true)} />
        )}
      </main>

      {/* แท็บด้านล่าง */}
      {!isAdmin && (
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 shadow-[0_-2px_8px_rgba(0,0,0,0.04)] z-40 print:hidden">
        {randomMenuOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setRandomMenuOpen(false)} />
            <div className="absolute z-20 bottom-full mb-2 left-1/2 -translate-x-1/2 w-64 bg-white rounded-2xl border border-slate-100 shadow-xl p-2 space-y-1.5">
              {(Object.keys(MODE_INFO) as RandomMode[]).map(k => (
                <button
                  key={k}
                  onClick={() => {
                    setRandomMode(k);
                    setBannerMenu(null);
                    setTab("random");
                    setRandomMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-4 py-2.5 rounded-full text-base font-black text-left transition-opacity ${MODE_INFO[k].bg} ${MODE_INFO[k].text} ${
                    tab === "random" && randomMode === k && !bannerMenu ? "ring-2 ring-current opacity-100" : "opacity-80 hover:opacity-100"
                  }`}
                >
                  <span className="text-xl">{MODE_INFO[k].icon}</span>{MODE_INFO[k].label}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="max-w-4xl mx-auto grid grid-cols-4">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => {
                if (t.key === "random") {
                  // ถ้าอยู่ในแท็บสุ่มชื่ออยู่แล้ว ให้กดเปิด/ปิด dropdown เมนูย่อยแทนการนำทางซ้ำ
                  if (tab === "random" && !bannerMenu) {
                    setRandomMenuOpen(v => !v);
                  } else {
                    setBannerMenu(null);
                    setTab("random");
                    setRandomMenuOpen(true);
                  }
                } else {
                  setBannerMenu(null);
                  setTab(t.key);
                  setRandomMenuOpen(false);
                }
              }}
               className={`flex flex-col items-center gap-1 py-3.5 text-base font-black ${
    !bannerMenu && tab === t.key ? "text-fuchsia-600" : "text-slate-600"
  }`}>
  <span className="text-2xl leading-none">{t.icon}</span>
  {t.label}
</button>
          ))}
        </div>
      </div>
      )}
    </div>
  );
}