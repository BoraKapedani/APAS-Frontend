import React, { useEffect, useMemo, useState } from "react";
import { BookOpen, CalendarDays, GraduationCap, History, Info } from "lucide-react";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";

const statusLabels = {
  ACTIVE: "Aktiv",
  REPEATING: "Përsëritës",
  INTERRUPTED: "I ndërprerë",
  GRADUATED: "Diplomuar",
  WITHDRAWN: "Çregjistruar"
};

function statusClass(status) {
  return ({
    ACTIVE: "active",
    REPEATING: "repeating",
    INTERRUPTED: "interrupted",
    GRADUATED: "graduated",
    WITHDRAWN: "withdrawn"
  })[status] || "unknown";
}

export default function MyAcademicHistory({ token }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadHistory() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(API_BASE + "/students/me/academic-history", {
          headers: { Authorization: "Bearer " + token }
        });
        if (!response.ok) {
          let message = "Nuk u arrit të ngarkohej historiku akademik.";
          try {
            const body = await response.json();
            message = body.detail || message;
          } catch {}
          throw new Error(message);
        }
        const data = await response.json();
        if (!cancelled) setRecords(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!cancelled) setError(err.message || "Gabim gjatë ngarkimit të historikut.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (token) loadHistory();
    return () => { cancelled = true; };
  }, [token]);

  const current = records.find(item => item.is_current) || records[records.length - 1];
  const completed = records.filter(item => item.status === "GRADUATED").length;
  const active = records.filter(item => item.status === "ACTIVE").length;
  const ordered = useMemo(() => [...records].sort((a, b) => a.academic_year.localeCompare(b.academic_year)), [records]);

  return <section className="panel my-academic-history">
    <div className="my-history-heading">
      <div className="panel-title"><History/><div><h2>Historiku im Akademik</h2><p>Pasqyra e viteve të mia akademike</p></div></div>
      <span className="my-history-readonly"><Info size={14}/> Vetëm për lexim</span>
    </div>

    {loading ? <div className="my-history-state">Duke ngarkuar historikun akademik…</div> :
      error ? <div className="my-history-state error">{error}</div> :
      <>
        <div className="my-history-summary">
          <article><span><CalendarDays size={17}/> Vite akademike të regjistruara</span><strong>{records.length}</strong></article>
          <article><span><GraduationCap size={17}/> Viti aktual</span><strong>{current ? current.study_year + (current.study_year === 1 ? "-rë" : current.study_year === 2 ? "-të" : "-të") : "—"}</strong></article>
          <article><span><BookOpen size={17}/> Status aktiv</span><strong>{active}</strong></article>
          <article><span><GraduationCap size={17}/> Diplomime</span><strong>{completed}</strong></article>
        </div>

        {records.length === 0 ? <div className="my-history-empty">
          <History size={28}/>
          <strong>Nuk ka ende të dhëna historiku akademik.</strong>
          <p>Kur institucioni të regjistrojë vitet akademike, ato do të shfaqen këtu.</p>
        </div> : <>
          <div className="my-history-current">
            <span>Programi i studimit</span>
            <strong>{current?.program_name || "—"}</strong>
            <small>{current?.degree_level || ""}{current?.duration_years ? " · Kohëzgjatja " + current.duration_years + " vite" : ""}</small>
          </div>
          <div className="my-history-table-wrap">
            <table className="my-history-table">
              <thead><tr><th>Viti akademik</th><th>Programi</th><th>Niveli</th><th>Viti i studimit</th><th>Statusi</th></tr></thead>
              <tbody>{ordered.map(item => <tr key={item.id}>
                <td><strong>{item.academic_year}</strong>{item.is_current && <small className="my-history-current-tag">Viti aktual</small>}</td>
                <td>{item.program_name}</td><td>{item.degree_level}</td><td>{item.study_year}</td>
                <td><span className={"my-history-status " + statusClass(item.status)}>{statusLabels[item.status] || item.status}</span></td>
              </tr>)}</tbody>
            </table>
          </div>
        </>}
      </>}
  </section>;
}
