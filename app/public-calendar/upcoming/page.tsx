"use client";

/**
 * PUBLIC CALENDAR PAGE (v2 — redesigned)
 * วางที่: app/public-calendar/page.tsx
 *
 * - ไม่ต้อง login / read-only
 * - แสดงเฉพาะ status='approved' + is_public=true + target_roles มี all/student/parent
 * - Responsive: มือถือใช้งานง่าย, เดสก์ท็อปแสดงผลเต็ม
 */

import { useEffect, useState, useMemo, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

// ══════════════════════════════════════════════════════
// Settings
// ══════════════════════════════════════════════════════
const SCHOOL_NAME = "โรงเรียนวัดเขียนเขต"; // ← แก้ชื่อโรงเรียนตรงนี้
const PUBLIC_AUDIENCES = ["all", "student", "parent"];

type CalView = "agenda" | "month" | "week" | "day";

interface CalEvent {
  id: string;
  title: string;
  description?: string;
  schedule?: string;
  categories: string[];
  location?: string;
  start_date: string;
  end_date: string;
  start_time?: string;
  end_time?: string;
  is_all_day: boolean;
  status: string;
  is_public: boolean;
  target_roles: string[];
  color_override?: string;
  attachment_urls: string[];
  attachment_mimes?: string[];
}

const CATEGORIES: Record<string, { label: string; color: string; text: string }> = {
  academic:  { label: "วิชาการ",        color: "#2563eb", text: "#1e40af" },
  budget:    { label: "งบประมาณ",       color: "#059669", text: "#065f46" },
  general:   { label: "ทั่วไป",         color: "#64748b", text: "#334155" },
  personnel: { label: "บุคคล",          color: "#b45309", text: "#78350f" },
  parent:    { label: "ผู้ปกครอง",      color: "#7c3aed", text: "#5b21b6" },
  student:   { label: "กิจการนักเรียน", color: "#65a30d", text: "#3f6212" },
  holiday:   { label: "วันหยุด",        color: "#e11d48", text: "#9f1239" },
  meeting:   { label: "ประชุม",         color: "#4f46e5", text: "#3730a3" },
  training:  { label: "อบรม",           color: "#9333ea", text: "#6b21a8" },
  important: { label: "วันสำคัญ",       color: "#ea580c", text: "#9a3412" },
};
const ALL_CATS = Object.keys(CATEGORIES);

const TH_MONTHS = ["มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน","กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม"];
const TH_MONTHS_SHORT = ["ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."];
const TH_DAYS_SHORT = ["อา","จ","อ","พ","พฤ","ศ","ส"];
const TH_DAYS_FULL  = ["อาทิตย์","จันทร์","อังคาร","พุธ","พฤหัสบดี","ศุกร์","เสาร์"];

// ══════════════════════════════════════════════════════
// Helpers
// ══════════════════════════════════════════════════════
const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const toDate = (s: string) => new Date(s + "T00:00:00");
const addDays = (d: Date, n: number) => { const r = new Date(d); r.setDate(r.getDate()+n); return r; };
const startOfWeek = (d: Date) => { const r = new Date(d); r.setDate(d.getDate()-d.getDay()); return r; };

const evColor = (ev: CalEvent) => ev.color_override ?? CATEGORIES[ev.categories?.[0]]?.color ?? "#64748b";
const evText  = (ev: CalEvent) => ev.color_override ?? CATEGORIES[ev.categories?.[0]]?.text ?? "#334155";

function thaiDate(iso: string) {
  const d = toDate(iso);
  return `${d.getDate()} ${TH_MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()+543}`;
}
function dateRangeLabel(s: string, e: string) {
  if (s === e) return thaiDate(s);
  const a = toDate(s), b = toDate(e);
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear())
    return `${a.getDate()}–${b.getDate()} ${TH_MONTHS_SHORT[b.getMonth()]} ${b.getFullYear()+543}`;
  return `${thaiDate(s)} – ${thaiDate(e)}`;
}
function timeLabel(ev: CalEvent) {
  if (ev.is_all_day || !ev.start_time) return "ทั้งวัน";
  return `${ev.start_time.slice(0,5)}${ev.end_time ? ` – ${ev.end_time.slice(0,5)}` : ""} น.`;
}

