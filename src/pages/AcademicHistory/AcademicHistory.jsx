import React, { useCallback, useEffect, useMemo, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";
const STATUSES = ["ACTIVE", "REPEATING", "INTERRUPTED", "GRADUATED", "WITHDRAWN"];
const STATUS_LABELS = { ACTIVE: "Aktiv", REPEATING: "Përsëritës", INTERRUPTED: "I ndërprerë", GRADUATED: "Diplomuar", WITHDRAWN: "I tërhequr" };

async function request(path, token, options = {}) {
  const response = await fetch(API + path, { ...options, headers: { ...(options.headers || {}), Authorization: "Bearer " + token } });
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.detail || "Kërkesa dështoi (" + response.status + ").");
  return data;
}

export default function AcademicHistory({ token, students = [], programs = [], language = "sq" }) {
  const [years, setYears] = useState([]);
  const [groups, setGroups] = useState([]);
  const [history, setHistory] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState("");
  const [filters, setFilters] = useState({ year: "all", program: "all", studyYear: "all", status: "all", search: "" });
  const [form, setForm] = useState({ student_id: "", academic_year_id: "", program_id: "", study_year: "1", status: "ACTIVE" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [csvFile, setCsvFile] = useState(null);

  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const [yearRows, groupRows] = await Promise.all([
        request("/academic-years", token),
        request("/students/academic-groups", token)
      ]);
      setYears(Array.isArray(yearRows) ? yearRows : []);
      setGroups(Array.isArray(groupRows) ? groupRows : []);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const visibleGroups = useMemo(() => groups.filter(row =>
    (filters.year === "all" || String(row.academic_year_id) === filters.year) &&
    (filters.program === "all" || String(row.program_id) === filters.program) &&
    (filters.studyYear === "all" || String(row.study_year) === filters.studyYear) &&
    (filters.status === "all" || row.status === filters.status) &&
    (!filters.search || row.program_name.toLowerCase().includes(filters.search.toLowerCase()))
  ), [groups, filters]);

  const totals = useMemo(() => ({
    students: visibleGroups.reduce((n, row) => n + Number(row.student_count || 0), 0),
    active: visibleGroups.filter(row => row.status === "ACTIVE").reduce((n, row) => n + Number(row.student_count || 0), 0),
    repeating: visibleGroups.filter(row => row.status === "REPEATING").reduce((n, row) => n + Number(row.student_count || 0), 0),
    other: visibleGroups.filter(row => !["ACTIVE", "REPEATING"].includes(row.status)).reduce((n, row) => n + Number(row.student_count || 0), 0)
  }), [visibleGroups]);

  async function openHistory(studentId) {
    setSelectedStudent(String(studentId)); setError(""); setMessage("");
    try { setHistory(await request("/students/" + studentId + "/academic-history", token)); }
    catch (e) { setError(e.message); setHistory([]); }
  }

  async function saveRecord(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      await request("/students/academic-history", token, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: Number(form.student_id),
          academic_year_id: Number(form.academic_year_id),
          program_id: form.program_id ? Number(form.program_id) : null,
          study_year: Number(form.study_year),
          status: form.status
        })
      });
      setMessage("Historiku akademik u regjistrua me sukses.");
      setForm({ student_id: "", academic_year_id: "", program_id: "", study_year: "1", status: "ACTIVE" });
      await load();
      if (selectedStudent) await openHistory(selectedStudent);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function importCsv() {
    if (!csvFile) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const body = new FormData(); body.append("file", csvFile);
      const result = await request("/students/academic-history/import", token, { method: "POST", body });
      setMessage(result?.message || (result?.imported || 0) + " rreshta u importuan.");
      setCsvFile(null);
      await load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  function downloadTemplate() {
    const csv = "student_number,academic_year,program_id,study_year,status\n";
    const url = URL.createObjectURL(new Blob(["\\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "apas_student_academic_history_template.csv"; a.click(); URL.revokeObjectURL(url);
  }

  const currentStudent = students.find(s => String(s.id) === selectedStudent);
  return <section className="academic-history-page">
    <div className="history-intro panel">
      <div><span className="eyebrow">MENAXHIMI AKADEMIK</span><h2>Historiku Akademik i Studentëve</h2><p>Organizo studentët sipas vitit akademik, programit, vitit të studimit dhe statusit. Çdo vit ruhet si regjistrim më vete.</p></div>
      <button className="refresh-button" onClick={load} disabled={busy}>↻ Rifresko</button>
    </div>
    {error && <div className="form-error" role="alert">{error}</div>}
    {message && <div className="success-message" role="status">{message}</div>}
    <div className="history-stats">
      <article className="metric-card"><div><span>Studentë në grupimet</span><strong>{totals.students}</strong><small>Sipas filtrave aktualë</small></div></article>
      <article className="metric-card"><div><span>Aktivë</span><strong>{totals.active}</strong><small>Status ACTIVE</small></div></article>
      <article className="metric-card"><div><span>Përsëritës</span><strong>{totals.repeating}</strong><small>Status REPEATING</small></div></article>
      <article className="metric-card"><div><span>Status tjetër</span><strong>{totals.other}</strong><small>Ndërprerë, diplomuar ose tërhequr</small></div></article>
    </div>
    <section className="panel">
      <div className="admin-enrollment-heading"><div><h2>Grupimet akademike</h2><p>{visibleGroups.length} grupime të gjetura</p></div></div>
      <div className="history-filters">
        <input placeholder="Kërko programin..." value={filters.search} onChange={e=>setFilters(v=>({...v,search:e.target.value}))}/>
        <select value={filters.year} onChange={e=>setFilters(v=>({...v,year:e.target.value}))}><option value="all">Të gjitha vitet</option>{years.map(y=><option key={y.id} value={y.id}>{y.label}{y.is_current ? " · Aktual" : ""}</option>)}</select>
        <select value={filters.program} onChange={e=>setFilters(v=>({...v,program:e.target.value}))}><option value="all">Të gjitha programet</option>{programs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select value={filters.studyYear} onChange={e=>setFilters(v=>({...v,studyYear:e.target.value}))}><option value="all">Të gjitha vitet e studimit</option>{[1,2,3,4,5,6,7,8].map(n=><option key={n} value={n}>Viti {n}</option>)}</select>
        <select value={filters.status} onChange={e=>setFilters(v=>({...v,status:e.target.value}))}><option value="all">Të gjitha statuset</option>{STATUSES.map(s=><option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</select>
      </div>
      <div className="table-scroll"><table className="admin-enrollment-table"><thead><tr><th>Viti akademik</th><th>Programi</th><th>Niveli</th><th>Viti i studimit</th><th>Statusi</th><th>Studentë</th></tr></thead><tbody>
        {visibleGroups.map((row, i)=><tr key={row.academic_year_id + "-" + row.program_id + "-" + row.study_year + "-" + row.status}><td>{row.academic_year}{row.is_current ? " · Aktual" : ""}</td><td><b>{row.program_name}</b></td><td>{row.degree_level}</td><td>{row.study_year}</td><td><span className={"status-pill " + (row.status === "ACTIVE" ? "passed" : row.status === "REPEATING" ? "pending" : "failed")}>{STATUS_LABELS[row.status] || row.status}</span></td><td>{row.student_count}</td></tr>)}
        {!visibleGroups.length && <tr><td colSpan="6" className="empty-cell">{busy ? "Duke ngarkuar..." : "Nuk ka ende regjistrime historiku për filtrat e zgjedhur."}</td></tr>}
      </tbody></table></div>
    </section>
    <div className="history-two-columns">
      <section className="panel">
        <div className="admin-enrollment-heading"><div><h2>Regjistro vit akademik</h2><p>Shto një rekord për një student dhe një vit akademik.</p></div></div>
        <form className="history-form" onSubmit={saveRecord}>
          <label>Studenti<select required value={form.student_id} onChange={e=>setForm(v=>({...v,student_id:e.target.value}))}><option value="">Zgjidh studentin</option>{students.map(s=><option key={s.id} value={s.id}>{s.full_name} · {s.student_number}</option>)}</select></label>
          <label>Viti akademik<select required value={form.academic_year_id} onChange={e=>setForm(v=>({...v,academic_year_id:e.target.value}))}><option value="">Zgjidh vitin</option>{years.map(y=><option key={y.id} value={y.id}>{y.label}</option>)}</select></label>
          <label>Programi<select value={form.program_id} onChange={e=>setForm(v=>({...v,program_id:e.target.value}))}><option value="">Programi aktual i studentit</option>{programs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Viti i studimit<input type="number" min="1" max="8" required value={form.study_year} onChange={e=>setForm(v=>({...v,study_year:e.target.value}))}/></label>
          <label>Statusi<select value={form.status} onChange={e=>setForm(v=>({...v,status:e.target.value}))}>{STATUSES.map(s=><option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</select></label>
          <button className="primary-action" type="submit" disabled={busy || !students.length || !years.length}>{busy ? "Duke ruajtur..." : "Regjistro historikun"}</button>
        </form>
        <p className="admin-table-note">Një student mund të ketë vetëm një rekord për çdo vit akademik. Të dhënat historike nuk plotësohen automatikisht.</p>
      </section>
      <section className="panel">
        <div className="admin-enrollment-heading"><div><h2>Importo historikun nga CSV</h2><p>Import masiv me validim nga backend-i.</p></div></div>
        <div className="history-form"><label>Skedari CSV<input type="file" accept=".csv,text/csv" onChange={e=>setCsvFile(e.target.files?.[0] || null)}/></label><button type="button" className="secondary-button" onClick={downloadTemplate}>Shkarko modelin CSV</button><button type="button" className="primary-action" onClick={importCsv} disabled={!csvFile || busy}>{busy ? "Duke importuar..." : "Importo historikun"}</button></div>
        <p className="admin-table-note">Kolonat: student_number, academic_year, program_id, study_year, status. Maksimumi 5000 rreshta dhe 2 MB.</p>
      </section>
    </div>
    <section className="panel">
      <div className="admin-enrollment-heading"><div><h2>Historiku individual</h2><p>{currentStudent ? currentStudent.full_name + " · " + currentStudent.student_number : "Zgjidh studentin për të parë ecurinë shumëvjeçare."}</p></div></div>
      <div className="history-individual-select"><select value={selectedStudent} onChange={e=>e.target.value && openHistory(e.target.value)}><option value="">Zgjidh studentin</option>{students.map(s=><option key={s.id} value={s.id}>{s.full_name} · {s.student_number}</option>)}</select></div>
      <div className="table-scroll"><table className="admin-enrollment-table"><thead><tr><th>Viti akademik</th><th>Programi</th><th>Niveli</th><th>Viti i studimit</th><th>Statusi</th></tr></thead><tbody>
        {history.map(item=><tr key={item.id}><td>{item.academic_year}</td><td>{item.program_name}</td><td>{item.degree_level}</td><td>{item.study_year}</td><td><span className={"status-pill " + (item.status === "ACTIVE" ? "passed" : item.status === "REPEATING" ? "pending" : "failed")}>{STATUS_LABELS[item.status] || item.status}</span></td></tr>)}
        {selectedStudent && !history.length && <tr><td colSpan="5" className="empty-cell">Nuk ka ende historik për këtë student.</td></tr>}
      </tbody></table></div>
    </section>
  </section>;
}
