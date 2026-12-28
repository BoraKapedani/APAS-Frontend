import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileText, RefreshCw, Search, AlertCircle, FolderOpen } from "lucide-react";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";

const CATEGORY_LABELS = {
  IDENTITY: "Identifikim",
  ENROLLMENT: "Regjistrim",
  TRANSCRIPT: "Transkript",
  CERTIFICATE: "Certifikatë",
  OTHER: "Tjetër"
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

export default function StudentDocuments({ token, language = "sq" }) {
  const [documents, setDocuments] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const t = value => language === "en" ? ({
    "Dokumentet e Mia": "My Documents",
    "Kërko dokument...": "Search documents...",
    "Të gjitha kategoritë": "All categories",
    "Duke ngarkuar dokumentet...": "Loading documents...",
    "Nuk ka dokumente të disponueshme.": "No documents are available.",
    "Dokumenti nuk u shkarkua.": "The document could not be downloaded.",
    "Dokumenti u shkarkua.": "Document downloaded.",
    "Nuk u ngarkuan dokumentet.": "Documents could not be loaded.",
    "Rifresko": "Refresh",
    "Shkarko": "Download",
    "Dokumenti": "Document",
    "Kategoria": "Category",
    "Data": "Date",
    "Madhësia": "Size",
    "Përshkrimi": "Description",
    "Gabim gjatë komunikimit me serverin.": "A server communication error occurred."
  }[value] || value) : value;

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(API_BASE + "/student-documents", {
        headers: { Authorization: "Bearer " + token }
      });
      if (!response.ok) {
        let detail = t("Nuk u ngarkuan dokumentet.");
        try {
          const body = await response.json();
          detail = body.detail || detail;
        } catch {}
        throw new Error(detail);
      }
      const data = await response.json();
      setDocuments(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || t("Gabim gjatë komunikimit me serverin."));
    } finally {
      setLoading(false);
    }
  }, [token, language]);

  useEffect(() => {
    if (token) loadDocuments();
  }, [token, loadDocuments]);

  const filteredDocuments = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return documents.filter(item => {
      const matchesCategory = category === "all" || item.category === category;
      const matchesSearch = !term || [item.title, item.description, item.original_filename]
        .some(value => String(value || "").toLocaleLowerCase().includes(term));
      return matchesCategory && matchesSearch;
    });
  }, [documents, search, category]);

  async function downloadDocument(item) {
    setDownloadingId(item.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(API_BASE + "/student-documents/" + item.id + "/download", {
        headers: { Authorization: "Bearer " + token }
      });
      if (!response.ok) {
        let detail = t("Dokumenti nuk u shkarkua.");
        try {
          const body = await response.json();
          detail = body.detail || detail;
        } catch {}
        throw new Error(detail);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = item.original_filename || "dokument.pdf";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setMessage(t("Dokumenti u shkarkua."));
    } catch (err) {
      setError(err.message || t("Dokumenti nuk u shkarkua."));
    } finally {
      setDownloadingId(null);
    }
  }

  return <section className="panel admin-enrollments-panel student-documents-page">
    <header className="student-documents-heading">
      <div><span className="eyebrow">APAS / STUDENT</span><h2>{t("Dokumentet e Mia")}</h2></div>
      <button type="button" className="secondary-action" onClick={loadDocuments} disabled={loading}>
        <RefreshCw size={14} className={loading ? "is-spinning" : ""}/>{t("Rifresko")}
      </button>
    </header>

    {error && <div className="form-error student-documents-feedback" role="alert"><AlertCircle size={16}/>{error}</div>}
    {message && <div className="success-message student-documents-feedback" role="status">{message}</div>}

    <div className="student-documents-toolbar">
      <label className="student-documents-search"><Search size={16}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder={t("Kërko dokument...")} aria-label={t("Kërko dokument")}/></label>
      <select value={category} onChange={event => setCategory(event.target.value)} aria-label={t("Kategoria")}>
        <option value="all">{t("Të gjitha kategoritë")}</option>
        {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{language === "en" ? ({IDENTITY:"Identity",ENROLLMENT:"Enrollment",TRANSCRIPT:"Transcript",CERTIFICATE:"Certificate",OTHER:"Other"}[value]) : label}</option>)}
      </select>
    </div>

    {loading ? <div className="student-documents-empty">{t("Duke ngarkuar dokumentet...")}</div>
      : filteredDocuments.length ? <div className="student-documents-grid">
        {filteredDocuments.map(item => <article className="student-document-card" key={item.id}>
          <div className="student-document-icon"><FileText size={22}/></div>
          <div className="student-document-main">
            <h3>{item.title}</h3>
            <span className="student-document-category">{language === "en" ? ({IDENTITY:"Identity",ENROLLMENT:"Enrollment",TRANSCRIPT:"Transcript",CERTIFICATE:"Certificate",OTHER:"Other"}[item.category] || item.category) : (CATEGORY_LABELS[item.category] || item.category)}</span>
            {item.description && <p>{item.description}</p>}
            <div className="student-document-meta"><span>{formatDate(item.created_at, language)}</span><span>{formatFileSize(item.file_size)}</span></div>
            <small className="student-document-filename">{item.original_filename}</small>
          </div>
          <button type="button" className="secondary-action student-document-download" onClick={() => downloadDocument(item)} disabled={downloadingId === item.id}>
            <Download size={14}/>{downloadingId === item.id ? (language === "en" ? "Downloading..." : "Duke shkarkuar...") : t("Shkarko")}
          </button>
        </article>)}
      </div> : <div className="student-documents-empty"><FolderOpen size={28}/><strong>{t("Nuk ka dokumente të disponueshme.")}</strong></div>}
  </section>;
}
