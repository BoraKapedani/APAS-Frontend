import React, { useCallback, useEffect, useState } from "react";
import { CalendarDays, ClipboardList, Clock3, FileText, MapPin, RefreshCw } from "lucide-react";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";
const DAYS = {
  1: ["E Hënë", "Monday"],
  2: ["E Martë", "Tuesday"],
  3: ["E Mërkurë", "Wednesday"],
  4: ["E Enjte", "Thursday"],
  5: ["E Premte", "Friday"],
  6: ["E Shtunë", "Saturday"],
  7: ["E Diel", "Sunday"]
};
const REQUEST_TYPES = {
  ENROLLMENT_CERTIFICATE: ["Vërtetim studenti", "Enrollment certificate"],
  TRANSCRIPT: ["Transkript notash", "Transcript of records"],
  STUDENT_STATUS: ["Vërtetim statusi studentor", "Student status certificate"],
  OTHER: ["Kërkesë tjetër", "Other request"]
};
const REQUEST_STATUSES = {
  SUBMITTED: ["Dorëzuar", "Submitted"],
  IN_REVIEW: ["Në shqyrtim", "In review"],
  APPROVED: ["Miratuar", "Approved"],
  REJECTED: ["Refuzuar", "Rejected"],
  COMPLETED: ["Përfunduar", "Completed"]
};

async function getJson(path, token) {
  const response = await fetch(API_BASE + path, {
    headers: { Authorization: "Bearer " + token }
  });
  if (!response.ok) {
    let detail = "HTTP " + response.status;
    try {
      const body = await response.json();
      detail = body.detail || detail;
    } catch {}
    throw new Error(detail);
  }
  return response.json();
}

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function formatExamDate(value, language) {
  if (!value) return "—";
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "—";
  return new Date(year, month - 1, day).toLocaleDateString(
    language === "en" ? "en-GB" : "sq-AL",
    { day: "2-digit", month: "short", year: "numeric" }
  );
}

function formatRequestedAt(value, language) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(language === "en" ? "en-GB" : "sq-AL", {
        day: "2-digit", month: "short"
      });
}

