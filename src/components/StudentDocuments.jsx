import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Download, FileText, FolderOpen, RefreshCw, Search, Trash2, UploadCloud } from "lucide-react";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const CATEGORY_LABELS = {
  IDENTITY: { sq: "Identifikim", en: "Identity" },
  ENROLLMENT: { sq: "Regjistrim", en: "Enrollment" },
  TRANSCRIPT: { sq: "Transkript", en: "Transcript" },
  CERTIFICATE: { sq: "Certifikatë", en: "Certificate" },
  OTHER: { sq: "Tjetër", en: "Other" }
};

function formatFileSize(bytes) {
  const value = Number(bytes || 0);
  if (value < 1024) return value + " B";
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KB";
  return (value / (1024 * 1024)).toFixed(1) + " MB";
}

function formatDate(value, language) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(language === "en" ? "en-GB" : "sq-AL", {
    day: "2-digit", month: "short", year: "numeric"
  });
}

async function readError(response, fallback) {
  try {
    const body = await response.json();
    return body.detail || fallback;
  } catch {
    return fallback;
  }
}

export default function StudentDocuments({ token, language = "sq", isAdmin = false, students = [] }) {
  const [documents, setDocuments] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [deactivatingId, setDeactivatingId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    student_id: "", title: "", category: "OTHER", description: ""
  });
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const isEnglish = language === "en";
  const t = (sq, en = sq) => isEnglish ? en : sq;
  const studentNames = useMemo(
    () => new Map(students.map(student => [String(student.id), student.full_name || student.student_number || ("Student #" + student.id)])),
    [students]
  );

  const loadDocuments = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const query = isAdmin && selectedStudentId
        ? "?student_id=" + encodeURIComponent(selectedStudentId)
        : "";
      const response = await fetch(API_BASE + "/student-documents" + query, {
        headers: { Authorization: "Bearer " + token }
      });
      if (!response.ok) throw new Error(await readError(response, t("Dokumentet nuk u ngarkuan.", "Documents could not be loaded.")));
      const data = await response.json();
      setDocuments(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || t("Gabim gjatë komunikimit me serverin.", "A server communication error occurred."));
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin, selectedStudentId, language]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const filteredDocuments = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return documents.filter(item => {
      const matchesCategory = category === "all" || item.category === category;
      const studentName = studentNames.get(String(item.student_id)) || "";
      const matchesSearch = !term || [
        item.title, item.description, item.original_filename, studentName
      ].some(value => String(value || "").toLocaleLowerCase().includes(term));
      return matchesCategory && matchesSearch;
    });
  }, [documents, search, category, studentNames]);

  async function downloadDocument(item) {
    setDownloadingId(item.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(API_BASE + "/student-documents/" + item.id + "/download", {
        headers: { Authorization: "Bearer " + token }
      });
      if (!response.ok) throw new Error(await readError(response, t("Dokumenti nuk u shkarkua.", "The document could not be downloaded.")));
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = item.original_filename || "document.pdf";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(t("Dokumenti u shkarkua.", "Document downloaded."));
    } catch (err) {
      setError(err.message || t("Dokumenti nuk u shkarkua.", "The document could not be downloaded."));
    } finally {
      setDownloadingId(null);
    }
  }

  async function uploadDocument(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    if (!uploadForm.student_id) {
      setError(t("Zgjidh studentin.", "Select a student."));
      return;
    }
    if (!uploadForm.title.trim()) {
      setError(t("Vendos titullin e dokumentit.", "Enter a document title."));
      return;
    }
    if (!file) {
      setError(t("Zgjidh një dokument PDF.", "Choose a PDF document."));
      return;
    }
    if (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf")) {
      setError(t("Lejohen vetëm dokumentet PDF.", "Only PDF documents are accepted."));
      return;
    }
    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      setError(t("Dokumenti duhet të jetë deri në 10 MB.", "The document must be no larger than 10 MB."));
      return;
    }

    setUploading(true);
    setError("");
    setMessage("");
    try {
      const formData = new FormData();
      formData.append("student_id", uploadForm.student_id);
      formData.append("title", uploadForm.title.trim());
      formData.append("category", uploadForm.category);
      formData.append("description", uploadForm.description.trim());
      formData.append("file", file);
      const response = await fetch(API_BASE + "/student-documents", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
        body: formData
      });
      if (!response.ok) throw new Error(await readError(response, t("Dokumenti nuk u ngarkua.", "The document could not be uploaded.")));
      setUploadForm({ student_id: "", title: "", category: "OTHER", description: "" });
      setFile(null);
      formElement.reset();
      setMessage(t("Dokumenti u ngarkua me sukses.", "Document uploaded successfully."));
      await loadDocuments();
    } catch (err) {
      setError(err.message || t("Dokumenti nuk u ngarkua.", "The document could not be uploaded."));
    } finally {
      setUploading(false);
    }
  }

  async function deactivateDocument(item) {
    const confirmed = window.confirm(t(
      "A dëshiron ta çaktivizosh këtë dokument? Studenti nuk do ta shohë më.",
      "Deactivate this document? The student will no longer see it."
    ));
    if (!confirmed) return;
    setDeactivatingId(item.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(API_BASE + "/student-documents/" + item.id, {
        method: "DELETE",
        headers: { Authorization: "Bearer " + token }
      });
      if (!response.ok) throw new Error(await readError(response, t("Dokumenti nuk u çaktivizua.", "The document could not be deactivated.")));
      setMessage(t("Dokumenti u çaktivizua.", "Document deactivated."));
      await loadDocuments();
    } catch (err) {
      setError(err.message || t("Dokumenti nuk u çaktivizua.", "The document could not be deactivated."));
    } finally {
      setDeactivatingId(null);
    }
  }

  return <section className="panel admin-enrollments-panel student-documents-page">
    <header className="student-documents-heading">
      <div>
        <span className="eyebrow">{isAdmin ? "APAS / ADMINISTRATOR" : "APAS / STUDENT"}</span>
        <h2>{isAdmin ? t("Dokumentet Akademike", "Academic Documents") : t("Dokumentet e Mia", "My Documents")}</h2>
      </div>
      <button type="button" className="secondary-action" onClick={loadDocuments} disabled={loading}>
        <RefreshCw size={14} className={loading ? "is-spinning" : ""}/>{t("Rifresko", "Refresh")}
      </button>
    </header>

    {error && <div className="form-error student-documents-feedback" role="alert"><AlertCircle size={16}/>{error}</div>}
    {message && <div className="success-message student-documents-feedback" role="status">{message}</div>}

    {isAdmin && <form className="student-document-upload" onSubmit={uploadDocument}>
      <div className="student-document-upload-heading">
        <div><span className="eyebrow">{t("ADMINISTRIMI I DOKUMENTEVE", "DOCUMENT MANAGEMENT")}</span><h3>{t("Ngarko dokument për student", "Upload a student document")}</h3></div>
        <UploadCloud size={21}/>
      </div>
      <div className="student-document-upload-grid">
        <label>{t("Studenti", "Student")}
          <select required value={uploadForm.student_id} onChange={event => setUploadForm(current => ({ ...current, student_id: event.target.value }))}>
            <option value="">{t("Zgjidh studentin", "Select a student")}</option>
            {students.map(student => <option key={student.id} value={student.id}>{student.full_name} · {student.student_number}</option>)}
          </select>
        </label>
        <label>{t("Titulli i dokumentit", "Document title")}
          <input required minLength="2" maxLength="160" value={uploadForm.title} onChange={event => setUploadForm(current => ({ ...current, title: event.target.value }))} placeholder={t("p.sh. Vërtetim studenti", "e.g. Student certificate")}/>
        </label>
        <label>{t("Kategoria", "Category")}
          <select value={uploadForm.category} onChange={event => setUploadForm(current => ({ ...current, category: event.target.value }))}>
            {Object.entries(CATEGORY_LABELS).map(([value, labels]) => <option key={value} value={value}>{isEnglish ? labels.en : labels.sq}</option>)}
          </select>
        </label>
        <label>{t("Skedari PDF", "PDF file")}
          <input required type="file" accept=".pdf,application/pdf" onChange={event => setFile(event.target.files?.[0] || null)}/>
        </label>
        <label className="student-document-description">{t("Përshkrimi (opsional)", "Description (optional)")}
          <textarea maxLength="500" rows="2" value={uploadForm.description} onChange={event => setUploadForm(current => ({ ...current, description: event.target.value }))}/>
        </label>
      </div>
      <div className="student-document-upload-footer">
        <span>{t("Vetëm PDF · Maksimumi 10 MB", "PDF only · Maximum 10 MB")}</span>
        <button type="submit" className="primary-action" disabled={uploading || !students.length}>
          <UploadCloud size={15}/>{uploading ? t("Duke ngarkuar...", "Uploading...") : t("Ngarko dokumentin", "Upload document")}
        </button>
      </div>
      {!students.length && <p className="admin-table-note">{t("Nuk u gjet asnjë profil studenti.", "No student profiles were found.")}</p>}
    </form>}

    <div className="student-documents-toolbar">
      <label className="student-documents-search"><Search size={16}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder={t("Kërko dokument...", "Search documents...")} aria-label={t("Kërko dokument", "Search documents")}/></label>
      {isAdmin ? <select value={selectedStudentId} onChange={event => setSelectedStudentId(event.target.value)} aria-label={t("Filtro sipas studentit", "Filter by student")}>
        <option value="">{t("Të gjithë studentët", "All students")}</option>
        {students.map(student => <option key={student.id} value={student.id}>{student.full_name}</option>)}
      </select> : <select value={category} onChange={event => setCategory(event.target.value)} aria-label={t("Kategoria", "Category")}>
        <option value="all">{t("Të gjitha kategoritë", "All categories")}</option>
        {Object.entries(CATEGORY_LABELS).map(([value, labels]) => <option key={value} value={value}>{isEnglish ? labels.en : labels.sq}</option>)}
      </select>}
    </div>

    {loading ? <div className="student-documents-empty">{t("Duke ngarkuar dokumentet...", "Loading documents...")}</div>
      : filteredDocuments.length ? <div className="student-documents-grid">
        {filteredDocuments.map(item => <article className="student-document-card" key={item.id}>
          <div className="student-document-icon"><FileText size={22}/></div>
          <div className="student-document-main">
            <h3>{item.title}</h3>
            {isAdmin && <strong className="student-document-owner">{studentNames.get(String(item.student_id)) || ("Student #" + item.student_id)}</strong>}
            <span className="student-document-category">{CATEGORY_LABELS[item.category]?.[isEnglish ? "en" : "sq"] || item.category}</span>
            {item.description && <p>{item.description}</p>}
            <div className="student-document-meta"><span>{formatDate(item.created_at, language)}</span><span>{formatFileSize(item.file_size)}</span></div>
            <small className="student-document-filename">{item.original_filename}</small>
          </div>
          <div className="student-document-actions">
            <button type="button" className="secondary-action student-document-download" onClick={() => downloadDocument(item)} disabled={downloadingId === item.id}>
              <Download size={14}/>{downloadingId === item.id ? t("Duke shkarkuar...", "Downloading...") : t("Shkarko", "Download")}
            </button>
            {isAdmin && <button type="button" className="student-document-deactivate" onClick={() => deactivateDocument(item)} disabled={deactivatingId === item.id}>
              <Trash2 size={14}/>{deactivatingId === item.id ? t("Duke çaktivizuar...", "Deactivating...") : t("Çaktivizo", "Deactivate")}
            </button>}
          </div>
        </article>)}
      </div> : <div className="student-documents-empty"><FolderOpen size={28}/><strong>{t("Nuk ka dokumente të disponueshme.", "No documents are available.")}</strong></div>}
  </section>;
}
