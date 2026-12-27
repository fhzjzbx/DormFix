import { useEffect, useState, useRef } from "react";

let opened: Promise<IDBDatabase> | undefined;
function database() {
  return (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const op = indexedDB.open("dormfix-student-drafts", 1);
    op.onupgradeneeded = () => op.result.createObjectStore("drafts");
    op.onsuccess = () => resolve(op.result);
    op.onerror = () => reject(op.error);
  }));
}
export async function draft<T>(key: string, value?: T | null) {
  const db = await database();
  return new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction("drafts", value === undefined ? "readonly" : "readwrite");
    const store = tx.objectStore("drafts");
    const op =
      value === undefined
        ? store.get(key)
        : value === null
          ? store.delete(key)
          : store.put(value, key);
    tx.oncomplete = () => resolve(value === undefined ? op.result : undefined);
    tx.onabort = () => reject(tx.error);
  });
}
export function localDate(now: Date) {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
const times = Array.from(
  { length: 288 },
  (_, i) =>
    String(Math.floor(i / 12)).padStart(2, "0") + ":" + String((i % 12) * 5).padStart(2, "0"),
);
function TimePicker({
  label,
  slots,
  value,
  change,
}: {
  label: string;
  slots: string[];
  value: string;
  change: (v: string) => void;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const mouse = useRef<{ y: number; top: number; moved: boolean } | null>(null);
  useEffect(() => {
    function close(e: Event) {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false;
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  return (
    <div className="time-slot">
      {label}
      <details
        ref={ref}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.open = false;
        }}
        onToggle={(e) => {
          if (e.currentTarget.open) {
            const box = e.currentTarget.querySelector("div");
            if (box) box.scrollTop = Math.max(0, slots.indexOf(value || "09:00") - 2) * 40;
          }
        }}
      >
        <summary aria-label={label + "时间"}>{value || "选择时间"}</summary>
        <div
          onPointerDown={(e) => {
            mouse.current =
              e.pointerType === "mouse"
                ? { top: e.currentTarget.scrollTop, y: e.clientY, moved: false }
                : null;
          }}
          onPointerMove={(e) => {
            const m = mouse.current;
            if (!m || !e.buttons) return;
            const dy = m.y - e.clientY;
            if (Math.abs(dy) > 4) {
              m.moved = true;
              e.currentTarget.setPointerCapture(e.pointerId);
            }
            if (m.moved) e.currentTarget.scrollTop = m.top + dy;
          }}
        >
          {!slots.length && <p>请先选择有效日期和时段</p>}
          {slots.map((t) => (
            <button
              type="button"
              aria-pressed={value === t}
              key={t}
              onClick={(e) => {
                if (e.detail && mouse.current?.moved) return;
                change(t);
                if (ref.current) ref.current.open = false;
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}
export function VisitTime({
  date,
  start,
  end,
  change,
}: {
  date: string;
  start: string;
  end: string;
  change: (d: string, s: string, e: string) => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10000);
    const update = () => setNow(new Date());
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  const today = localDate(now);
  const future = times.filter(
    (t) => date > today || (date === today && t > now.toTimeString().slice(0, 5)),
  );
  return (
    <>
      <div className="field-grid three">
        <label>
          日期
          <input
            type="date"
            min={today}
            value={date}
            onChange={(e) => change(e.target.value, "", "")}
          />
        </label>
        <TimePicker
          label="开始"
          slots={future.slice(0, -1)}
          value={start}
          change={(v) => change(date, v, end > v ? end : "")}
        />
        <TimePicker
          label="结束"
          slots={future.filter((t) => t > start && !!start)}
          value={end}
          change={(v) => change(date, start, v)}
        />
      </div>
      {date && (
        <button className="text-button" type="button" onClick={() => change("", "", "")}>
          清空预约时间
        </button>
      )}
      {date && future.length < 2 && <p>当天已无可用时段，请改选后续日期。</p>}
      {start && !future.includes(start) && <p role="alert">开始时间已过，请重新选择。</p>}
    </>
  );
}