// ══════════════════════════════════════════════════════
// Icons
// ══════════════════════════════════════════════════════
const ICON_PATHS: Record<string, string> = {
  calendar: "M8 2v3M16 2v3M3.5 9h17M5 4.5h14A1.5 1.5 0 0120.5 6v13a1.5 1.5 0 01-1.5 1.5H5A1.5 1.5 0 013.5 19V6A1.5 1.5 0 015 4.5z",
  clock: "M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  pin: "M12 21s-7-5.6-7-11a7 7 0 1114 0c0 5.4-7 11-7 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  left: "M15 18l-6-6 6-6",
  right: "M9 18l6-6-6-6",
  close: "M6 6l12 12M18 6L6 18",
  file: "M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5zM14 3v5h5",
};
function Icon({ name, className = "w-4 h-4" }: { name: keyof typeof ICON_PATHS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

// ══════════════════════════════════════════════════════
// Small components
// ══════════════════════════════════════════════════════
function CatChips({ cats }: { cats: string[] }) {
  return (
    <>
      {(cats || []).map(c => {
        const cfg = CATEGORIES[c];
        if (!cfg) return null;
        return (
          <span key={c} className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full"
            style={{ background: cfg.color + "14", color: cfg.text }}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: cfg.color }} />
            {cfg.label}
          </span>
        );
      })}
    </>
  );
}

function EventPill({ ev, onClick, wrap }: { ev: CalEvent; onClick: () => void; wrap?: boolean }) {
  return (
    <button type="button" onClick={e => { e.stopPropagation(); onClick(); }}
      className={`block w-full text-left text-[11px] font-semibold rounded-md px-1.5 py-1 hover:brightness-95 transition ${wrap ? "" : "truncate"}`}
      style={{ background: evColor(ev) + "1A", color: evText(ev), borderLeft: `3px solid ${evColor(ev)}` }}>
      {ev.title}
    </button>
  );
}

function EventCard({ ev, today, onClick }: { ev: CalEvent; today: string; onClick: () => void }) {
  const color = evColor(ev);
  const past = ev.end_date < today;
  const ongoing = ev.start_date <= today && ev.end_date >= today;
  const multi = ev.start_date !== ev.end_date;
  return (
    <button type="button" onClick={onClick}
      className={`group w-full text-left bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-md hover:-translate-y-px transition-all overflow-hidden flex ${past ? "opacity-60 hover:opacity-100" : ""}`}>
      <span className="w-1.5 shrink-0" style={{ background: color }} />
      <div className="flex-1 min-w-0 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
          <CatChips cats={ev.categories} />
          {ongoing && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
              ● กำลังดำเนินการ
            </span>
          )}
        </div>
        <h3 className="font-semibold text-slate-800 text-[15px] leading-snug">{ev.title}</h3>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-slate-500">
          <span className="inline-flex items-center gap-1.5"><Icon name="clock" className="w-3.5 h-3.5" />{timeLabel(ev)}</span>
          {ev.location && <span className="inline-flex items-center gap-1.5"><Icon name="pin" className="w-3.5 h-3.5" />{ev.location}</span>}
          {multi && <span className="inline-flex items-center gap-1.5"><Icon name="calendar" className="w-3.5 h-3.5" />{dateRangeLabel(ev.start_date, ev.end_date)}</span>}
        </div>
      </div>
      <div className="hidden sm:flex items-center pr-3 text-slate-300 group-hover:text-slate-500 transition-colors">
        <Icon name="right" className="w-5 h-5" />
      </div>
    </button>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="text-center py-14 px-4 bg-white rounded-3xl border border-dashed border-slate-200">
      <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
        <Icon name="calendar" className="w-7 h-7" />
      </div>
      <p className="text-sm font-medium text-slate-500">{text}</p>
    </div>
  );
}

