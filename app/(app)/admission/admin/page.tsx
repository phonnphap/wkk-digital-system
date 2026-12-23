// 📁 วางที่: app/admission/admin/page.tsx  [ทับของเดิม (หน้าเจ้าหน้าที่ /admission/admin)]
"use client";
export const dynamic = "force-dynamic";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LEVELS, PROGRAMS, LEVEL_PROGRAMS, ZONES, STATUS, RESULT, SUBJECTS, DOCS, docsFor, ctxOf, type Level, type Program } from "@/lib/admission-config";
import { useAddresses } from "@/lib/thai-address";
import { exportAdmissionExcel, type ExportMode } from "@/lib/admission-export";

const sb = createClient();
const box = "bg-white border border-slate-200 rounded-2xl";
const sel = "bg-white border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-bold focus:outline-none";
const docLabel = (k: string) => DOCS.find((d) => d.key === k)?.label ?? k;
const toLocalInput = (iso?: string | null) => iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";

const Badge = ({ cfg }: { cfg: { label: string; cls: string } }) =>
  <span className={`inline-block px-2 py-0.5 rounded-lg text-[11px] font-black border ${cfg.cls}`}>{cfg.label}</span>;

export default function AdmissionAdmin() {
  const [year, setYear] = useState(new Date().getFullYear() + 544); // ปีการศึกษาถัดไป (พ.ศ.)
  const [level, setLevel] = useState<Level>("m1");
  const [tab, setTab] = useState<"apps" | "scores" | "exam" | "round" | "zone">("apps");
  const [apps, setApps] = useState<any[]>([]);
  const [rounds, setRounds] = useState<any[]>([]);
  const [prog, setProg] = useState<Program>("regular");
  const [draft, setDraft] = useState<any>({});
  useEffect(() => { if (!LEVEL_PROGRAMS[level].includes(prog)) setProg(LEVEL_PROGRAMS[level][0]); }, [level]); // eslint-disable-line
  const [q, setQ] = useState("");
  const [st, setSt] = useState("all");
  const [sel_, setSel] = useState<any>(null);
  const [note, setNote] = useState("");
  const [csv, setCsv] = useState("");
  const [reserve, setReserve] = useState("10");
  const [seatsPerRoom, setSeatsPerRoom] = useState("30");
  const [sepProg, setSepProg] = useState(true);
  const [busyX, setBusyX] = useState(false);

  const load = useCallback(async () => {
    const [a, r] = await Promise.all([
      sb.from("admission_applications").select("*,admission_documents(*)").eq("academic_year", year).eq("level", level).order("application_no"),
      sb.from("admission_rounds").select("*").eq("academic_year", year).eq("level", level),
    ]);
    const rows = a.data ?? [];
    setApps(rows); setRounds(r.data ?? []);
    setSel((s: any) => (s ? rows.find((x: any) => x.id === s.id) ?? null : null));
  }, [year, level]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setNote(sel_?.fix_note ?? ""); }, [sel_?.id]); // eslint-disable-line

  const round = rounds.find((r) => r.program === prog);
  useEffect(() => { setDraft(round ? { ...round } : {}); }, [rounds, prog]); // eslint-disable-line

  // ── เขตพื้นที่บริการ ──
  const addrRows = useAddresses();
  const [areas, setAreas] = useState<any[]>([]);
  const [zp, setZp] = useState(""); const [za, setZa] = useState(""); const [zd, setZd] = useState(""); const [zv, setZv] = useState("");
  const provinces = useMemo(() => Array.from(new Set(addrRows.map((r) => r[2]))), [addrRows]);
  const amphoes = useMemo(() => Array.from(new Set(addrRows.filter((r) => r[2] === zp).map((r) => r[1]))), [addrRows, zp]);
  const districts = useMemo(() => Array.from(new Set(addrRows.filter((r) => r[2] === zp && r[1] === za).map((r) => r[0]))), [addrRows, zp, za]);
  const loadAreas = useCallback(async () => {
    const { data } = await sb.from("admission_zone_areas").select("*").order("province").order("amphoe").order("district");
    setAreas(data ?? []);
  }, []);
  useEffect(() => { loadAreas(); }, [loadAreas]);
  async function addArea() {
    const ds = zd === "*" ? districts : zd ? [zd] : [];
    if (!zp || !za || !ds.length) return alert("เลือกจังหวัด อำเภอ และตำบลให้ครบ");
    const { error } = await sb.from("admission_zone_areas").upsert(ds.map((d) => ({ province: zp, amphoe: za, district: d, village_nos: zv.trim() || null })), { onConflict: "province,amphoe,district" });
    if (error) alert(error.message); else { setZd(""); loadAreas(); }
  }
  async function delArea(id: string) { await sb.from("admission_zone_areas").delete().eq("id", id); loadAreas(); }
  async function setVillages(id: string, v: string) { await sb.from("admission_zone_areas").update({ village_nos: v.trim() || null }).eq("id", id); loadAreas(); }

  const missing = (a: any) => docsFor(ctxOf(a)).filter((d) => d.required && !a.admission_documents.some((x: any) => x.doc_type === d.key));
  const list = useMemo(() => apps.filter((a) =>
    (st === "all" || a.status === st) &&
    (!q || `${a.application_no} ${a.first_name} ${a.last_name} ${a.idcard} ${a.exam_no ?? ""}`.includes(q.trim()))), [apps, q, st]);
  const count = (s: string) => apps.filter((a) => a.status === s).length;

  // ── ตรวจเอกสาร ──
  async function openFile(path: string) {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch("/api/admission/file", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify({ path }) }).then((x) => x.json());
    if (r.ok) window.open(r.url, "_blank"); else alert(r.error);
  }
  async function markDoc(d: any, status: "ok" | "bad") {
    let n: string | null = null;
    if (status === "bad") { n = prompt("ระบุสิ่งที่ต้องแก้ไข เช่น รูปไม่ชัด / ไม่ใช่ฉบับที่ถูกต้อง"); if (!n) return; }
    await sb.from("admission_documents").update({ status, note: n }).eq("id", d.id);
    load();
  }
  async function setStatus(status: string) {
    const a = sel_;
    const bad = a.admission_documents.filter((d: any) => d.status === "bad");
    let fix: string | null = null;
    if (status === "need_fix") {
      fix = note.trim() || [...missing(a).map((m) => `ขาด: ${m.label}`), ...bad.map((d: any) => `${docLabel(d.doc_type)} — ${d.note}`)].join("\n");
      if (!fix) return alert("ระบุสิ่งที่ต้องแก้ไข หรือกด “ต้องแก้ไข” ที่เอกสารรายตัว");
    }
    if (status === "rejected") { fix = note.trim() || prompt("ระบุเหตุผลที่ไม่ผ่าน"); if (!fix) return; }
    if (status === "approved" && (missing(a).length || bad.length) && !confirm("ยังมีเอกสารบังคับขาด/ต้องแก้ไข ยืนยันให้ผ่านหรือไม่?")) return;
    await sb.from("admission_applications").update({ status, fix_note: fix }).eq("id", a.id);
    if (["need_fix", "approved", "rejected"].includes(status)) await notify(a, status);
    load();
  }

  /** ส่งอีเมลแจ้งผู้ปกครอง (ผ่าน /api/admission/notify — เฉพาะเจ้าหน้าที่) */
  async function notify(a: any, event: string) {
    if (!a.contact_email) {
      return alert(`บันทึกสถานะแล้ว — ผู้สมัครไม่ได้ระบุอีเมล${a.line_id ? `\nติดต่อทาง LINE ID: ${a.line_id}` : ""}\nโทรผู้ปกครอง: ${a.guardian?.phone ?? "-"}`);
    }
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch("/api/admission/notify", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify({ applicationId: a.id, event }) }).then((x) => x.json()).catch(() => ({ ok: false, error: "เชื่อมต่อไม่ได้" }));
    alert(r.ok ? `ส่งอีเมลแจ้งผู้ปกครองแล้ว (${a.contact_email})` : `บันทึกสถานะแล้ว แต่ส่งอีเมลไม่สำเร็จ: ${r.error}${a.line_id ? `\nติดต่อทาง LINE ID: ${a.line_id}` : ""}`);
  }

  // ── เลขที่นั่งสอบ / คะแนน / ผล ──
  async function assignExamNo() {
    let i = apps.filter((a) => a.exam_no).length;
    const order = (p: string) => LEVEL_PROGRAMS[level].indexOf(p as Program);
    for (const a of apps.filter((x) => x.status === "approved" && !x.exam_no).sort((x, y) => order(x.program) - order(y.program) || x.application_no.localeCompare(y.application_no))) {
      i++; await sb.from("admission_applications").update({ exam_no: `${LEVELS[level].code}-${String(i).padStart(3, "0")}` }).eq("id", a.id);
    }
    load();
  }
  async function assignRooms() {
    const cap = Math.max(1, Number(seatsPerRoom) || 30);
    const num = (a: any) => Number(String(a.exam_no).split("-")[1]) || 0;
    const list = apps.filter((a) => a.exam_no).sort((a, b) => num(a) - num(b));
    if (!list.length) return alert("ยังไม่มีเลขที่นั่งสอบ — ไปแท็บ “คะแนนสอบ/ผล” กด “ออกเลขที่นั่งสอบ” ก่อน");
    if (apps.some((a) => a.exam_room) && !confirm("มีการจัดห้องสอบไว้แล้ว ต้องการจัดใหม่ทั้งหมดหรือไม่?")) return;
    const groups: any[][] = sepProg ? LEVEL_PROGRAMS[level].map((p) => list.filter((a) => a.program === p)).filter((g) => g.length) : [list];
    let room = 0; const jobs: any[] = [];
    for (const g of groups) for (let i = 0; i < g.length; i += cap) {
      room++;
      g.slice(i, i + cap).forEach((a, k) => jobs.push(sb.from("admission_applications").update({ exam_room: room, exam_seat: k + 1 }).eq("id", a.id)));
    }
    await Promise.all(jobs); load();
    alert(`จัดห้องสอบแล้ว ${room} ห้อง (ห้องละไม่เกิน ${cap} คน${sepProg ? " · แยกตามห้อง/แผนที่สมัคร" : ""})`);
  }
  async function doExport(mode: ExportMode) {
    setBusyX(true);
    try {
      const n = await exportAdmissionExcel(apps, level, year, mode);
      if (!n) alert(mode === "rooms" ? "ยังไม่ได้จัดห้องสอบ" : "ไม่มีข้อมูลให้ส่งออก");
    } catch (e: any) { alert("ส่งออกไม่สำเร็จ: " + e.message); }
    setBusyX(false);
  }
  async function importScores() {
    const subj = SUBJECTS[level]; let n = 0;
    for (const line of csv.split("\n")) {
      const [key, ...v] = line.split(/[,\t]/).map((s) => s.trim());
      if (!key) continue;
      const a = apps.find((x) => x.exam_no === key || x.application_no === key);
      const nums = v.map(Number);
      if (!a || !nums.length || nums.some(isNaN)) continue;
      await sb.from("admission_applications").update({ scores: Object.fromEntries(subj.map((s, i) => [s, nums[i] ?? 0])), exam_total: nums.reduce((p, c) => p + c, 0) }).eq("id", a.id);
      n++;
    }
    alert(`นำเข้าคะแนน ${n} รายการ`); setCsv(""); load();
  }
  async function computeResults() {
    const groups: Record<string, any[]> = {};
    apps.filter((a) => a.exam_total != null && a.status === "approved").forEach((a) => (groups[`${a.program}|${a.zone}`] ??= []).push(a));
    const jobs: any[] = [];
    for (const [g, rows] of Object.entries(groups)) {
      rows.sort((a, b) => b.exam_total - a.exam_total);
      const rr = rounds.find((x) => x.program === g.split("|")[0]);
      const quota = Number((g.endsWith("|in") ? rr?.quota_in : rr?.quota_out) ?? 0), rsv = Number(reserve);
      rows.forEach((a) => {
        const rank = rows.findIndex((x) => x.exam_total === a.exam_total) + 1; // คะแนนเท่ากัน = อันดับเท่ากัน
        jobs.push(sb.from("admission_applications").update({ exam_rank: rank, result: rank <= quota ? "pass" : rank <= quota + rsv ? "reserve" : "fail" }).eq("id", a.id));
      });
    }
    await Promise.all(jobs); load();
  }

  // ── ตั้งค่ารอบ (แยกตาม ระดับ x ห้อง) ──
  const D = (k: string, label: string, type = "text", span = "") => (
    <label className={`text-sm font-bold text-slate-600 ${span}`}>{label}
      <input type={type} step={type === "number" ? "any" : undefined}
        value={type === "datetime-local" ? toLocalInput(draft[k]) : draft[k] ?? ""}
        onChange={(e) => { const v = e.target.value; setDraft((d: any) => ({ ...d, [k]: v === "" ? null : type === "number" ? Number(v) : type === "datetime-local" ? new Date(v).toISOString() : v })); }}
        className="w-full mt-1 border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-medium" /></label>
  );
  async function saveDraft() {
    const clean: any = { is_open: false, scores_published: false, results_published: false, enforce_rules: true, ...draft, academic_year: year, level, program: prog };
    delete clean.id;
    const { error } = await sb.from("admission_rounds").upsert(clean, { onConflict: "academic_year,level,program" });
    if (error) alert(error.message); else { alert("บันทึกแล้ว"); load(); }
  }
  async function copyToOthers() {
    if (!confirm(`คัดลอกเกณฑ์/วันที่/กำหนดการ/ข้อความ ของ ${PROGRAMS[prog]} ไปยังห้องอื่นของ ${LEVELS[level].label} ทั้งหมด?\n(ไม่แตะสวิตช์เปิดรับ/ประกาศ และจำนวนรับ)`)) return;
    const keys = ["open_at", "close_at", "min_age", "max_age", "age_ref_date", "min_gpa", "enforce_rules", "exam_date", "scores_announce_at", "results_announce_at", "report_start", "report_end", "note"];
    const base = Object.fromEntries(keys.map((k) => [k, draft[k] ?? null]));
    const rows = LEVEL_PROGRAMS[level].filter((p) => p !== prog).map((p) => ({ ...base, academic_year: year, level, program: p }));
    const { error } = await sb.from("admission_rounds").upsert(rows, { onConflict: "academic_year,level,program" });
    if (error) alert(error.message); else { alert("คัดลอกแล้ว"); load(); }
  }

  return (
    <div className="min-h-screen bg-slate-50" style={{ fontFamily: "'Sarabun','IBM Plex Sans Thai',sans-serif" }}>
      <div className="bg-gradient-to-br from-indigo-500 to-purple-600 text-white px-5 py-6 flex items-center justify-between gap-3 flex-wrap">
        <div><p className="text-indigo-200 text-sm font-bold">งานรับนักเรียน</p><h1 className="text-2xl font-black">จัดการการรับสมัคร ปีการศึกษา {year}</h1></div>
        <div className="flex gap-2 items-center">
          <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-24 rounded-xl px-3 py-2 text-slate-800 font-bold text-sm" />
          {(Object.keys(LEVELS) as Level[]).map((l) => (
            <button key={l} onClick={() => setLevel(l)} className={`px-4 py-2 rounded-xl text-sm font-black border-2 ${level === l ? "bg-white text-indigo-700 border-white" : "border-white/40 text-white"}`}>{LEVELS[l].label}</button>
          ))}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[["ทั้งหมด", apps.length, "text-slate-800"], ["รอตรวจ", count("submitted"), "text-amber-600"], ["ต้องแก้ไข", count("need_fix"), "text-orange-600"], ["เอกสารผ่าน", count("approved"), "text-green-600"], ["ไม่ผ่าน", count("rejected"), "text-red-600"]].map(([l, n, c]) => (
            <div key={l as string} className={`${box} p-3 text-center`}><div className={`text-2xl font-black ${c}`}>{n as number}</div><div className="text-xs font-bold text-slate-500">{l}</div></div>
          ))}
        </div>

        <div className="flex gap-1 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
          {([["apps", "📋 ใบสมัคร/ตรวจเอกสาร"], ["scores", "📊 คะแนนสอบ/ผล"], ["exam", "🖨️ ห้องสอบ/ส่งออก/ป้าย"], ["round", "⚙️ ตั้งค่ารอบ/เกณฑ์/กำหนดการ"], ["zone", "🗺️ เขตพื้นที่บริการ"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`flex-1 py-2.5 rounded-xl text-sm font-black ${tab === k ? "bg-white shadow border border-slate-200 text-slate-800" : "text-slate-500"}`}>{l}</button>
          ))}
        </div>

        {tab === "apps" && (
          <>
            <div className="flex gap-2 flex-wrap">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 ค้นหาชื่อ / เลขใบสมัคร / เลขบัตร" className="flex-1 min-w-[220px] bg-white border-2 border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:border-indigo-400 focus:outline-none" />
              <select value={st} onChange={(e) => setSt(e.target.value)} className={sel}><option value="all">ทุกสถานะ</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
            </div>
            <div className={`${box} overflow-x-auto`}>
              <table className="w-full text-sm">
                <thead><tr className="bg-slate-50 border-b text-slate-600 text-left"><th className="px-4 py-3">เลขที่</th><th className="px-3 py-3">ชื่อ-สกุล</th><th className="px-3 py-3">ห้อง / เขต</th><th className="px-3 py-3">เอกสาร</th><th className="px-3 py-3">สถานะ</th><th className="px-3 py-3" /></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((a) => {
                    const m = missing(a).length;
                    return (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-black">{a.application_no}</td>
                        <td className="px-3 py-2.5 font-bold text-slate-800">{a.prefix}{a.first_name} {a.last_name}</td>
                        <td className="px-3 py-2.5 text-slate-500">{PROGRAMS[a.program as keyof typeof PROGRAMS]} · {ZONES[a.zone as keyof typeof ZONES]}</td>
                        <td className="px-3 py-2.5">{m ? <span className="text-xs font-black text-amber-600">ขาด {m}</span> : <span className="text-xs font-black text-green-600">ครบ</span>}</td>
                        <td className="px-3 py-2.5"><Badge cfg={STATUS[a.status]} /></td>
                        <td className="px-3 py-2.5 text-right"><button onClick={() => setSel(a)} className="text-xs font-black text-blue-600 border border-blue-200 rounded-lg px-2.5 py-1 hover:bg-blue-50">ตรวจ</button></td>
                      </tr>
                    );
                  })}
                  {list.length === 0 && <tr><td colSpan={6} className="text-center py-10 text-slate-400">ไม่พบใบสมัคร</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === "scores" && (
          <div className="space-y-4">
            <div className={`${box} p-5 space-y-3`}>
              <p className="font-black text-slate-700">1) ออกเลขที่นั่งสอบ (เฉพาะผู้ที่เอกสารผ่าน)</p>
              <button onClick={assignExamNo} className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-black">ออกเลขที่นั่งสอบให้ผู้ที่ยังไม่มี ({apps.filter((a) => a.status === "approved" && !a.exam_no).length} คน)</button>
            </div>
            <div className={`${box} p-5 space-y-3`}>
              <p className="font-black text-slate-700">2) นำเข้าคะแนน — วางจาก Excel</p>
              <p className="text-xs text-slate-400">แต่ละบรรทัด: เลขที่นั่งสอบ (หรือเลขใบสมัคร) แล้วตามด้วยคะแนนตามลำดับ <b>{SUBJECTS[level].join(" · ")}</b> คั่นด้วย comma หรือแท็บ</p>
              <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} placeholder={`${LEVELS[level].code}-001\t38\t25\t40\t35`} className="w-full border-2 border-slate-200 rounded-xl px-3 py-2 text-sm font-mono" />
              <button onClick={importScores} disabled={!csv.trim()} className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-black disabled:opacity-50">นำเข้าคะแนน</button>
            </div>
            <div className={`${box} p-5 space-y-3`}>
              <p className="font-black text-slate-700">3) กำหนดจำนวนรับ แล้วคำนวณอันดับ/ผล</p>
              <div className="grid sm:grid-cols-3 gap-2">
                {LEVEL_PROGRAMS[level].flatMap((p) => Object.entries(ZONES).map(([z, zl]) => { const pl = PROGRAMS[p];
                  const r = rounds.find((x) => x.program === p); const q = z === "in" ? r?.quota_in : r?.quota_out;
                  return <div key={`${p}|${z}`} className="text-xs font-bold text-slate-500 bg-slate-50 rounded-lg p-2">{pl} · {zl} รับ <b className="text-slate-800 text-sm">{q ?? "—"}</b> คน</div>;
                }))}
              </div>
              <p className="text-xs text-slate-400">จำนวนรับตั้งที่แท็บ “ตั้งค่ารอบ/เกณฑ์/กำหนดการ” (แยกตามห้อง)</p>
              <label className="text-xs font-bold text-slate-500 block">จำนวนตัวสำรองต่อกลุ่ม <input type="number" min={0} value={reserve} onChange={(e) => setReserve(e.target.value)} className="w-20 ml-2 border-2 border-slate-200 rounded-lg px-2 py-1 text-sm" /></label>
              <button onClick={computeResults} className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-black">คำนวณอันดับและผล</button>
              <p className="text-xs text-slate-400">คะแนนเท่ากันจะได้อันดับเดียวกัน · ผลจะยังไม่แสดงต่อผู้สมัครจนกว่าจะกดประกาศที่แท็บ “ตั้งค่ารอบ/เกณฑ์/กำหนดการ” (หรือรอตามเวลาประกาศที่ตั้งไว้)</p>
            </div>
            <div className={`${box} overflow-x-auto`}>
              <table className="w-full text-sm">
                <thead><tr className="bg-slate-50 border-b text-slate-600 text-left"><th className="px-4 py-3">นั่งสอบ</th><th className="px-3 py-3">ชื่อ</th><th className="px-3 py-3">ห้อง/เขต</th><th className="px-3 py-3 text-right">คะแนน</th><th className="px-3 py-3 text-right">อันดับ</th><th className="px-3 py-3">ผล</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {apps.filter((a) => a.exam_no).sort((a, b) => (b.exam_total ?? -1) - (a.exam_total ?? -1)).map((a) => (
                    <tr key={a.id}><td className="px-4 py-2 font-black">{a.exam_no}</td><td className="px-3 py-2">{a.first_name} {a.last_name}</td>
                      <td className="px-3 py-2 text-slate-500">{PROGRAMS[a.program as keyof typeof PROGRAMS]} · {ZONES[a.zone as keyof typeof ZONES]}</td>
                      <td className="px-3 py-2 text-right font-black">{a.exam_total ?? "-"}</td><td className="px-3 py-2 text-right">{a.exam_rank ?? "-"}</td><td className="px-3 py-2"><Badge cfg={RESULT[a.result]} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "exam" && (
          <div className="space-y-4">
            <div className={`${box} p-5 space-y-3`}>
              <p className="font-black text-slate-700">1) จัดห้องสอบ {LEVELS[level].label} <span className="text-xs font-bold text-slate-400">(ผู้มีเลขที่นั่งสอบ {apps.filter((a) => a.exam_no).length} คน · จัดห้องแล้ว {apps.filter((a) => a.exam_room).length} คน)</span></p>
              <div className="flex gap-3 flex-wrap items-end">
                <label className="text-xs font-bold text-slate-500">จำนวนที่นั่งต่อห้องสอบ<input type="number" min={1} value={seatsPerRoom} onChange={(e) => setSeatsPerRoom(e.target.value)} className="block w-28 mt-1 border-2 border-slate-200 rounded-xl px-3 py-2 text-sm" /></label>
                <label className="text-sm font-bold text-slate-600 flex items-center gap-1.5 pb-2"><input type="checkbox" checked={sepProg} onChange={(e) => setSepProg(e.target.checked)} /> แยกห้องสอบตามห้อง/แผนที่สมัคร (ไม่ปนกัน)</label>
                <button onClick={assignRooms} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-black">จัดห้องสอบ</button>
              </div>
            </div>
            <div className={`${box} p-5 space-y-3`}>
              <p className="font-black text-slate-700">2) ส่งออก Excel — {LEVELS[level].label} ปีการศึกษา {year} ({apps.length} คน)</p>
              <div className="grid sm:grid-cols-3 gap-3">
                <button disabled={busyX} onClick={() => doExport("rooms")} className="p-4 rounded-xl border-2 border-indigo-200 bg-indigo-50 text-left disabled:opacity-50"><b className="text-indigo-700 text-sm">📋 รายชื่อห้องสอบ</b><span className="block text-xs text-slate-500 mt-1">ชีตละห้องสอบ มีที่นั่ง เลขที่นั่งสอบ ชื่อ ช่องลงลายมือชื่อ — ติดหน้าห้องสอบ (ไม่มีเลขบัตร)</span></button>
                <button disabled={busyX} onClick={() => doExport("programs")} className="p-4 rounded-xl border-2 border-emerald-200 bg-emerald-50 text-left disabled:opacity-50"><b className="text-emerald-700 text-sm">🏫 แยกตามห้อง/แผนที่สมัคร</b><span className="block text-xs text-slate-500 mt-1">ชีตละห้อง/แผน เรียงในเขตก่อนนอกเขต พร้อมเบอร์โทรและสถานะเอกสาร</span></button>
                <button disabled={busyX} onClick={() => doExport("all")} className="p-4 rounded-xl border-2 border-slate-200 bg-slate-50 text-left disabled:opacity-50"><b className="text-slate-700 text-sm">🗂️ ข้อมูลทั้งหมด (เจ้าหน้าที่)</b><span className="block text-xs text-slate-500 mt-1">ทุกคอลัมน์ รวมเลขบัตร อีเมล LINE ID คะแนน ผล — ห้ามเผยแพร่</span></button>
              </div>
            </div>
            <div className={`${box} p-5 space-y-3`}>
              <p className="font-black text-slate-700">3) ป้ายติดโต๊ะ / ป้ายประชาสัมพันธ์</p>
              <div className="flex gap-2 flex-wrap">
                <a href={`/admission/admin/labels?year=${year}&level=${level}`} target="_blank" className="px-4 py-2.5 rounded-xl border-2 border-indigo-200 bg-white text-indigo-700 text-sm font-black">🏷️ พิมพ์ป้ายเลขที่นั่งสอบ</a>
                <a href="/admission/admin/qr" target="_blank" className="px-4 py-2.5 rounded-xl border-2 border-blue-200 bg-white text-blue-700 text-sm font-black">🔲 ป้าย QR สมัครเรียน (ติดหน้าโรงเรียน)</a>
              </div>
            </div>
          </div>
        )}

        {tab === "round" && (
          <div className="space-y-4">
            <div className="flex gap-2 flex-wrap items-center">
              {LEVEL_PROGRAMS[level].map((p) => {
                const r = rounds.find((x) => x.program === p);
                return <button key={p} onClick={() => setProg(p)} className={`px-4 py-2.5 rounded-xl border-2 text-sm font-black ${prog === p ? "bg-indigo-600 border-indigo-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>{PROGRAMS[p]} {r ? (r.is_open ? "🟢" : "⚪") : "➕"}</button>;
              })}
              <span className="text-xs text-slate-400">แต่ละห้องตั้งวันรับสมัคร เกณฑ์ และวันประกาศไม่เหมือนกันได้</span>
            </div>
            <div className={`${box} p-5 space-y-5`}>
              <p className="font-black text-slate-700">{LEVELS[level].label} · {PROGRAMS[prog]} · ปีการศึกษา {year} {!round && <span className="text-xs text-amber-600">(ยังไม่ได้สร้าง — กดบันทึกเพื่อสร้าง)</span>}</p>

              <div><p className="text-xs font-black text-slate-500 mb-2">📅 ช่วงรับสมัคร</p>
                <div className="grid sm:grid-cols-2 gap-3">{D("open_at", "เปิดรับสมัครตั้งแต่", "datetime-local")}{D("close_at", "ปิดรับสมัคร", "datetime-local")}</div></div>

              <div><p className="text-xs font-black text-slate-500 mb-2">✅ เกณฑ์ผู้สมัคร (เว้นว่าง = ไม่จำกัด)</p>
                <div className="grid sm:grid-cols-4 gap-3">
                  {D("min_age", "อายุขั้นต่ำ (ปีบริบูรณ์) เช่น 6", "number")}{D("max_age", "อายุสูงสุด (ปี)", "number")}
                  {D("age_ref_date", "นับอายุ ณ วันที่", "date")}{D("min_gpa", "เกรดเฉลี่ยขั้นต่ำ เช่น 2.50", "number")}
                </div>
                <p className="text-xs text-slate-400 mt-1">ถ้าไม่ระบุ “นับอายุ ณ วันที่” ระบบใช้ 16 พ.ค. ของปีที่เปิดภาคเรียน</p>
                <button onClick={() => setDraft((d: any) => ({ ...d, enforce_rules: d.enforce_rules === false }))} className={`mt-2 px-4 py-2 rounded-xl border-2 text-xs font-black ${draft.enforce_rules === false ? "bg-white border-slate-200 text-slate-600" : "bg-red-50 border-red-300 text-red-700"}`}>
                  {draft.enforce_rules === false ? "⬜ ไม่ผ่านเกณฑ์: เตือนเฉยๆ แต่ยังสมัครได้" : "🚫 ไม่ผ่านเกณฑ์: ห้ามสมัคร (ระบบเตือนและบล็อกการส่ง)"}</button></div>

              <div><p className="text-xs font-black text-slate-500 mb-2">👥 จำนวนรับ</p>
                <div className="grid sm:grid-cols-4 gap-3">{D("quota_in", "ในเขต (คน)", "number")}{D("quota_out", "นอกเขต (คน)", "number")}{D("house_since_before", "ทะเบียนบ้านต้องมีชื่อก่อนวันที่ (นับ “ในเขต”)", "date", "sm:col-span-2")}</div>
                <p className="text-xs text-slate-400 mt-1">เว้นว่าง = 17 พ.ค. ย้อนหลัง 2 ปีจากปีที่เปิดเรียน (ปี 2570 → 17 พ.ค. 2568) · หมู่/ตำบลที่ถือว่าในเขต ตั้งที่แท็บ “เขตพื้นที่บริการ”</p></div>

              <div><p className="text-xs font-black text-slate-500 mb-2">🗓️ กำหนดการ (แสดงให้ผู้สมัครเห็น)</p>
                <div className="grid sm:grid-cols-3 gap-3">
                  {D("exam_date", "วันสอบ", "date")}{D("scores_announce_at", "ประกาศคะแนน (ถึงเวลานี้ระบบเปิดดูอัตโนมัติ)", "datetime-local")}{D("results_announce_at", "ประกาศผล (ถึงเวลานี้ระบบเปิดดูอัตโนมัติ)", "datetime-local")}
                  {D("report_start", "รายงานตัว เริ่ม", "date")}{D("report_end", "รายงานตัว สิ้นสุด", "date")}
                </div></div>

              <label className="text-sm font-bold text-slate-600 block">ข้อความประกาศถึงผู้สมัคร
                <textarea value={draft.note ?? ""} onChange={(e) => setDraft((d: any) => ({ ...d, note: e.target.value || null }))} rows={2} className="w-full mt-1 border-2 border-slate-200 rounded-xl px-3 py-2 text-sm" /></label>

              <div className="flex gap-2 flex-wrap">
                {([["is_open", "เปิดรับสมัคร"], ["scores_published", "ประกาศคะแนนทันที"], ["results_published", "ประกาศผลทันที"]] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setDraft((d: any) => ({ ...d, [k]: !d[k] }))} className={`px-4 py-2.5 rounded-xl border-2 text-sm font-black ${draft[k] ? "bg-green-500 border-green-500 text-white" : "bg-white border-slate-200 text-slate-600"}`}>{draft[k] ? "✅ " : "⬜ "}{l}</button>
                ))}
              </div>
              <div className="flex gap-2 flex-wrap pt-1 border-t border-slate-100">
                <button onClick={saveDraft} className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm">💾 บันทึกการตั้งค่า {PROGRAMS[prog]}</button>
                <button onClick={copyToOthers} className="px-4 py-3 rounded-xl border-2 border-indigo-200 text-indigo-700 font-black text-sm">คัดลอกเกณฑ์/กำหนดการไปห้องอื่นของ {LEVELS[level].label}</button>
              </div>
              <p className="text-xs text-slate-400">การประกาศ: ผู้สมัครเห็นคะแนน/ผลเมื่อ “กดประกาศทันที” หรือ “ถึงเวลาที่ตั้งไว้” อย่างใดอย่างหนึ่ง</p>
            </div>
          </div>
        )}

        {tab === "zone" && (
          <div className="space-y-4">
            <div className={`${box} p-5 space-y-3`}>
              <p className="font-black text-slate-700">เพิ่มพื้นที่ที่ถือว่า “ในเขตบริการ”</p>
              <p className="text-xs text-slate-400">ใช้กับทุกระดับชั้น · ถ้ายังไม่เพิ่มพื้นที่ใดเลย ระบบจะไม่ตรวจเขต (ใครเลือกในเขตก็ได้) · ผู้สมัครที่ที่อยู่ไม่อยู่ในรายการนี้ จะถูกแจ้งให้สมัครแบบนอกเขต</p>
              <div className="grid sm:grid-cols-4 gap-2">
                <select value={zp} onChange={(e) => { setZp(e.target.value); setZa(""); setZd(""); }} className={sel}><option value="">จังหวัด...</option>{provinces.map((p) => <option key={p}>{p}</option>)}</select>
                <select value={za} onChange={(e) => { setZa(e.target.value); setZd(""); }} className={sel} disabled={!zp}><option value="">อำเภอ...</option>{amphoes.map((p) => <option key={p}>{p}</option>)}</select>
                <select value={zd} onChange={(e) => setZd(e.target.value)} className={sel} disabled={!za}><option value="">ตำบล...</option>{districts.length > 1 && <option value="*">★ ทุกตำบลในอำเภอนี้</option>}{districts.map((p) => <option key={p}>{p}</option>)}</select>
                <input value={zv} onChange={(e) => setZv(e.target.value)} placeholder="เฉพาะหมู่ที่ เช่น 1,2,5 (ว่าง=ทุกหมู่)" className="border-2 border-slate-200 rounded-xl px-3 py-2 text-sm" />
              </div>
              <button onClick={addArea} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-black">+ เพิ่มพื้นที่</button>
            </div>
            <div className={`${box} overflow-x-auto`}>
              <table className="w-full text-sm">
                <thead><tr className="bg-slate-50 border-b text-slate-600 text-left"><th className="px-4 py-3">ตำบล</th><th className="px-3 py-3">อำเภอ</th><th className="px-3 py-3">จังหวัด</th><th className="px-3 py-3">เฉพาะหมู่ที่</th><th className="px-3 py-3" /></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {areas.map((a) => (
                    <tr key={a.id}><td className="px-4 py-2 font-bold">{a.district}</td><td className="px-3 py-2">{a.amphoe}</td><td className="px-3 py-2">{a.province}</td>
                      <td className="px-3 py-2"><input defaultValue={a.village_nos ?? ""} key={a.id + a.village_nos} placeholder="ทุกหมู่" onBlur={(e) => e.target.value.trim() !== (a.village_nos ?? "") && setVillages(a.id, e.target.value)} className="w-32 border-2 border-slate-200 rounded-lg px-2 py-1 text-xs" /></td>
                      <td className="px-3 py-2 text-right"><button onClick={() => delArea(a.id)} className="text-xs font-black text-red-600 border border-red-200 rounded-lg px-2 py-1">ลบ</button></td></tr>
                  ))}
                  {areas.length === 0 && <tr><td colSpan={5} className="text-center py-8 text-slate-400">ยังไม่ได้ตั้งค่าเขตพื้นที่บริการ</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {sel_ && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b bg-slate-50 flex items-center justify-between">
              <div><p className="font-black text-slate-800">{sel_.prefix}{sel_.first_name} {sel_.last_name}</p><p className="text-xs text-slate-500">{sel_.application_no} · {PROGRAMS[sel_.program as keyof typeof PROGRAMS]} · {ZONES[sel_.zone as keyof typeof ZONES]}</p></div>
              <button onClick={() => setSel(null)} className="w-8 h-8 rounded-xl bg-slate-200 font-bold">✕</button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto text-sm">
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[["เลขบัตร", sel_.idcard], ["วันเกิด", sel_.birthdate], ["โทรนักเรียน", sel_.student_phone], ["GPA", sel_.gpa], ["โรงเรียนเดิม", sel_.prev_school || "-"],
                  ["ผู้ปกครอง", `${sel_.guardian?.name ?? "-"} (${sel_.guardian?.relationship ?? "-"}) ${sel_.guardian?.phone ?? ""}`],
                  ["ที่อยู่", `${sel_.address?.house_no ?? ""} ม.${sel_.address?.village_no ?? "-"} ต.${sel_.address?.district ?? ""} อ.${sel_.address?.amphoe ?? ""} จ.${sel_.address?.province ?? ""} ${sel_.address?.zipcode ?? ""}`],
                  ["โรคประจำตัว/แพ้อาหาร", `${sel_.congenital_disease || "-"} / ${sel_.food_allergy || "-"}`],
                  ["อีเมลผู้ปกครอง", sel_.contact_email || "-"],
                  ["LINE ID ผู้ปกครอง", sel_.line_id || "-"],
                  ["ยอมรับ PDPA", sel_.pdpa_accepted_at ? `${new Date(sel_.pdpa_accepted_at).toLocaleString("th-TH")} (v${sel_.pdpa_version ?? "-"})` : "ไม่มีบันทึก"],
                  ["แจ้งเตือนอีเมลล่าสุด", sel_.last_notified_at ? `${sel_.last_notified_status} · ${new Date(sel_.last_notified_at).toLocaleString("th-TH")}` : "-"],
                  ["สิทธิ์ที่ระบบตัดสิน", `${sel_.zone === "in" ? "ในเขต" : "นอกเขต"}${sel_.from_our_school ? " (กำลังเรียน/จบชั้นก่อนหน้าที่ รร.นี้)" : ""}`],
                  ["ย้ายเข้าทะเบียนบ้านเมื่อ", sel_.house_since ? `${sel_.house_since}${sel_.extra?.house_since_birth === "1" ? " (อยู่ตั้งแต่เกิด)" : ""}` : "-"],
                  ["รร.เดิม ตำบล/อำเภอ/จังหวัด", [sel_.extra?.prev_school_district, sel_.extra?.prev_school_amphoe, sel_.extra?.prev_school_province].filter(Boolean).join(" / ") || "-"],
                  ["เคยเรียน รร.นี้", sel_.extra?.ours_level || sel_.extra?.ours_year || sel_.extra?.ours_student_id ? `ชั้น ${sel_.extra?.ours_level ?? "-"} · พ.ศ. ${sel_.extra?.ours_year ?? "-"} · เลขประจำตัว ${sel_.extra?.ours_student_id ?? "-"}` : "-"],
                  ...(sel_.talent_type ? [["ความสามารถพิเศษ", sel_.talent_type]] : []),
                  ...(sel_.level === "m1" && sel_.program === "mep" ? [
                    ["รายได้ บิดา/มารดา/ผู้ปกครอง", `${sel_.extra?.father_income || "-"} / ${sel_.extra?.mother_income || "-"} / ${sel_.extra?.guardian_income || "-"} บาท`],
                    ["สถานะบิดามารดา · คำรับรอง", `${sel_.extra?.marital || "-"} · ${sel_.extra?.support_ready === "1" ? "พร้อมสนับสนุน" : "ไม่ได้รับรอง"} / ${sel_.extra?.care_ready === "1" ? "มีเวลาดูแล" : "ไม่ได้รับรอง"}`]] : []),
                ].map(([k, v]) => (
                  <div key={k as string} className="bg-slate-50 rounded-lg p-2"><div className="text-slate-400 font-bold">{k}</div><div className="font-bold text-slate-700">{String(v)}</div></div>
                ))}
              </div>

              <div className="space-y-1.5">
                <p className="font-black text-slate-700">เอกสาร</p>
                {(() => { const x = sel_.admission_documents.find((y: any) => y.doc_type === "application_form"); return (
                  <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-indigo-200 bg-indigo-50 px-3 py-2">
                    <p className="font-bold text-indigo-800 text-xs">📄 ใบสมัคร (ระบบสร้างให้อัตโนมัติ)</p>
                    {x ? <button onClick={() => openFile(x.onedrive_path)} className="text-[11px] font-black px-2 py-1 rounded-lg border border-indigo-300 text-indigo-700 bg-white">ดูไฟล์</button> : <span className="text-[11px] font-black text-amber-600">ยังไม่ได้สร้าง</span>}
                  </div>); })()}
                {docsFor(ctxOf(sel_)).map((d) => {
                  const x = sel_.admission_documents.find((y: any) => y.doc_type === d.key);
                  if (!x && !d.required) return null;
                  return (
                    <div key={d.key} className={`flex items-center justify-between gap-2 flex-wrap rounded-xl border-2 px-3 py-2 ${!x ? "border-amber-200 bg-amber-50" : x.status === "ok" ? "border-green-200 bg-green-50" : x.status === "bad" ? "border-orange-300 bg-orange-50" : "border-slate-200"}`}>
                      <div><p className="font-bold text-slate-700 text-xs">{d.label}{d.required && <b className="text-red-500"> *</b>}</p>
                        {!x && <p className="text-[11px] font-black text-amber-600">ยังไม่ได้อัปโหลด</p>}
                        {x?.status === "bad" && <p className="text-[11px] font-bold text-orange-700">{x.note}</p>}</div>
                      {x && (
                        <div className="flex gap-1.5">
                          <button onClick={() => openFile(x.onedrive_path)} className="text-[11px] font-black px-2 py-1 rounded-lg border border-blue-200 text-blue-600 bg-white">ดูไฟล์</button>
                          <button onClick={() => markDoc(x, "ok")} className="text-[11px] font-black px-2 py-1 rounded-lg border border-green-300 text-green-700 bg-white">ผ่าน</button>
                          <button onClick={() => markDoc(x, "bad")} className="text-[11px] font-black px-2 py-1 rounded-lg border border-orange-300 text-orange-700 bg-white">ต้องแก้ไข</button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <label className="block text-xs font-bold text-slate-600">ข้อความถึงผู้สมัคร (ใช้เมื่อกด “ต้องแก้ไข” / “ไม่ผ่าน” — เว้นว่าง = สร้างจากเอกสารที่ติ๊กไว้ให้อัตโนมัติ)
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="w-full mt-1 border-2 border-slate-200 rounded-xl px-3 py-2 text-sm" /></label>
            </div>
            <div className="px-5 py-4 border-t flex gap-2 flex-wrap">
              <button onClick={() => setStatus("reviewing")} className="px-3 py-2.5 rounded-xl border-2 border-blue-200 text-blue-700 font-black text-xs">กำลังตรวจ</button>
              {["need_fix", "approved", "rejected"].includes(sel_.status) && <button onClick={() => notify(sel_, sel_.status)} className="px-3 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-black text-xs">📧 ส่งอีเมลแจ้งอีกครั้ง</button>}
              <button onClick={() => setStatus("need_fix")} className="flex-1 py-2.5 rounded-xl bg-orange-500 text-white font-black text-sm">⚠️ ต้องแก้ไข</button>
              <button onClick={() => setStatus("rejected")} className="flex-1 py-2.5 rounded-xl bg-red-500 text-white font-black text-sm">❌ ไม่ผ่าน</button>
              <button onClick={() => setStatus("approved")} className="flex-1 py-2.5 rounded-xl bg-green-500 text-white font-black text-sm">✅ เอกสารผ่าน</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