export default function StudentDashboardOverview({ token, language = "sq" }) {
  const en = language === "en";
  const t = (sq, english = sq) => en ? english : sq;
  const [schedule, setSchedule] = useState([]);
  const [exams, setExams] = useState([]);
  const [requests, setRequests] = useState([]);
  const [errors, setErrors] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    const jobs = await Promise.all([
      getJson("/planning/schedule", token).then(data => ({ key: "schedule", data })).catch(error => ({ key: "schedule", error })),
      getJson("/planning/exams", token).then(data => ({ key: "exams", data })).catch(error => ({ key: "exams", error })),
      getJson("/academic-requests", token).then(data => ({ key: "requests", data })).catch(error => ({ key: "requests", error }))
    ]);
    const nextErrors = [];
    for (const result of jobs) {
      if (result.error) {
        nextErrors.push(result.key);
        if (result.key === "schedule") setSchedule([]);
        if (result.key === "exams") setExams([]);
        if (result.key === "requests") setRequests([]);
      } else if (result.key === "schedule") {
        setSchedule(Array.isArray(result.data) ? result.data : []);
      } else if (result.key === "exams") {
        setExams(Array.isArray(result.data) ? result.data : []);
      } else {
        setRequests(Array.isArray(result.data) ? result.data : []);
      }
    }
    setErrors(nextErrors);
    setLoading(false);
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const now = new Date();
  const today = localDateKey(now);
  const todayDay = ((now.getDay() + 6) % 7) + 1;
  const currentTime = now.toTimeString().slice(0, 5);
  const upcomingSchedule = schedule
    .map(item => {
      const delta = (Number(item.day_of_week) - todayDay + 7) % 7;
      return { ...item, daysUntil: delta };
    })
    .filter(item => item.daysUntil > 0 || String(item.start_time || "").slice(0, 5) >= currentTime)
    .sort((a, b) => a.daysUntil - b.daysUntil ||
      String(a.start_time || "").localeCompare(String(b.start_time || "")))
    .slice(0, 3);
  const upcomingExams = exams
    .filter(item => String(item.exam_date || "").slice(0, 10) >= today && item.status === "PUBLISHED")
    .sort((a, b) => String(a.exam_date).localeCompare(String(b.exam_date)) ||
      String(a.start_time || "").localeCompare(String(b.start_time || "")))
    .slice(0, 3);
  const activeRequests = requests.filter(item => ["SUBMITTED", "IN_REVIEW", "APPROVED"].includes(item.status));
  const latestRequests = [...requests].sort((a, b) =>
    String(b.requested_at || "").localeCompare(String(a.requested_at || ""))).slice(0, 3);

  return <section className="student-dashboard-overview" aria-label={t("Përmbledhje e aktiviteteve", "Activity overview")}>
    <div className="student-overview-heading">
      <div>
        <span className="eyebrow">{t("PËRDITËSIMI AKADEMIK", "ACADEMIC UPDATE")}</span>
        <h2>{t("Aktivitetet e mia", "My activity")}</h2>
      </div>
      <button type="button" className="student-overview-refresh" onClick={load} disabled={loading}>
        <RefreshCw size={14} className={loading ? "is-spinning" : ""}/>{t("Rifresko", "Refresh")}
      </button>
    </div>

    {errors.length > 0 && <p className="student-overview-warning">
      {t("Disa informacione nuk mundën të ngarkoheshin. Kontrollo modulet përkatëse.", "Some information could not be loaded. Check the related modules.")}
    </p>}

    <div className="student-overview-grid">
      <article className="student-overview-card">
        <header><span className="student-overview-icon schedule"><CalendarDays size={18}/></span><div><h3>{t("Orari i afërt", "Upcoming classes")}</h3><small>{t("Tre seancat e radhës", "Your next three sessions")}</small></div></header>
        {loading ? <p className="student-overview-empty">{t("Duke ngarkuar...", "Loading...")}</p> :
          upcomingSchedule.length ? <ul className="student-overview-list">
            {upcomingSchedule.map(item => <li key={item.id}>
              <div className="student-overview-item-main"><strong>{item.course_name}</strong><small>{item.course_code} · {DAYS[item.day_of_week]?.[en ? 1 : 0] || "—"}</small></div>
              <div className="student-overview-item-meta"><b>{String(item.start_time || "").slice(0, 5)}</b><small><MapPin size={11}/>{item.room || "—"}</small></div>
            </li>)}
          </ul> : <p className="student-overview-empty">{t("Nuk ka seanca të ardhshme të publikuara.", "No upcoming sessions have been published.")}</p>}
      </article>

      <article className="student-overview-card">
        <header><span className="student-overview-icon exams"><ClipboardList size={18}/></span><div><h3>{t("Provimet e ardhshme", "Upcoming exams")}</h3><small>{t("Provimet e publikuara", "Published exams")}</small></div></header>
        {loading ? <p className="student-overview-empty">{t("Duke ngarkuar...", "Loading...")}</p> :
          upcomingExams.length ? <ul className="student-overview-list">
            {upcomingExams.map(item => <li key={item.id}>
              <div className="student-overview-item-main"><strong>{item.course_name}</strong><small>{item.exam_type} · {formatExamDate(item.exam_date, language)}</small></div>
              <div className="student-overview-item-meta"><b>{String(item.start_time || "").slice(0, 5)}</b><small><MapPin size={11}/>{item.room || "—"}</small></div>
            </li>)}
          </ul> : <p className="student-overview-empty">{t("Nuk ka provime të ardhshme të publikuara.", "No upcoming exams have been published.")}</p>}
      </article>

      <article className="student-overview-card">
        <header><span className="student-overview-icon requests"><FileText size={18}/></span><div><h3>{t("Kërkesat e mia", "My requests")}</h3><small>{activeRequests.length} {t("në proces", "in progress")}</small></div></header>
        {loading ? <p className="student-overview-empty">{t("Duke ngarkuar...", "Loading...")}</p> :
          latestRequests.length ? <ul className="student-overview-list">
            {latestRequests.map(item => <li key={item.id}>
              <div className="student-overview-item-main"><strong>{REQUEST_TYPES[item.request_type]?.[en ? 1 : 0] || item.request_type}</strong><small>{formatRequestedAt(item.requested_at, language)}</small></div>
              <span className={"student-overview-status " + String(item.status || "").toLowerCase()}>{REQUEST_STATUSES[item.status]?.[en ? 1 : 0] || item.status}</span>
            </li>)}
          </ul> : <p className="student-overview-empty">{t("Nuk ke ende kërkesa akademike.", "You have no academic requests yet.")}</p>}
      </article>
    </div>
  </section>;
}