// ══════════════════════════════════════════════════════
// Detail modal (bottom sheet บนมือถือ)
// ══════════════════════════════════════════════════════
function InfoRow({ icon, children }: { icon: keyof typeof ICON_PATHS; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-9 h-9 shrink-0 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
        <Icon name={icon} className="w-[18px] h-[18px]" />
      </span>
      <div className="pt-1.5 text-sm text-slate-700 font-medium leading-snug">{children}</div>
    </div>
  );
}

function Attachment({ url, mime }: { url: string; mime?: string }) {
  const name = url.split("?")[0].split("/").pop() ?? "ไฟล์แนบ";
  const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  const isImg = mime ? mime.startsWith("image/") : ["jpg","jpeg","png","gif","webp"].includes(ext);
  return (
    <div className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
      {isImg && (
        <a href={url} target="_blank" rel="noreferrer">
          <img src={url} alt={name} className="w-full max-h-64 object-contain bg-slate-100" />
        </a>
      )}
      <a href={url} target="_blank" rel="noreferrer"
        className="flex items-center gap-3 px-3.5 py-3 hover:bg-slate-100 transition-colors">
        <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
          <Icon name="file" className="w-[18px] h-[18px]" />
        </span>
        <span className="flex-1 min-w-0 text-sm font-semibold text-slate-700 truncate">{isImg ? "ดูรูปภาพ" : "เปิดเอกสารแนบ"}</span>
        <span className="text-xs font-bold text-blue-600">เปิด ↗</span>
      </a>
    </div>
  );
}

