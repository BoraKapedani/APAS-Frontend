import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, ClipboardList, RefreshCw, Send, CheckCircle2, Clock3 } from "lucide-react";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";

const REQUEST_TYPES = {
  ENROLLMENT_CERTIFICATE: { sq: "Vërtetim studenti", en: "Enrollment certificate" },
  TRANSCRIPT: { sq: "Transkript notash", en: "Transcript of records" },
  STUDENT_STATUS: { sq: "Vërtetim statusi studentor", en: "Student status certificate" },
  OTHER: { sq: "Kërkesë tjetër", en: "Other request" }
};

const REQUEST_STATUSES = {
  SUBMITTED: { sq: "Dorëzuar", en: "Submitted" },
  IN_REVIEW: { sq: "Në shqyrtim", en: "In review" },
  APPROVED: { sq: "Miratuar", en: "Approved" },
  REJECTED: { sq: "Refuzuar", en: "Rejected" },
  COMPLETED: { sq: "Përfunduar", en: "Completed" }
};

const NEXT_STATUSES = {
  SUBMITTED: ["IN_REVIEW", "REJECTED"],
  IN_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["COMPLETED"]
};

function formatDate(value, language) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(language === "en" ? "en-GB" : "sq-AL", {
    dateStyle: "medium", timeStyle: "short"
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

export default function AcademicRequests({ token, language = "sq", isAdmin = false }) {
  const [requests, setRequests] = useState([]);
  const [requestType, setRequestType] = useState("ENROLLMENT_CERTIFICATE");
  const [details, setDetails] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [updates, setUpdates] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const en = language === "en";
  const t = (sq, english = sq) => en ? english : sq;

  const loadRequests = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const query = isAdmin && statusFilter !== "all"
        ? "?status=" + encodeURIComponent(statusFilter)
        : "";
      const response = await fetch(API_BASE + "/academic-requests" + query, {
        headers: { Authorization: "Bearer " + token }
      });
      if (!response.ok) throw new Error(await readError(response, t("Kërkesat nuk u ngarkuan.", "Requests could not be loaded.")));
      const data = await response.json();
      setRequests(Array.isArray(data) ? data : []);
      setUpdates(current => {
        const next = { ...current };
        for (const item of Array.isArray(data) ? data : []) {
          if (!next[item.id]) next[item.id] = { status: "", admin_note: item.admin_note || "" };
        }
        return next;
      });
    } catch (err) {
      setError(err.message || t("Gabim gjatë komunikimit me serverin.", "A server communication error occurred."));
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin, statusFilter, language]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  async function submitRequest(event) {
    event.preventDefault();
    if (requestType === "OTHER" && !details.trim()) {
      setError(t("Përshkruaj kërkesën tënde.", "Please describe your request."));
      return;
    }
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(API_BASE + "/academic-requests", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({
          request_type: requestType,
          details: details.trim() || null
        })
      });
      if (!response.ok) throw new Error(await readError(response, t("Kërkesa nuk u dërgua.", "The request could not be submitted.")));
      setDetails("");
      setRequestType("ENROLLMENT_CERTIFICATE");
      setMessage(t("Kërkesa u dërgua me sukses.", "Your request was submitted successfully."));
      await loadRequests();
    } catch (err) {
      setError(err.message || t("Kërkesa nuk u dërgua.", "The request could not be submitted."));
    } finally {
      setSubmitting(false);
    }
  }

  async function updateRequest(item) {
    const update = updates[item.id] || {};
    if (!update.status) {
      setError(t("Zgjidh statusin e ri për kërkesën.", "Choose the next status for this request."));
      return;
    }
    setUpdatingId(item.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(API_BASE + "/academic-requests/" + item.id + "/status", {
        method: "PATCH",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({
          status: update.status,
          admin_note: update.admin_note?.trim() || null
        })
      });
      if (!response.ok) throw new Error(await readError(response, t("Statusi nuk u përditësua.", "The request status could not be updated.")));
      setMessage(t("Kërkesa u përditësua.", "Request updated."));
      await loadRequests();
    } catch (err) {
      setError(err.message || t("Statusi nuk u përditësua.", "The request status could not be updated."));
    } finally {
      setUpdatingId(null);
    }
  }

  return <section className="panel admin-enrollments-panel academic-requests-page">
    <header className="academic-requests-heading">
      <div>
        <span className="eyebrow">{isAdmin ? "APAS / ADMINISTRATOR" : "APAS / STUDENT"}</span>
        <h2>{t("Kërkesat Akademike", "Academic Requests")}</h2>
        <p>{isAdmin
          ? t("Shqyrto kërkesat për dokumente dhe shërbime akademike.", "Review requests for academic documents and services.")
          : t("Dërgo dhe ndiq kërkesat e tua pranë administratës akademike.", "Submit and track your requests to the academic administration.")}</p>
      </div>
      <button type="button" className="secondary-action" onClick={loadRequests} disabled={loading}>
        <RefreshCw size={14} className={loading ? "is-spinning" : ""}/>{t("Rifresko", "Refresh")}
      </button>
    </header>

    {error && <div className="form-error academic-requests-feedback" role="alert"><AlertCircle size={16}/>{error}</div>}
    {message && <div className="success-message academic-requests-feedback" role="status">{message}</div>}

    {!isAdmin && <form className="academic-request-form" onSubmit={submitRequest}>
      <div className="academic-request-form-heading">
        <div><span className="eyebrow">{t("SHËRBIME STUDENTORE", "STUDENT SERVICES")}</span><h3>{t("Krijo kërkesë të re", "Create a new request")}</h3></div>
        <Send size={20}/>
      </div>
      <div className="academic-request-form-fields">
        <label>{t("Lloji i kërkesës", "Request type")}
          <select value={requestType} onChange={event => setRequestType(event.target.value)}>
            {Object.entries(REQUEST_TYPES).map(([value, labels]) => <option key={value} value={value}>{en ? labels.en : labels.sq}</option>)}
          </select>
        </label>
        <label>{t("Detaje shtesë", "Additional details")} {requestType === "OTHER" ? "*" : t("(opsionale)", "(optional)")}
          <textarea rows="3" maxLength="500" required={requestType === "OTHER"} value={details} onChange={event => setDetails(event.target.value)} placeholder={t("Shpjego shkurt qëllimin ose informacionin shtesë...", "Briefly explain the purpose or any additional information...")}/>
        </label>
      </div>
      <div className="academic-request-form-footer">
        <span>{t("Kërkesa do të regjistrohet me statusin “Dorëzuar”.", "Your request will be recorded with Submitted status.")}</span>
        <button type="submit" className="primary-action" disabled={submitting}>
          <Send size={14}/>{submitting ? t("Duke dërguar...", "Submitting...") : t("Dërgo kërkesën", "Submit request")}
        </button>
      </div>
    </form>}

    {isAdmin && <div className="academic-requests-toolbar">
      <label>{t("Filtro sipas statusit", "Filter by status")}
        <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
          <option value="all">{t("Të gjitha kërkesat", "All requests")}</option>
          {Object.entries(REQUEST_STATUSES).map(([value, labels]) => <option key={value} value={value}>{en ? labels.en : labels.sq}</option>)}
        </select>
      </label>
    </div>}

    <div className="academic-requests-list-heading">
      <div><span className="eyebrow">{isAdmin ? t("SHQYRTIMI I KËRKESAVE", "REQUEST REVIEW") : t("HISTORIKU YT", "YOUR HISTORY")}</span><h3>{isAdmin ? t("Kërkesat e studentëve", "Student requests") : t("Kërkesat e mia", "My requests")}</h3></div>
      <span>{requests.length} {t("gjithsej", "total")}</span>
    </div>

    {loading ? <div className="academic-requests-empty">{t("Po ngarkohen kërkesat...", "Loading requests...")}</div>
      : requests.length ? <div className="academic-requests-list">
        {requests.map(item => {
          const nextStatuses = NEXT_STATUSES[item.status] || [];
          const update = updates[item.id] || { status: "", admin_note: item.admin_note || "" };
          return <article className="academic-request-card" key={item.id}>
            <div className="academic-request-card-top">
              <div><span className="academic-request-type">{REQUEST_TYPES[item.request_type]?.[en ? "en" : "sq"] || item.request_type}</span><small>#{item.id}</small></div>
              <span className={"academic-request-status status-" + item.status.toLowerCase()}>{REQUEST_STATUSES[item.status]?.[en ? "en" : "sq"] || item.status}</span>
            </div>
            {isAdmin && <div className="academic-request-student">{item.student_name} · {item.student_number}</div>}
            {item.details && <p className="academic-request-details">{item.details}</p>}
            <div className="academic-request-meta"><span><Clock3 size={13}/>{t("Dërguar", "Submitted")}: {formatDate(item.requested_at, language)}</span>{item.reviewed_at && <span>{t("Shqyrtuar", "Reviewed")}: {formatDate(item.reviewed_at, language)}</span>}</div>
            {item.admin_note && <div className="academic-request-note"><strong>{t("Shënim nga administrata", "Administration note")}:</strong> {item.admin_note}</div>}
            {isAdmin && nextStatuses.length > 0 && <div className="academic-request-admin-controls">
              <label>{t("Statusi i ardhshëm", "Next status")}
                <select value={update.status} onChange={event => setUpdates(current => ({ ...current, [item.id]: { ...update, status: event.target.value } }))}>
                  <option value="">{t("Zgjidh statusin", "Choose status")}</option>
                  {nextStatuses.map(value => <option key={value} value={value}>{REQUEST_STATUSES[value]?.[en ? "en" : "sq"]}</option>)}
                </select>
              </label>
              <label>{t("Shënim për studentin", "Note for the student")}
                <textarea rows="2" maxLength="1000" value={update.admin_note} onChange={event => setUpdates(current => ({ ...current, [item.id]: { ...update, admin_note: event.target.value } }))}/>
              </label>
              <button type="button" className="primary-action" onClick={() => updateRequest(item)} disabled={updatingId === item.id || !update.status}>
                <CheckCircle2 size={14}/>{updatingId === item.id ? t("Duke ruajtur...", "Saving...") : t("Ruaj ndryshimin", "Save update")}
              </button>
            </div>}
          </article>;
        })}
      </div> : <div className="academic-requests-empty"><ClipboardList size={28}/><strong>{t("Nuk ka kërkesa për t'u shfaqur.", "There are no requests to display.")}</strong></div>}
  </section>;
}
