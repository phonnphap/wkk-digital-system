"use client";

import { useEffect, useRef, useState } from "react";

type Teacher = { id: string; name: string; phone?: string | null };
type Classroom = { id: string; name: string; teachers: Teacher[] };
type Grade = { grade: string; classrooms: Classroom[] };

type Props = {
  big?: boolean;
  guardKey?: string;
  cameraFacing?: "user" | "environment"; // หน้า รปภ. ใช้ "environment" (กล้องหลัง) / หน้าบุคคลภายนอก ใช้ "user" (เซลฟี่)
  defaultName?: string;
  defaultPurpose?: string;
  defaultStudent?: string;
};

async function downscale(file: File, max = 1000): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const r = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise(res => c.toBlob(b => res(b!), "image/jpeg", 0.8));
}

export default function TeacherFinder({
  big = true, guardKey = "", cameraFacing = "user",
  defaultName = "", defaultPurpose = "", defaultStudent = "",
}: Props) {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [grade, setGrade] = useState<string | null>(null);
  const [room, setRoom] = useState<Classroom | null>(null);
  const [picked, setPicked] = useState<string[]>([]); // id ครูที่เลือกแจ้ง

  const [vName, setVName] = useState(defaultName);
  const [vPurpose, setVPurpose] = useState(defaultPurpose);
  const [vStudent, setVStudent] = useState(defaultStudent);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const camRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (defaultName && !vName) setVName(defaultName); }, [defaultName]);              // eslint-disable-line
  useEffect(() => { if (defaultPurpose && !vPurpose) setVPurpose(defaultPurpose); }, [defaultPurpose]); // eslint-disable-line
  useEffect(() => { if (defaultStudent && !vStudent) setVStudent(defaultStudent); }, [defaultStudent]); // eslint-disable-line

  useEffect(() => {
    fetch("/api/visitors/homeroom", { headers: guardKey ? { "x-guard-key": guardKey } : {} })
      .then(r => r.json())
      .then(j => setGrades(j.grades ?? []))
      .catch(() => setErr("โหลดข้อมูลไม่สำเร็จ"))
      .finally(() => setLoading(false));
  }, [guardKey]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function chooseRoom(r: Classroom) {
    setRoom(r);
    setPicked(r.teachers.map(t => t.id)); // ค่าเริ่มต้น: เลือกทุกคน แตะเพื่อยกเลิกได้
    setResult(null);
  }
  function toggle(id: string) {
    setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));
  }

  async function onPickPhoto(file: File | undefined) {
    if (camRef.current) camRef.current.value = "";
    if (!file) return;
    try {
      const blob = await downscale(file);
      if (preview) URL.revokeObjectURL(preview);
      setPhoto(blob); setPreview(URL.createObjectURL(blob));
    } catch {
      setResult({ ok: false, text: "⚠️ อ่านรูปไม่สำเร็จ กรุณาถ่ายใหม่" });
    }
  }
  function removePhoto() {
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(null); setPreview("");
  }

  async function notifyTeacher() {
    if (!room) return;
    if (!vName.trim()) return setResult({ ok: false, text: "⚠️ กรุณากรอกชื่อผู้มาติดต่อ" });
    if (!vPurpose.trim()) return setResult({ ok: false, text: "⚠️ กรุณาระบุเรื่องที่มาติดต่อ" });
    if (room.teachers.length > 0 && picked.length === 0) return setResult({ ok: false, text: "⚠️ กรุณาเลือกครูที่ต้องการพบอย่างน้อย 1 คน" });
    setSending(true); setResult(null);
    try {
      const fd = new FormData();
      fd.append("data", JSON.stringify({
        classroom_id: room.id,
        teacher_ids: picked,
        visitor_name: vName.trim(),
        purpose: vPurpose.trim(),
        student_name: vStudent.trim() || null,
      }));
      if (photo) fd.append("photo", photo, "p.jpg");
      const res = await fetch("/api/visitors/notify-teacher", {
        method: "POST",
        headers: guardKey ? { "x-guard-key": guardKey } : {},
        body: fd,
      });
      const j = await res.json();
      if (j.ok) setResult({ ok: true, text: "✅ แจ้งครูทาง Teams แล้ว กรุณารอสักครู่" + (j.warning ? `\n⚠️ ${j.warning}` : "") });
      else setResult({ ok: false, text: "❌ " + (j.error ?? "ส่งแจ้งเตือนไม่สำเร็จ") });
    } catch {
      setResult({ ok: false, text: "❌ ส่งแจ้งเตือนไม่สำเร็จ กรุณาลองใหม่" });
    }
    setSending(false);
  }

  const rooms = grades.find(g => g.grade === grade)?.classrooms ?? [];
  const chip = (active: boolean) =>
    `rounded-2xl border-4 px-5 py-4 text-2xl font-black active:scale-[0.97] ${
      active ? "border-teal-700 bg-teal-700 text-white" : "border-slate-300 bg-white text-slate-700"
    }`;
  const input = "w-full rounded-2xl border-2 border-slate-300 bg-white px-4 py-3 text-xl";

  if (loading) return <p className="text-2xl text-slate-400">⏳ กำลังโหลด...</p>;
  if (err) return <p className="text-2xl text-red-600">{err}</p>;

  return (
    <div className="space-y-5">
      <div>
        <h3 className={`${big ? "text-2xl" : "text-lg"} font-black`}>1) เลือกชั้น</h3>
        <div className="mt-2 flex flex-wrap gap-3">
          {grades.map(g => (
            <button type="button" key={g.grade} className={chip(grade === g.grade)}
              onClick={() => { setGrade(g.grade); setRoom(null); setResult(null); }}>
              {g.grade}
            </button>
          ))}
        </div>
      </div>

      {grade && (
        <div>
          <h3 className={`${big ? "text-2xl" : "text-lg"} font-black`}>2) เลือกห้อง</h3>
          <div className="mt-2 flex flex-wrap gap-3">
            {rooms.map(r => (
              <button type="button" key={r.id} className={chip(room?.id === r.id)} onClick={() => chooseRoom(r)}>
                {r.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {room && (
        <div className="space-y-4 rounded-3xl border-4 border-teal-300 bg-white p-5">
          <div>
            <h3 className={`${big ? "text-2xl" : "text-lg"} font-black`}>3) เลือกครูที่ต้องการพบ</h3>
            <p className="text-base text-slate-500">ครูประจำชั้น {room.name}
              {room.teachers.length > 1 && " · แตะที่ชื่อเพื่อเลือก/ยกเลิก"}</p>
            {room.teachers.length === 0 && <p className="mt-2 text-2xl text-slate-400">ยังไม่มีข้อมูลครูประจำชั้น</p>}
            <div className="mt-3 space-y-3">
              {room.teachers.map(t => {
                const on = picked.includes(t.id);
                return (
                  <div key={t.id} className={`rounded-2xl border-4 p-3 ${on ? "border-teal-600 bg-teal-50" : "border-slate-200 bg-white"}`}>
                    <button type="button" onClick={() => toggle(t.id)} className="flex w-full items-center gap-3 text-left">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-4 text-xl font-black ${on ? "border-teal-600 bg-teal-600 text-white" : "border-slate-300 text-transparent"}`}>✓</span>
                      <span className="text-2xl font-black text-slate-800">👩‍🏫 {t.name}</span>
                    </button>
                    {t.phone && (
                      <a href={`tel:${t.phone}`} className="mt-2 inline-block rounded-2xl bg-green-600 px-5 py-3 text-xl font-black text-white">
                        📞 โทร {t.phone}
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 border-t-2 border-slate-100 pt-4">
            <p className="text-xl font-black text-slate-700">🔔 แจ้งครูว่ามีคนมาติดต่อ</p>
            <input className={input} value={vName} onChange={e => setVName(e.target.value)} placeholder="ชื่อผู้มาติดต่อ *" />
            <input className={input} value={vStudent} onChange={e => setVStudent(e.target.value)} placeholder="ชื่อนักเรียนที่มาพบ (ถ้ามี)" />
            <input className={input} value={vPurpose} onChange={e => setVPurpose(e.target.value)} placeholder="เรื่องที่มาติดต่อ *" />

            <div className="space-y-2">
              <input ref={camRef} type="file" accept="image/*" capture={cameraFacing} className="hidden"
                onChange={e => onPickPhoto(e.target.files?.[0])} />
              <button type="button" onClick={() => camRef.current?.click()}
                className="w-full rounded-2xl bg-sky-600 py-4 text-xl font-black text-white active:scale-[0.98]">
                {preview ? "📷 ถ่ายรูปใหม่" : "📷 ถ่ายรูปหน้า (ให้ครูเห็นใน Teams)"}
              </button>
              {preview && (
                <div className="space-y-2">
                  <img src={preview} alt="" className="max-h-56 w-full rounded-2xl bg-slate-50 object-contain" />
                  <button type="button" onClick={removePhoto} className="text-lg font-bold text-red-600">🗑️ ลบรูป</button>
                </div>
              )}
              <p className="text-sm text-slate-500">รูปจะถูกส่งให้ครูดูใน Teams เพื่อยืนยันตัวผู้มาติดต่อ (ไม่บังคับ)</p>
            </div>

            <button type="button" onClick={notifyTeacher} disabled={sending}
              className="w-full rounded-3xl bg-indigo-600 py-5 text-2xl font-black text-white shadow-lg active:scale-[0.98] disabled:opacity-40">
              {sending ? "⏳ กำลังส่ง..." : "🔔 แจ้งครูทาง Teams"}
            </button>
            {result && (
              <p className={`whitespace-pre-line rounded-2xl px-4 py-3 text-xl font-bold ${result.ok ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-900"}`}>
                {result.text}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}