function EventModal({ ev, onClose }: { ev: CalEvent; onClose: () => void }) {
  const color = evColor(ev);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-sm sm:p-4"
      onClick={onClose}>
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
        onClick={e => e.stopPropagation()}>
        <div className="h-1.5 w-full shrink-0" style={{ background: color }} />
        <div className="px-5 pt-4 pb-3 flex items-start gap-3 shrink-0">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap gap-1.5 mb-2"><CatChips cats={ev.categories} /></div>
            <h2 className="text-lg font-bold text-slate-800 leading-snug">{ev.title}</h2>
          </div>
          <button onClick={onClose} aria-label="ปิด"
            className="w-9 h-9 shrink-0 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors">
            <Icon name="close" className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 pb-5 space-y-4">
          <div className="space-y-3">
            <InfoRow icon="calendar">{dateRangeLabel(ev.start_date, ev.end_date)}</InfoRow>
            <InfoRow icon="clock">{timeLabel(ev)}</InfoRow>
            {ev.location && <InfoRow icon="pin">{ev.location}</InfoRow>}
          </div>

          {ev.description && (
            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">{ev.description}</p>
          )}

          {ev.schedule && (
            <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">กำหนดการ</p>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{ev.schedule}</p>
            </div>
          )}

          {(ev.attachment_urls ?? []).length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">เอกสารแนบ</p>
              {ev.attachment_urls.map((url, i) => (
                <Attachment key={i} url={url} mime={ev.attachment_mimes?.[i]} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════
// Views
// ══════════════════════════════════════════════════════
function AgendaView({ year, month, events, today, onEventClick }: {
  year: number; month: number; events: CalEvent[]; today: string; onEventClick: (e: CalEvent) => void;
}) {
  const mStart = ymd(new Date(year, month, 1));
  const mEnd = ymd(new Date(year, month + 1, 0));

  const groups = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    events
      .filter(e => e.end_date >= mStart && e.start_date <= mEnd)
      .forEach(e => {
        const key = e.start_date < mStart ? mStart : e.start_date;
        map.set(key, [...(map.get(key) ?? []), e]);
      });
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [events, mStart, mEnd]);

  if (groups.length === 0) return <EmptyState text="ไม่มีกิจกรรมในเดือนนี้" />;

  return (
    <div className="space-y-5">
      {groups.map(([date, evs]) => {
        const d = toDate(date);
        const isToday = date === today;
        const dow = d.getDay();
        return (
          <section key={date} className="flex gap-3 sm:gap-4">
            <div className="w-14 sm:w-16 shrink-0">
              <div className={`sticky top-[150px] rounded-2xl text-center py-2.5 border ${
                isToday ? "bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-600/20" : "bg-white border-slate-200/80"}`}>
                <div className={`text-[11px] font-semibold ${isToday ? "text-blue-100" : dow === 0 ? "text-rose-500" : dow === 6 ? "text-blue-500" : "text-slate-400"}`}>
                  {TH_DAYS_FULL[dow]}
                </div>
                <div className={`text-2xl font-bold leading-tight ${isToday ? "text-white" : "text-slate-800"}`}>{d.getDate()}</div>
                <div className={`text-[11px] font-medium ${isToday ? "text-blue-100" : "text-slate-400"}`}>{TH_MONTHS_SHORT[d.getMonth()]}</div>
              </div>
              {isToday && <p className="text-center text-[10px] font-bold text-blue-600 mt-1">วันนี้</p>}
            </div>
            <div className="flex-1 min-w-0 space-y-2.5">
              {evs.map(ev => <EventCard key={ev.id} ev={ev} today={today} onClick={() => onEventClick(ev)} />)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function MonthView({ year, month, events, today, selected, onSelect, onEventClick }: {
  year: number; month: number; events: CalEvent[]; today: string; selected: string;
  onSelect: (d: string) => void; onEventClick: (e: CalEvent) => void;
}) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const pad = first.getDay();
  const total = Math.ceil((pad + last.getDate()) / 7) * 7;
  const cells: (Date | null)[] = Array.from({ length: total }, (_, i) => {
    const n = i - pad + 1;
    return n >= 1 && n <= last.getDate() ? new Date(year, month, n) : null;
  });
  const selEvs = events.filter(e => e.start_date <= selected && e.end_date >= selected);
  const selD = toDate(selected);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="grid grid-cols-7 bg-slate-50/80 border-b border-slate-100">
          {TH_DAYS_SHORT.map((d, i) => (
            <div key={i} className={`text-center py-2.5 text-xs font-bold ${i === 0 ? "text-rose-500" : i === 6 ? "text-blue-500" : "text-slate-400"}`}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const cellCls = "min-h-[58px] md:min-h-[108px] border-b border-r border-slate-100";
            if (!d) return <div key={i} className={`${cellCls} bg-slate-50/50`} />;
            const ds = ymd(d);
            const evs = events.filter(e => e.start_date <= ds && e.end_date >= ds);
            const isToday = ds === today;
            const isSel = ds === selected;
            return (
              <div key={i} onClick={() => onSelect(ds)}
                className={`${cellCls} p-1 md:p-1.5 cursor-pointer transition-colors ${isSel ? "bg-blue-50/80" : "hover:bg-slate-50"}`}>
                <div className="flex justify-center md:justify-start">
                  <span className={`w-7 h-7 flex items-center justify-center rounded-full text-[13px] font-semibold ${
                    isToday ? "bg-blue-600 text-white" : isSel ? "bg-blue-100 text-blue-700"
                    : d.getDay() === 0 ? "text-rose-500" : d.getDay() === 6 ? "text-blue-500" : "text-slate-600"}`}>
                    {d.getDate()}
                  </span>
                </div>
                {/* มือถือ: จุดสี */}
                <div className="flex md:hidden justify-center gap-0.5 mt-1 flex-wrap">
                  {evs.slice(0, 3).map(ev => <span key={ev.id} className="w-1.5 h-1.5 rounded-full" style={{ background: evColor(ev) }} />)}
                </div>
                {/* เดสก์ท็อป: แถบกิจกรรม */}
                <div className="hidden md:block mt-1 space-y-0.5">
                  {evs.slice(0, 2).map(ev => <EventPill key={ev.id} ev={ev} onClick={() => onEventClick(ev)} />)}
                  {evs.length > 2 && <p className="text-[11px] text-slate-400 font-semibold px-1">+{evs.length - 2} รายการ</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* กิจกรรมของวันที่เลือก */}
      <div>
        <h3 className="text-sm font-bold text-slate-700 mb-2.5 px-1">
          {selD.getDate()} {TH_MONTHS[selD.getMonth()]} {selD.getFullYear() + 543}
          <span className="text-slate-400 font-medium"> · {selEvs.length} กิจกรรม</span>
        </h3>
        {selEvs.length === 0
          ? <p className="text-sm text-slate-400 bg-white rounded-2xl border border-dashed border-slate-200 text-center py-6">ไม่มีกิจกรรมในวันนี้</p>
          : <div className="space-y-2.5">{selEvs.map(ev => <EventCard key={ev.id} ev={ev} today={today} onClick={() => onEventClick(ev)} />)}</div>}
      </div>
    </div>
  );
}

function WeekView({ currentDate, events, today, onEventClick, onDayClick }: {
  currentDate: Date; events: CalEvent[]; today: string;
  onEventClick: (e: CalEvent) => void; onDayClick: (d: string) => void;
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(currentDate), i));
  return (
    <div className="grid grid-cols-1 md:grid-cols-7 gap-2.5">
      {days.map((d, i) => {
        const ds = ymd(d);
        const isT = ds === today;
        const evs = events.filter(e => e.start_date <= ds && e.end_date >= ds);
        return (
          <div key={i} className={`rounded-2xl bg-white p-3 border ${isT ? "border-blue-300 ring-2 ring-blue-100" : "border-slate-200/80"}`}>
            <button onClick={() => onDayClick(ds)} className="flex md:flex-col items-baseline md:items-start gap-2 md:gap-0 mb-2">
              <span className={`text-xs font-bold ${d.getDay() === 0 ? "text-rose-500" : d.getDay() === 6 ? "text-blue-500" : "text-slate-400"}`}>
                <span className="md:hidden">{TH_DAYS_FULL[d.getDay()]}</span>
                <span className="hidden md:inline">{TH_DAYS_SHORT[d.getDay()]}</span>
              </span>
              <span className={`text-xl font-bold ${isT ? "text-blue-600" : "text-slate-800"}`}>{d.getDate()}</span>
            </button>
            <div className="space-y-1 md:min-h-[140px]">
              {evs.length === 0
                ? <p className="text-xs text-slate-300">—</p>
                : evs.map(ev => <EventPill key={ev.id} ev={ev} wrap onClick={() => onEventClick(ev)} />)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DayView({ currentDate, events, today, onEventClick }: {
  currentDate: Date; events: CalEvent[]; today: string; onEventClick: (e: CalEvent) => void;
}) {
  const ds = ymd(currentDate);
  const isToday = ds === today;
  const evs = events
    .filter(e => e.start_date <= ds && e.end_date >= ds)
    .sort((a, b) => (a.start_time ?? "00:00").localeCompare(b.start_time ?? "00:00"));
  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className={`text-center rounded-3xl py-5 border ${isToday ? "bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-600/20" : "bg-white border-slate-200/80"}`}>
        <p className={`text-sm font-medium ${isToday ? "text-blue-100" : "text-slate-400"}`}>{TH_DAYS_FULL[currentDate.getDay()]}</p>
        <p className="text-5xl font-bold leading-tight">{currentDate.getDate()}</p>
        <p className={`text-sm ${isToday ? "text-blue-100" : "text-slate-400"}`}>{TH_MONTHS[currentDate.getMonth()]} {currentDate.getFullYear() + 543}</p>
      </div>
      {evs.length === 0
        ? <EmptyState text="ไม่มีกิจกรรมในวันนี้" />
        : <div className="space-y-2.5">{evs.map(ev => <EventCard key={ev.id} ev={ev} today={today} onClick={() => onEventClick(ev)} />)}</div>}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3 animate-pulse">
      {[0, 1, 2].map(i => (
        <div key={i} className="flex gap-3">
          <div className="w-14 h-20 rounded-2xl bg-slate-200/70" />
          <div className="flex-1 h-20 rounded-2xl bg-slate-200/70" />
        </div>
      ))}
    </div>
  );
}

// ══════════════════════════════════════════════════════
// Main page
// ══════════════════════════════════════════════════════
export default function PublicCalendarPage() {
  const todayDate = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => ymd(todayDate), [todayDate]);

  const [events, setEvents] = useState<CalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<CalView>("agenda");
  const [curDate, setCurDate] = useState(() => new Date());
  const [selected, setSelected] = useState(todayStr);
  const [modalEv, setModalEv] = useState<CalEvent | null>(null);
  const [catFilter, setCatFilter] = useState<Set<string>>(new Set(ALL_CATS));
  const [pendingId, setPendingId] = useState<string | null>(null);

  // รับลิงก์จากการ์ดหน้าแรก: ?date=YYYY-MM-DD&event=<id>
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const date = p.get("date");
    const evId = p.get("event");
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) { setCurDate(toDate(date)); setSelected(date); }
    if (evId) setPendingId(evId);
  }, []);

  useEffect(() => {
    if (!pendingId || loading) return;
    const found = events.find(e => e.id === pendingId);
    if (found) { setModalEv(found); setPendingId(null); }
  }, [pendingId, loading, events]);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    const from = ymd(new Date(curDate.getFullYear(), curDate.getMonth() - 1, 1));
    const to = ymd(new Date(curDate.getFullYear(), curDate.getMonth() + 2, 0));

    const { data } = await (supabase.from("calendar_events") as any)
      .select("id,title,description,schedule,categories,location,start_date,end_date,start_time,end_time,is_all_day,status,is_public,target_roles,color_override,attachment_urls,attachment_mimes")
      .eq("status", "approved")
      .eq("is_public", true)
      .gte("end_date", from)
      .lte("start_date", to)
      .order("start_date", { ascending: true });

    setEvents(((data || []) as CalEvent[]).filter(ev =>
      (ev.target_roles || []).some(r => PUBLIC_AUDIENCES.includes(r))
    ));
    setLoading(false);
  }, [curDate]);

  useEffect(() => { loadEvents(); }, [loadEvents]);

  const filteredEvents = useMemo(() => events.filter(ev => {
    const cats = ev.categories || [];
    return cats.length === 0 || cats.some(c => catFilter.has(c));
  }), [events, catFilter]);

  const allOn = catFilter.size === ALL_CATS.length;
  function toggleCat(k: string) {
    setCatFilter(prev => {
      if (prev.size === ALL_CATS.length) return new Set([k]);
      const s = new Set(prev);
      s.has(k) ? s.delete(k) : s.add(k);
      return s.size === 0 ? new Set(ALL_CATS) : s;
    });
  }

  function navigate(dir: 1 | -1) {
    const d = new Date(curDate);
    if (view === "month" || view === "agenda") { d.setDate(1); d.setMonth(d.getMonth() + dir); }
    else if (view === "week") d.setDate(d.getDate() + dir * 7);
    else d.setDate(d.getDate() + dir);
    setCurDate(d);
  }

  function goDay(ds: string) { setSelected(ds); setCurDate(toDate(ds)); setView("day"); }

  const title = (() => {
    if (view === "month" || view === "agenda") return `${TH_MONTHS[curDate.getMonth()]} ${curDate.getFullYear() + 543}`;
    if (view === "week") {
      const ws = startOfWeek(curDate), we = addDays(ws, 6);
      return `${ws.getDate()} – ${we.getDate()} ${TH_MONTHS_SHORT[we.getMonth()]} ${we.getFullYear() + 543}`;
    }
    return `${curDate.getDate()} ${TH_MONTHS[curDate.getMonth()]} ${curDate.getFullYear() + 543}`;
  })();

  const VIEWS: [CalView, string][] = [["agenda", "รายการ"], ["month", "เดือน"], ["week", "สัปดาห์"], ["day", "วัน"]];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800"
      style={{ fontFamily: "'Noto Sans Thai','Sarabun',system-ui,-apple-system,sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&display=swap');
        .no-scrollbar::-webkit-scrollbar{display:none}.no-scrollbar{scrollbar-width:none}`}</style>

      {/* ── Header ── */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-4 pt-3.5 pb-3 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-600/25 shrink-0">
              <Icon name="calendar" className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold leading-tight">ปฏิทินกิจกรรม</h1>
              <p className="text-xs text-slate-400 font-medium truncate">{SCHOOL_NAME}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1">
              <button onClick={() => navigate(-1)} aria-label="ก่อนหน้า"
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors">
                <Icon name="left" className="w-5 h-5" />
              </button>
              <span className="font-bold text-[15px] min-w-[140px] sm:min-w-[170px] text-center">{title}</span>
              <button onClick={() => navigate(1)} aria-label="ถัดไป"
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors">
                <Icon name="right" className="w-5 h-5" />
              </button>
              <button onClick={() => { setCurDate(new Date()); setSelected(todayStr); }}
                className="ml-1 h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors">
                วันนี้
              </button>
            </div>

            <div className="ml-auto flex p-1 bg-slate-100 rounded-xl">
              {VIEWS.map(([v, l]) => (
                <button key={v} onClick={() => setView(v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${view === v ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>

          {/* หมวดหมู่ — แถวเลื่อนแนวนอน */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-0.5">
            <button onClick={() => setCatFilter(new Set(ALL_CATS))}
              className={`shrink-0 text-xs font-bold px-3 py-1.5 rounded-full border transition-all ${allOn ? "bg-slate-800 text-white border-slate-800" : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50"}`}>
              ทั้งหมด
            </button>
            {ALL_CATS.map(k => {
              const c = CATEGORIES[k];
              const on = !allOn && catFilter.has(k);
              return (
                <button key={k} onClick={() => toggleCat(k)}
                  className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border transition-all"
                  style={on
                    ? { background: c.color + "18", borderColor: c.color, color: c.text }
                    : { background: "#fff", borderColor: "#e2e8f0", color: "#64748b" }}>
                  <span className="w-2 h-2 rounded-full" style={{ background: c.color }} />
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* ── Content ── */}
      <main className="max-w-5xl mx-auto px-4 py-5 sm:py-6">
        {loading ? <Skeleton /> : (
          <>
            {view === "agenda" && <AgendaView year={curDate.getFullYear()} month={curDate.getMonth()} events={filteredEvents} today={todayStr} onEventClick={setModalEv} />}
            {view === "month" && <MonthView year={curDate.getFullYear()} month={curDate.getMonth()} events={filteredEvents} today={todayStr} selected={selected} onSelect={setSelected} onEventClick={setModalEv} />}
            {view === "week" && <WeekView currentDate={curDate} events={filteredEvents} today={todayStr} onEventClick={setModalEv} onDayClick={goDay} />}
            {view === "day" && <DayView currentDate={curDate} events={filteredEvents} today={todayStr} onEventClick={setModalEv} />}
          </>
        )}
      </main>

      {modalEv && <EventModal ev={modalEv} onClose={() => setModalEv(null)} />}
    </div>
  );
}

/**
 * ⚠️ ต้องตั้ง RLS ใน Supabase (ถ้ายังไม่ได้ทำ):
 *
 * create policy "public read approved public events"
 * on calendar_events for select to anon
 * using (status = 'approved' and is_public = true);
 */