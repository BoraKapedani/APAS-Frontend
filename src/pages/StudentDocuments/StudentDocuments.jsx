import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileText, RefreshCw, Trash2, UploadCloud } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";
const CATEGORIES = [
  ["IDENTITY", "Dokument identifikimi"], ["ENROLLMENT", "Vërtetim regjistrimi"],
  ["TRANSCRIPT", "Listë notash"], ["CERTIFICATE", "Certifikatë"], ["OTHER", "Tjetër"]
];

async function request(path, token, options = {}) {
  const response = await fetch(API + path, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: "Bearer " + token }
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.detail || "Kërkesa dështoi (" + response.status + ").");
  return data;
}

export default function StudentDocuments({ token, isAdmin = false, students = [] }) {
  const [documents, setDocuments] = useState([]);
  const [studentId, setStudentId] = useState("");
  const [form, setForm] = useState({ title: "", category: "OTHER", description: "" });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selectedStudent = useMemo(() => students.find(s => String(s.id) === studentId), [students, studentId]);

  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const suffix = isAdmin && studentId ? "?student_id=" + encodeURIComponent(studentId) : "";
      const rows = await request("/student-documents" + suffix, token);
      setDocuments(Array.isArray(rows) ? rows : []);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }, [token, isAdmin, studentId]);

  useEffect(() => { load(); }, [load]);

  async function upload(event) {
    event.preventDefault();
    if (!file || !form.title.trim() || !studentId) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const body = new FormData();
      body.append("student_id", studentId);
      body.append("title", form.title.trim());
      body.append("category", form.category);
      body.append("description", form.description);
      body.append("file", file);
      await request("/student-documents", token, { method: "POST", body });
      setForm({ title: "", category: "OTHER", description: "" });
      setFile(null);
      event.target.reset();
      setMessage("Dokumenti u ngarkua me sukses.");
      await load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function download(item) {
    setError("");
    try {
      const response = await fetch(API + "/student-documents/" + item.id + "/download", {
        headers: { Authorization: "Bearer " + token }
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.detail || "Shkarkimi dështoi.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = item.original_filename || "document.pdf";
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      URL.revokeObjectURL(url);
    } catch (e) { setError(e.message); }
  }

  async function deactivate(item) {
    if (!window.confirm("Të çaktivizohet dokumenti “" + item.title + "”?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await request("/student-documents/" + item.id, token, { method: "DELETE" });
      setMessage("Dokumenti u çaktivizua.");
      await load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <section className="student-documents-page">
    <div className="panel documents-intro">
      <div><span className="eyebrow">{isAdmin ? "ADMINISTRIMI" : "HAPËSIRA E STUDENTIT"}</span>
        <h2>{isAdmin ? "Dokumentet e Studentëve" : "Dokumentet e Mia"}</h2>
        <p>{isAdmin ? "Ngarko dhe menaxho dokumentet akademike për secilin student." : "Shiko dhe shkarko dokumentet që institucioni ka ngarkuar në profilin tënd."}</p>
      </div>
      <button className="refresh-button" type="button" onClick={load} disabled={busy}><RefreshCw size={14}/> Rifresko</button>
    </div>
    {error && <div className="form-error" role="alert">{error}</div>}
    {message && <div className="success-message" role="status">{message}</div>}

    {isAdmin && <section className="panel">
      <div className="admin-enrollment-heading"><div><h2>Ngarko dokument</h2><p>Skedar PDF deri në 10 MB.</p></div><UploadCloud size={22}/></div>
      <form className="documents-form" onSubmit={upload}>
        <label>Studenti<select required value={studentId} onChange={e=>setStudentId(e.target.value)}><option value="">Zgjidh studentin</option>{students.map(s=><option key={s.id} value={s.id}>{s.full_name} · {s.student_number}</option>)}</select></label>
        <label>Titulli<input required maxLength="160" value={form.title} onChange={e=>setForm(v=>({...v,title:e.target.value}))} placeholder="p.sh. Vërtetim studenti"/></label>
        <label>Kategoria<select value={form.category} onChange={e=>setForm(v=>({...v,category:e.target.value}))}>{CATEGORIES.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label>Përshkrimi (opsional)<input maxLength="500" value={form.description} onChange={e=>setForm(v=>({...v,description:e.target.value}))} placeholder="Shënim i shkurtër"/></label>
        <label className="documents-file-field">Skedari PDF<input required type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0] || null)}/></label>
        <button className="primary-action" type="submit" disabled={busy || !studentId || !file || !form.title.trim()}>{busy ? "Duke përpunuar..." : "Ngarko dokumentin"}</button>
      </form>
    </section>}

    <section className="panel">
      <div className="admin-enrollment-heading"><div><h2>{isAdmin ? "Dokumentet e ngarkuara" : "Dokumentet e disponueshme"}</h2><p>{isAdmin && selectedStudent ? selectedStudent.full_name : ""} · {documents.length} dokumente</p></div></div>
      <div className="documents-list">
        {documents.map(item=><article className="document-row" key={item.id}>
          <div className="document-file-icon"><FileText size={21}/></div>
          <div className="document-main"><strong>{item.title}</strong><span>{CATEGORIES.find(c=>c[0]===item.category)?.[1] || item.category} · {item.original_filename}</span>{item.description && <small>{item.description}</small>}</div>
          <div className="document-actions"><button type="button" className="secondary-button" onClick={()=>download(item)}><Download size={15}/> Shkarko</button>{isAdmin && <button type="button" className="document-delete" onClick={()=>deactivate(item)} disabled={busy} aria-label="Çaktivizo dokumentin"><Trash2 size={16}/></button>}</div>
        </article>)}
        {!documents.length && <div className="documents-empty"><FileText size={27}/><strong>Nuk ka dokumente për të shfaqur.</strong><span>{isAdmin ? "Zgjidh një student ose ngarko dokumentin e parë." : "Dokumentet e tua do të shfaqen këtu pasi të ngarkohen nga administrata."}</span></div>}
      </div>
    </section>
  </section>;
}
