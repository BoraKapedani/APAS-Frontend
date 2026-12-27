import React, { useCallback, useEffect, useMemo, useState } from "react";
import { translate } from "../i18n";
import ActionIconButton from "./ActionIconButton";
import {
  CalendarDays, ClipboardList, Clock3, MapPin, RefreshCw,
  Plus, BookOpen, GraduationCap, CheckCircle2, AlertCircle
} from "lucide-react";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";

const DAYS = [
  [1, "E Hënë"], [2, "E Martë"], [3, "E Mërkurë"],
  [4, "E Enjte"], [5, "E Premte"], [6, "E Shtunë"], [7, "E Diel"]
];

const SESSION_TYPES = [
  ["LECTURE", "Leksion"], ["SEMINAR", "Seminar"], ["LAB", "Laborator"]
];

const EXAM_TYPES = [
  ["MIDTERM", "Vlerësim i ndërmjetëm"],
  ["FINAL", "Provimi final"],
  ["MAKEUP", "Provim i mbartur"],
  ["OTHER", "Tjetër"]
];

function todayISO() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function formatDate(value, language = "sq") {
  if (!value) return "—";
  return new Date(value + "T00:00:00").toLocaleDateString(language === "en" ? "en-GB" : "sq-AL", {
    day: "2-digit", month: "long", year: "numeric"
  });
}

function formatTime(value) {
  return String(value || "").slice(0, 5);
}

async function request(path, token, options = {}) {
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: "Bearer " + token
    }
  });
  if (!response.ok) {
    let message = "Kërkesa dështoi (" + response.status + ").";
    try {
      const body = await response.json();
      message = body.detail || message;
    } catch {}
    throw new Error(message);
  }
  if (response.status === 204) return null;
  return response.json();
}

function Field({ label, children }) {
  return <label className="planning-field"><span>{label}</span>{children}</label>;
}

function Message({ error, children }) {
  if (!children) return null;
  return <div className={error ? "planning-message error" : "planning-message success"} role="status">
    {error ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
    <span>{children}</span>
  </div>;
}

export default function AcademicPlanning({ token, role, view, language = "sq" }) {
  const t = value => translate(value, language);
  const isStudent = role === "Student";
  const isProfessor = role === "Professor";
  const canManage = role === "Administrator" || role === "AcademicDirector";
  const canCreateExam = canManage || isProfessor;

  const [options, setOptions] = useState({ professors: [], courses: [], semesters: [], groups: [] });
  const [assignments, setAssignments] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [assignmentForm, setAssignmentForm] = useState({
    professor_id: "", course_id: "", semester_id: "", group_id: ""
  });
  const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
  const [assignmentSearch, setAssignmentSearch] = useState("");
  const [scheduleForm, setScheduleForm] = useState({
    assignment_id: "", day_of_week: "1", start_time: "08:00",
    end_time: "09:30", room: "", session_type: "LECTURE"
  });
  const [editingScheduleId, setEditingScheduleId] = useState(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleSearch, setScheduleSearch] = useState("");
  const [scheduleDayFilter, setScheduleDayFilter] = useState("all");
  const [scheduleGroupFilter, setScheduleGroupFilter] = useState("all");
  const [examForm, setExamForm] = useState({
    assignment_id: "", exam_type: "FINAL", exam_date: todayISO(),
    start_time: "09:00", end_time: "11:00", room: "", notes: ""
  });
  const [editingExamId, setEditingExamId] = useState(null);
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [examSearch, setExamSearch] = useState("");
  const [examStatusFilter, setExamStatusFilter] = useState("all");

  const load = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setError("");

    const jobs = [
      ["schedule", "/planning/schedule"],
      ["exams", "/planning/exams"]
    ];
    if (!isStudent) jobs.push(["assignments", "/planning/assignments"]);
    if (canManage) jobs.push(["options", "/planning/options"]);

    try {
      // Ngarko secilin burim në mënyrë të pavarur: një endpoint që dështon
      // nuk duhet të pengojë listën e pedagogëve ose caktimet të shfaqen.
      const results = await Promise.all(jobs.map(async ([key, path]) => {
        try {
          return { key, data: await request(path, token) };
        } catch (err) {
          return { key, error: err.message || "Kërkesa dështoi." };
        }
      }));

      const resultMap = Object.fromEntries(results.map(item => [item.key, item]));
      const errors = [];

      if (resultMap.schedule?.error) {
        setSchedule([]);
        errors.push("Orari: " + resultMap.schedule.error);
      } else {
        setSchedule(resultMap.schedule?.data || []);
      }

      if (resultMap.exams?.error) {
        setExams([]);
        errors.push("Provimet: " + resultMap.exams.error);
      } else {
        setExams(resultMap.exams?.data || []);
      }

      if (!isStudent) {
        if (resultMap.assignments?.error) {
          setAssignments([]);
          errors.push("Caktimet: " + resultMap.assignments.error);
        } else {
          setAssignments(resultMap.assignments?.data || []);
        }
      }

      if (canManage) {
        if (resultMap.options?.error) {
          setOptions({ professors: [], courses: [], semesters: [], groups: [] });
          errors.push("Lista e pedagogëve/lëndëve: " + resultMap.options.error);
        } else {
          setOptions(resultMap.options?.data || { professors: [], courses: [], semesters: [], groups: [] });
        }
      }

      setError(errors.join(" · "));
    } finally {
      if (showLoader) setLoading(false);
    }
  }, [token, isStudent, canManage]);

  useEffect(() => {
    load(true);
  }, [load]);

  // The API already scopes AcademicDirector options to their department.
  // Administrators are allowed to assign across departments, so do not
  // apply an additional client-side department filter here.
  const courseOptions = useMemo(
    () => options.courses,
    [options.courses]
  );

  const semesterOptions = useMemo(() => {
    const course = options.courses.find(item => String(item.id) === assignmentForm.course_id);
    return course
      ? options.semesters.filter(
          item => item.number === ((course.semester_number - 1) % 2) + 1
        )
      : options.semesters;
  }, [options, assignmentForm.course_id]);

  const assignmentGroupOptions = useMemo(() => {
    const course = options.courses.find(item => String(item.id) === assignmentForm.course_id);
    const semester = options.semesters.find(item => String(item.id) === assignmentForm.semester_id);
    if (!course || !semester) return [];
    return (options.groups || []).filter(group =>
      Number(group.program_id) === Number(course.program_id) &&
      Number(group.academic_year_id) === Number(semester.academic_year_id) &&
      group.is_active !== false
    );
  }, [options, assignmentForm.course_id, assignmentForm.semester_id]);

  const scheduleGroupOptions = useMemo(() => {
    const distinct = new Map();
    schedule.forEach(item => {
      if (item.group_id != null) distinct.set(String(item.group_id), {
        id: item.group_id,
        name: item.group_name || ("Grupi " + item.group_id)
      });
    });
    return [...distinct.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [schedule]);

  async function submit(path, payload, successText) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request(path, token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      setMessage(successText);
      await load(false);
      return true;
    } catch (err) {
      setError(err.message || "Veprimi nuk u krye.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function createAssignment(event) {
    event.preventDefault();
    const ok = await submit("/planning/assignments", {
      professor_id: Number(assignmentForm.professor_id),
      course_id: Number(assignmentForm.course_id),
      semester_id: Number(assignmentForm.semester_id),
      group_id: assignmentForm.group_id ? Number(assignmentForm.group_id) : null
    }, t("Caktimi i pedagogut u ruajt me sukses."));
    if (ok) {
      setAssignmentForm({ professor_id: "", course_id: "", semester_id: "", group_id: "" });
      setAssignmentModalOpen(false);
    }
  }

  async function createSchedule(event) {
    event.preventDefault();
    const isEditing = Boolean(editingScheduleId);
    const payload = {
      ...(isEditing ? {} : { assignment_id: Number(scheduleForm.assignment_id) }),
      day_of_week: Number(scheduleForm.day_of_week),
      start_time: scheduleForm.start_time,
      end_time: scheduleForm.end_time,
      room: scheduleForm.room.trim(),
      session_type: scheduleForm.session_type
    };

    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request(
        isEditing ? "/planning/schedule/" + editingScheduleId : "/planning/schedule",
        token,
        {
          method: isEditing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }
      );
      setMessage(isEditing
        ? t("Orari u përditësua me sukses.")
        : t("Orari u regjistrua me sukses."));
      setEditingScheduleId(null);
      setScheduleModalOpen(false);
      setScheduleForm({
        assignment_id: "", day_of_week: "1", start_time: "08:00",
        end_time: "09:30", room: "", session_type: "LECTURE"
      });
      await load(false);
    } catch (err) {
      setError(err.message || "Orari nuk u ruajt.");
    } finally {
      setBusy(false);
    }
  }

  function editSchedule(item) {
    setEditingScheduleId(item.id);
    setScheduleForm({
      assignment_id: String(item.assignment_id),
      day_of_week: String(item.day_of_week),
      start_time: formatTime(item.start_time),
      end_time: formatTime(item.end_time),
      room: item.room || "",
      session_type: item.session_type
    });
    setError("");
    setMessage("");
    setScheduleModalOpen(true);
  }

  function cancelScheduleEdit() {
    setEditingScheduleId(null);
    setScheduleModalOpen(false);
    setScheduleForm({
      assignment_id: "", day_of_week: "1", start_time: "08:00",
      end_time: "09:30", room: "", session_type: "LECTURE"
    });
    setError("");
  }

  async function createExam(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const payload = {
      ...(editingExamId ? {} : { assignment_id: Number(examForm.assignment_id) }),
      exam_type: examForm.exam_type,
      exam_date: examForm.exam_date,
      start_time: examForm.start_time,
      end_time: examForm.end_time,
      room: examForm.room.trim(),
      notes: examForm.notes.trim() || null
    };
    try {
      await request(
        editingExamId ? "/planning/exams/" + editingExamId : "/planning/exams",
        token,
        {
          method: editingExamId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }
      );
      setMessage(editingExamId
        ? t("Provimi u përditësua me sukses.")
        : isProfessor
          ? t("Provimi u ruajt si draft dhe pret publikimin.")
          : t("Provimi u krijua si draft."));
      setEditingExamId(null);
      setExamModalOpen(false);
      setExamForm({
        assignment_id: "", exam_type: "FINAL", exam_date: todayISO(),
        start_time: "09:00", end_time: "11:00", room: "", notes: ""
      });
      await load(false);
    } catch (err) {
      setError(err.message || "Provimi nuk u ruajt.");
    } finally {
      setBusy(false);
    }
  }

  function editExam(item) {
    setEditingExamId(item.id);
    setExamForm({
      assignment_id: String(item.assignment_id),
      exam_type: item.exam_type,
      exam_date: item.exam_date,
      start_time: formatTime(item.start_time),
      end_time: formatTime(item.end_time),
      room: item.room,
      notes: item.notes || ""
    });
    setError("");
    setMessage("");
    setExamModalOpen(true);
  }

  function cancelExamEdit() {
    setEditingExamId(null);
    setExamModalOpen(false);
    setExamForm({
      assignment_id: "", exam_type: "FINAL", exam_date: todayISO(),
      start_time: "09:00", end_time: "11:00", room: "", notes: ""
    });
    setError("");
  }

  async function changeExamStatus(examId, status) {
    const confirmation = status === "PUBLISHED"
      ? (language === "en"
        ? "Publish this exam? It will become visible to students enrolled in the course."
        : "Të publikohet ky provim? Ai do të bëhet i dukshëm për studentët e regjistruar në këtë lëndë.")
      : (language === "en"
        ? "Cancel this exam? It will remain in the system as Cancelled and will no longer appear to students."
        : "Të anulohet ky provim? Ai do të ruhet në sistem me statusin Anuluar dhe nuk do t'u shfaqet më studentëve.");
    if (!window.confirm(confirmation)) return;

    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/planning/exams/" + examId + "/status", token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status })
      });
      setMessage(status === "PUBLISHED" ? t("Provimi u publikua.") : t("Provimi u anulua."));
      await load(false);
    } catch (err) {
      setError(err.message || "Statusi i provimit nuk u ndryshua.");
    } finally {
      setBusy(false);
    }
  }

  async function removeItem(path, confirmationText, successText) {
    if (!window.confirm(confirmationText)) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request(path, token, { method: "DELETE" });
      setMessage(successText);
      await load(false);
    } catch (err) {
      setError(err.message || "Nuk u krye fshirja.");
    } finally {
      setBusy(false);
    }
  }

  const assignmentForSelect = assignments;
  const filteredAssignments = useMemo(() => {
    const query = assignmentSearch.trim().toLocaleLowerCase();
    if (!query) return assignments;
    return assignments.filter(item => [
      item.professor_name,
      item.group_name,
      item.course_code,
      item.course_name,
      item.semester_number,
      item.academic_year
    ].some(value => String(value ?? "").toLocaleLowerCase().includes(query)));
  }, [assignments, assignmentSearch]);

  const scheduleStats = useMemo(() => ({
    sessions: schedule.length,
    courses: new Set(schedule.map(item => item.course_id ?? item.course_code)).size,
    days: new Set(schedule.map(item => item.day_of_week)).size
  }), [schedule]);

  const filteredSchedule = useMemo(() => {
    const query = scheduleSearch.trim().toLocaleLowerCase();
    return schedule.filter(item => {
      const matchesDay = scheduleDayFilter === "all"
        || String(item.day_of_week) === scheduleDayFilter;
      const matchesGroup = scheduleGroupFilter === "all"
        || String(item.group_id ?? "") === scheduleGroupFilter;
      const searchable = [
        item.course_code, item.course_name, item.professor_name, item.room, item.group_name,
        item.academic_year, item.semester_number, item.session_type,
        DAYS.find(([value]) => value === item.day_of_week)?.[1]
      ].join(" ").toLocaleLowerCase();
      return matchesDay && matchesGroup && (!query || searchable.includes(query));
    });
  }, [schedule, scheduleSearch, scheduleDayFilter, scheduleGroupFilter]);

  const examStats = useMemo(() => ({
    total: exams.length,
    published: exams.filter(item => item.status === "PUBLISHED").length,
    drafts: exams.filter(item => item.status === "DRAFT").length
  }), [exams]);

  const filteredExams = useMemo(() => {
    const query = examSearch.trim().toLocaleLowerCase();
    return exams.filter(item => {
      const matchesStatus = examStatusFilter === "all" || item.status === examStatusFilter;
      const searchable = [
        item.course_code, item.course_name, item.professor_name, item.room, item.group_name,
        item.exam_date, item.academic_year, item.semester_number,
        EXAM_TYPES.find(([value]) => value === item.exam_type)?.[1], item.status
      ].join(" ").toLocaleLowerCase();
      return matchesStatus && (!query || searchable.includes(query));
    });
  }, [exams, examSearch, examStatusFilter]);

  if (loading) {
    return <section className="planning-page"><div className="panel planning-empty"><RefreshCw className="spin" size={22}/><h3>{t("Duke ngarkuar planifikimin...")}</h3></div></section>;
  }

  return <section className="planning-page">
    {view !== "Caktimet" && <>
      <div className="planning-toolbar">
        <div className="planning-heading-copy">
          <span className="eyebrow">{isStudent ? t("PANELI STUDENTOR") : isProfessor ? t("PANELI I PEDAGOGUT") : t("ADMINISTRIMI AKADEMIK")}</span>
          <h2>{view === "Orari Mësimor" ? t("Orari mësimor") : t("Kalendari i provimeve")}</h2>
          <p>
            {view === "Orari Mësimor"
              ? isStudent
                ? t("Shiko oraret e leksioneve, seminareve dhe laboratorëve për lëndët ku je i regjistruar.")
                : isProfessor
                  ? t("Shiko orarin javor të lëndëve që të janë caktuar.")
                  : t("Organizo dhe konsulto seancat mësimore sipas ditës, orës dhe auditorit.")
              : isStudent
                ? t("Konsulto datat, oraret dhe ambientet e provimeve të publikuara për lëndët e tua.")
                : t("Planifiko, shqyrto dhe publiko afatet e provimeve.")}
          </p>
        </div>
        <div className="planning-toolbar-actions">
          {view === "Orari Mësimor" && canManage && <button
            type="button"
            className="primary-action"
            onClick={() => {
              cancelScheduleEdit();
              setMessage("");
              setScheduleModalOpen(true);
            }}
          >
            <Plus size={15}/> {t("Shto orar")}
          </button>}
          {view === "Provimet" && canCreateExam && <button
            type="button"
            className="primary-action"
            onClick={() => {
              cancelExamEdit();
              setMessage("");
              setExamModalOpen(true);
            }}
          >
            <Plus size={15}/> {t("Regjistro provim")}
          </button>}
          <button type="button" className="secondary-action" onClick={() => load(true)} disabled={busy}>
            <RefreshCw size={15}/> {view === "Orari Mësimor" ? t("Përditëso orarin") : t("Përditëso të dhënat")}
          </button>
        </div>
      </div>
      {!(view === "Orari Mësimor" && scheduleModalOpen) && !(view === "Provimet" && examModalOpen) && <Message error>{error}</Message>}
      <Message>{message}</Message>
    </>}

    {view === "Caktimet" && canManage && <>
      <section className="panel admin-enrollments-panel assignment-admin-panel">
        <div className="admin-enrollment-heading">
          <div>
            <h2>{t("Caktimet e pedagogëve")}</h2>
            <p>{assignments.length} {t("caktime të regjistruara")}</p>
          </div>
          <div className="assignment-header-actions">
            <button type="button" className="secondary-action" onClick={() => load(true)} disabled={busy}>
              <RefreshCw size={14}/> {t("Rifresko")}
            </button>
            <button type="button" className="primary-action" onClick={() => {
              setAssignmentForm({ professor_id: "", course_id: "", semester_id: "", group_id: "" });
              setError("");
              setMessage("");
              setAssignmentModalOpen(true);
            }}>
              <Plus size={15}/> {t("+ Caktim i ri")}
            </button>
          </div>
        </div>

        <Message error>{error}</Message>
        <Message>{message}</Message>

        <div className="admin-enrollment-filters assignment-filters">
          <input
            type="search"
            value={assignmentSearch}
            onChange={event => setAssignmentSearch(event.target.value)}
            placeholder={t("Kërko pedagog, lëndë ose vit akademik...")}
            aria-label={t("Kërko caktime")}
          />
        </div>

        <div className="table-scroll">
          <table className="admin-enrollment-table assignment-table">
            <thead>
              <tr>
                <th>{t("Pedagogu")}</th>
                <th>{t("Lënda")}</th>
                <th>{t("Grupi")}</th>
                <th>{t("Semestri")}</th>
                <th>{t("Viti akademik")}</th>
                <th>{t("Veprime")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredAssignments.map(item => <tr key={item.id}>
                <td><b>{item.professor_name}</b></td>
                <td><b>{item.course_code}</b><small>{item.course_name}</small></td>
                <td>{item.group_name || t("Të gjitha grupet")}</td>
                <td>{t("Semestri")} {item.semester_number}</td>
                <td>{item.academic_year}</td>
                <td>
                  <div className="row-actions">
                    <ActionIconButton
                      variant="delete"
                      label={t(item.has_linked_records ? "Caktimi nuk mund të fshihet sepse ka të dhëna historike" : "Fshi caktimin")}
                      disabled={busy || item.has_linked_records}
                      onClick={() => removeItem(
                        "/planning/assignments/" + item.id,
                        t("Të fshihet caktimi i pedagogut?"),
                        t("Caktimi u fshi.")
                      )}
                    />
                  </div>
                </td>
              </tr>)}
              {!filteredAssignments.length && <tr>
                <td colSpan="6" className="empty-cell">
                  {assignments.length
                    ? t("Nuk u gjetën caktime sipas kërkimit.")
                    : t("Nuk ka ende caktime pedagogësh.")}
                </td>
              </tr>}
            </tbody>
          </table>
        </div>
        <p className="admin-table-note">
          {t("Caktimet me regjistrime ose të dhëna historike nuk mund të fshihen.")}
        </p>
      </section>

      {assignmentModalOpen && <div
        className="modal-backdrop"
        role="presentation"
        onMouseDown={event => {
          if (event.target === event.currentTarget && !busy) setAssignmentModalOpen(false);
        }}
      >
        <section className="enrollment-modal assignment-modal" role="dialog" aria-modal="true" aria-labelledby="assignment-modal-title">
          <div className="modal-heading">
            <div>
              <span className="eyebrow">{t("ADMINISTRIMI")}</span>
              <h2 id="assignment-modal-title">{t("Cakto pedagog në lëndë")}</h2>
              <p className="modal-hint">{t("Zgjidh pedagogun, lëndën dhe semestrin përkatës.")}</p>
            </div>
            <button type="button" className="modal-close" onClick={() => setAssignmentModalOpen(false)} disabled={busy} aria-label={t("Mbyll")}>×</button>
          </div>
          <form className="planning-form assignment-modal-form" onSubmit={createAssignment}>
            <Field label={t("Pedagogu")}>
              <select required value={assignmentForm.professor_id} onChange={event => setAssignmentForm({
                professor_id: event.target.value, course_id: "", semester_id: "", group_id: ""
              })}>
                <option value="">{options.professors.length ? t("Zgjidh pedagogun") : t("Nuk u gjet pedagog aktiv")}</option>
                {options.professors.map(item => <option key={item.id} value={item.id}>{item.full_name}</option>)}
              </select>
            </Field>
            <Field label={t("Lënda")}>
              <select required value={assignmentForm.course_id} onChange={event => setAssignmentForm(value => ({
                ...value, course_id: event.target.value, semester_id: "", group_id: ""
              }))}>
                <option value="">{t("Zgjidh lëndën")}</option>
                {courseOptions.map(item => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
              </select>
            </Field>
            <Field label={t("Semestri")}>
              <select required value={assignmentForm.semester_id} onChange={event => setAssignmentForm(value => ({
                ...value, semester_id: event.target.value, group_id: ""
              }))}>
                <option value="">{t("Zgjidh semestrin")}</option>
                {semesterOptions.map(item => <option key={item.id} value={item.id}>
                  {item.academic_year} · Semestri {item.number}{item.is_current ? " · Aktual" : ""}
                </option>)}
              </select>
            </Field>
            <Field label={t("Grupi studentor (opsional)")}>
              <select value={assignmentForm.group_id} onChange={event => setAssignmentForm(value => ({
                ...value, group_id: event.target.value
              }))} disabled={!assignmentForm.course_id || !assignmentForm.semester_id}>
                <option value="">{t("Pa grup – caktim i përgjithshëm")}</option>
                {assignmentGroupOptions.map(item=><option key={item.id} value={item.id}>
                  {item.name} · {t("Viti")} {item.study_year}
                </option>)}
              </select>
            </Field>
            {error && <div className="form-error" role="alert">{error}</div>}
            <div className="modal-actions">
              <button type="button" className="secondary-action" onClick={() => setAssignmentModalOpen(false)} disabled={busy}>{t("Anulo")}</button>
              <button className="primary-action" type="submit" disabled={busy || !assignmentForm.professor_id || !assignmentForm.course_id || !assignmentForm.semester_id}>
                {busy ? t("Duke ruajtur...") : <><Plus size={15}/> {t("Krijo caktimin")}</>}
              </button>
            </div>
          </form>
        </section>
      </div>}
    </>}

    {view === "Orari Mësimor" && <>
      {canManage && scheduleModalOpen && <div
        className="modal-backdrop"
        role="presentation"
        onMouseDown={event => {
          if (event.target === event.currentTarget && !busy) cancelScheduleEdit();
        }}
      >
        <section className="enrollment-modal schedule-modal" role="dialog" aria-modal="true" aria-labelledby="schedule-modal-title">
          <div className="modal-heading">
            <div>
              <span className="eyebrow">{t("ADMINISTRIMI AKADEMIK")}</span>
              <h2 id="schedule-modal-title">{editingScheduleId ? t("Ndrysho orarin") : t("Shto orar mësimor")}</h2>
              <p className="modal-hint">{t("Orari lidhet me një caktim ekzistues pedagog–lëndë–semesër.")}</p>
            </div>
            <button type="button" className="modal-close" onClick={cancelScheduleEdit} disabled={busy} aria-label={t("Mbyll")}>×</button>
          </div>
          <form className="planning-form planning-form-grid schedule-modal-form" onSubmit={createSchedule}>
            <Field label={t("Lënda dhe pedagogu")}>
              <select required disabled={Boolean(editingScheduleId)} value={scheduleForm.assignment_id} onChange={event=>setScheduleForm(value=>({ ...value, assignment_id:event.target.value }))}>
                <option value="">{assignments.length ? t("Zgjidh caktimin") : t("Nuk ka caktime. Krijo fillimisht te Caktimet.")}</option>
                {assignmentForSelect.map(item=><option key={item.id} value={item.id}>{item.course_code} · {item.course_name} — {item.professor_name} · {item.group_name || t("Të gjitha grupet")} · {item.academic_year}/S{item.semester_number}</option>)}
              </select>
            </Field>
            <Field label={t("Dita")}>
              <select value={scheduleForm.day_of_week} onChange={event=>setScheduleForm(value=>({ ...value, day_of_week:event.target.value }))}>
                {DAYS.map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}
              </select>
            </Field>
            <Field label={t("Lloji i orës")}>
              <select value={scheduleForm.session_type} onChange={event=>setScheduleForm(value=>({ ...value, session_type:event.target.value }))}>
                {SESSION_TYPES.map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}
              </select>
            </Field>
            <Field label={t("Ora e fillimit")}><input type="time" required value={scheduleForm.start_time} onChange={event=>setScheduleForm(value=>({ ...value, start_time:event.target.value }))}/></Field>
            <Field label={t("Ora e përfundimit")}><input type="time" required value={scheduleForm.end_time} onChange={event=>setScheduleForm(value=>({ ...value, end_time:event.target.value }))}/></Field>
            <Field label={t("Salla")}><input required maxLength="100" value={scheduleForm.room} onChange={event=>setScheduleForm(value=>({ ...value, room:event.target.value }))} placeholder={t("p.sh. Salla 204")}/></Field>
            {error && <div className="form-error schedule-modal-error" role="alert">{error}</div>}
            <div className="modal-actions">
              <button type="button" className="secondary-action" onClick={cancelScheduleEdit} disabled={busy}>{t("Anulo")}</button>
              <button className="primary-action" type="submit" disabled={busy || !scheduleForm.assignment_id}>
                {busy ? t("Duke ruajtur...") : editingScheduleId ? t("Ruaj ndryshimet") : <><Plus size={15}/> {t("Shto në orar")}</>}
              </button>
            </div>
          </form>
        </section>
      </div>}
      {view === "Orari Mësimor" && <div className="planning-overview" aria-label={t("Përmbledhje e orarit")}>
        <article className="planning-stat-card">
          <span className="planning-stat-icon"><CalendarDays size={19}/></span>
          <div><span>{t("Seanca në orar")}</span><strong>{scheduleStats.sessions}</strong><small>{t("Seanca të regjistruara")}</small></div>
        </article>
        <article className="planning-stat-card">
          <span className="planning-stat-icon"><BookOpen size={19}/></span>
          <div><span>{t("Lëndë në orar")}</span><strong>{scheduleStats.courses}</strong><small>{t("Lëndë të ndryshme")}</small></div>
        </article>
        <article className="planning-stat-card">
          <span className="planning-stat-icon"><Clock3 size={19}/></span>
          <div><span>{t("Ditë me mësim")}</span><strong>{scheduleStats.days}</strong><small>{t("Ditë me seanca të planifikuara")}</small></div>
        </article>
      </div>}
      <section className="panel admin-enrollments-panel timetable-admin-panel">
        <div className="admin-enrollment-heading">
          <div>
            <h2>{t("Orari javor")}</h2>
            <p>{filteredSchedule.length} {t("nga")} {schedule.length} {t("seanca mësimore")}</p>
          </div>
        </div>
        <div className="admin-enrollment-filters timetable-filters">
          <input
            type="search"
            value={scheduleSearch}
            onChange={event=>setScheduleSearch(event.target.value)}
            placeholder={t("Kërko lëndë, pedagog, sallë ose vit akademik...")}
            aria-label={t("Kërko në orar")}
          />
          <select value={scheduleDayFilter} onChange={event=>setScheduleDayFilter(event.target.value)} aria-label={t("Filtro sipas ditës")}>
            <option value="all">{t("Të gjitha ditët")}</option>
            {DAYS.map(([value,label])=><option key={value} value={String(value)}>{t(label)}</option>)}
          </select>
          <select value={scheduleGroupFilter} onChange={event=>setScheduleGroupFilter(event.target.value)} aria-label={t("Filtro sipas grupit")}>
            <option value="all">{t("Të gjitha grupet")}</option>
            {scheduleGroupOptions.map(item=><option key={item.id} value={String(item.id)}>{item.name}</option>)}
            {schedule.some(item=>item.group_id == null) && <option value="">{t("Pa grup")}</option>}
          </select>
        </div>
        <div className="table-scroll planning-schedule-table-wrap">
          <table className="admin-enrollment-table planning-schedule-table">
            <thead>
              <tr>
                <th>{t("Dita")}</th><th>{t("Ora")}</th><th>{t("Lënda")}</th>
                <th>{t("Pedagogu")}</th><th>{t("Grupi")}</th><th>{t("Ambienti")}</th><th>{t("Aktiviteti")}</th>
                <th>{t("Periudha akademike")}</th>{canManage && <th>{t("Veprime")}</th>}
              </tr>
            </thead>
            <tbody>
              {filteredSchedule.map(item=><tr key={item.id}>
                <td><span className="planning-day-label">{t(DAYS.find(([value])=>value===item.day_of_week)?.[1] || String(item.day_of_week))}</span></td>
                <td><span className="planning-time-label"><Clock3 size={14}/>{formatTime(item.start_time)}–{formatTime(item.end_time)}</span></td>
                <td><div className="planning-course-cell"><span>{item.course_code}</span><strong>{item.course_name}</strong></div></td>
                <td>{item.professor_name}</td>
                <td>{item.group_name || t("Të gjitha grupet")}</td>
                <td><span className="planning-room-label"><MapPin size={14}/>{item.room}</span></td>
                <td><span className={"planning-type-pill " + String(item.session_type || "").toLowerCase()}>{t(SESSION_TYPES.find(([value])=>value===item.session_type)?.[1] || item.session_type)}</span></td>
                <td><span className="planning-period-label">{item.academic_year}</span><small className="planning-period-detail">{t("Semestri")} {item.semester_number}</small></td>
                {canManage && <td><div className="planning-actions">
                  <ActionIconButton variant="edit" label={t("Ndrysho orarin")} disabled={busy} onClick={()=>editSchedule(item)} />
                  <ActionIconButton variant="delete" label={t("Hiq seancën")} disabled={busy} onClick={()=>removeItem("/planning/schedule/"+item.id,t("Të hiqet kjo seancë nga orari?"),t("Seanca u hoq nga orari."))} />
                </div></td>}
              </tr>)}
              {!filteredSchedule.length && <tr>
                <td colSpan={canManage ? 9 : 8} className="empty-cell">
                  {schedule.length
                    ? t("Nuk u gjetën seanca sipas filtrave.")
                    : isStudent
                      ? t("Për momentin nuk ka seanca mësimore të publikuara për lëndët ku je i regjistruar.")
                      : isProfessor
                        ? t("Seancat e lëndëve që të janë caktuar do të shfaqen këtu pasi të publikohen.")
                        : t("Nuk ka seanca mësimore të regjistruara.")}
                </td>
              </tr>}
            </tbody>
          </table>
        </div>
        <p className="admin-table-note">
          {canManage
            ? t("Orari lidhet me caktimin pedagog–lëndë–semesër dhe grupin e zgjedhur. Ndryshimet përditësohen në listën e orarit.")
            : t("Shfaqen vetëm seancat për lëndët përkatëse të rolit tënd.")}
        </p>
      </section>
    </>}

    {view === "Provimet" && <>
      <div className="planning-overview exam-overview" aria-label={t("Përmbledhje e provimeve")}>
        <article className="planning-stat-card">
          <span className="planning-stat-icon"><ClipboardList size={19}/></span>
          <div><span>{t("Provime gjithsej")}</span><strong>{examStats.total}</strong><small>{t("Në kalendar")}</small></div>
        </article>
        <article className="planning-stat-card">
          <span className="planning-stat-icon"><CheckCircle2 size={19}/></span>
          <div><span>{t("Të publikuara")}</span><strong>{examStats.published}</strong><small>{t("Të dukshme për studentët")}</small></div>
        </article>
        <article className="planning-stat-card">
          <span className="planning-stat-icon"><Clock3 size={19}/></span>
          <div><span>{t("Në pritje")}</span><strong>{examStats.drafts}</strong><small>{t("Provime draft")}</small></div>
        </article>
      </div>

      {canCreateExam && examModalOpen && <div
        className="modal-backdrop"
        role="presentation"
        onMouseDown={event => {
          if (event.target === event.currentTarget && !busy) cancelExamEdit();
        }}
      >
        <section className="enrollment-modal exam-modal" role="dialog" aria-modal="true" aria-labelledby="exam-modal-title">
          <div className="modal-heading">
            <div>
              <span className="eyebrow">{t("ADMINISTRIMI AKADEMIK")}</span>
              <h2 id="exam-modal-title">{editingExamId ? t("Përditëso provim") : t("Regjistro provim")}</h2>
              <p className="modal-hint">{isProfessor
                ? t("Provimi ruhet si draft dhe dërgohet për publikim.")
                : t("Krijo një provim si draft; publikoje pasi të jetë verifikuar.")}</p>
            </div>
            <button type="button" className="modal-close" onClick={cancelExamEdit} disabled={busy} aria-label={t("Mbyll")}>×</button>
          </div>
          <form className="planning-form planning-form-grid exam-modal-form" onSubmit={createExam}>
            <Field label={t("Lënda dhe pedagogu")}>
              <select required disabled={Boolean(editingExamId)} value={examForm.assignment_id} onChange={event=>setExamForm(value=>({ ...value, assignment_id:event.target.value }))}>
                <option value="">{assignments.length ? t("Zgjidh caktimin") : t("Nuk ka caktime. Krijo fillimisht te Caktimet.")}</option>
                {assignmentForSelect.map(item=><option key={item.id} value={item.id}>{item.course_code} · {item.course_name} — {item.professor_name} · {item.group_name || t("Të gjitha grupet")} · {item.academic_year}/S{item.semester_number}</option>)}
              </select>
            </Field>
            <Field label={t("Lloji i provimit")}>
              <select value={examForm.exam_type} onChange={event=>setExamForm(value=>({ ...value, exam_type:event.target.value }))}>
                {EXAM_TYPES.map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}
              </select>
            </Field>
            <Field label={t("Data")}><input type="date" required min={editingExamId ? undefined : todayISO()} value={examForm.exam_date} onChange={event=>setExamForm(value=>({ ...value, exam_date:event.target.value }))}/></Field>
            <Field label={t("Ora e fillimit")}><input type="time" required value={examForm.start_time} onChange={event=>setExamForm(value=>({ ...value, start_time:event.target.value }))}/></Field>
            <Field label={t("Ora e përfundimit")}><input type="time" required value={examForm.end_time} onChange={event=>setExamForm(value=>({ ...value, end_time:event.target.value }))}/></Field>
            <Field label={t("Salla")}><input required maxLength="100" value={examForm.room} onChange={event=>setExamForm(value=>({ ...value, room:event.target.value }))} placeholder={t("p.sh. Amfiteatri 1")}/></Field>
            <Field label={t("Shënime (opsionale)")}><input maxLength="1000" value={examForm.notes} onChange={event=>setExamForm(value=>({ ...value, notes:event.target.value }))} placeholder={t("Informacion shtesë")}/></Field>
            {error && <div className="form-error exam-modal-error" role="alert">{error}</div>}
            <div className="modal-actions">
              <button type="button" className="secondary-action" onClick={cancelExamEdit} disabled={busy}>{t("Anulo")}</button>
              <button className="primary-action" type="submit" disabled={busy || !examForm.assignment_id}>
                {busy ? t("Duke ruajtur...") : editingExamId ? t("Ruaj ndryshimet") : <><Plus size={15}/> {t("Ruaj provimin")}</>}
              </button>
            </div>
          </form>
        </section>
      </div>}

      <section className="panel admin-enrollments-panel exam-admin-panel">
        <div className="admin-enrollment-heading">
          <div>
            <h2>{t("Kalendari i provimeve")}</h2>
            <p>{filteredExams.length} {t("nga")} {exams.length} {t("provime të disponueshme")}</p>
          </div>
        </div>
        <div className="admin-enrollment-filters exam-filters">
          <input
            type="search"
            value={examSearch}
            onChange={event=>setExamSearch(event.target.value)}
            placeholder={t("Kërko lëndë, pedagog, sallë ose datë...")}
            aria-label={t("Kërko provime")}
          />
          <select value={examStatusFilter} onChange={event=>setExamStatusFilter(event.target.value)} aria-label={t("Filtro sipas statusit")}>
            <option value="all">{t("Të gjitha statuset")}</option>
            <option value="PUBLISHED">{t("Publikuar")}</option>
            <option value="DRAFT">{t("Draft")}</option>
            <option value="CANCELLED">{t("Anuluar")}</option>
          </select>
        </div>
        <div className="table-scroll exam-table-wrap">
          <table className="admin-enrollment-table exam-table">
            <thead>
              <tr>
                <th>{t("Data")}</th><th>{t("Ora")}</th><th>{t("Lënda")}</th>
                <th>{t("Pedagogu")}</th><th>{t("Grupi")}</th><th>{t("Salla")}</th><th>{t("Lloji")}</th>
                <th>{t("Statusi")}</th>{(canManage || isProfessor) && <th>{t("Veprime")}</th>}
              </tr>
            </thead>
            <tbody>
              {filteredExams.map(item=><tr key={item.id}>
                <td><b>{formatDate(item.exam_date, language)}</b></td>
                <td><span className="planning-time-label"><Clock3 size={14}/>{formatTime(item.start_time)}–{formatTime(item.end_time)}</span></td>
                <td><div className="planning-course-cell"><span>{item.course_code}</span><strong>{item.course_name}</strong></div></td>
                <td>{item.professor_name}</td>
                <td>{item.group_name || t("Të gjitha grupet")}</td>
                <td><span className="planning-room-label"><MapPin size={14}/>{item.room}</span></td>
                <td>{t(EXAM_TYPES.find(([value])=>value===item.exam_type)?.[1] || item.exam_type)}</td>
                <td><span className={"status-pill " + (item.status==="PUBLISHED" ? "passed" : item.status==="CANCELLED" ? "failed" : "pending")}>
                  {item.status==="PUBLISHED" ? t("Publikuar") : item.status==="CANCELLED" ? t("Anuluar") : t("Draft")}
                </span></td>
                {(canManage || isProfessor) && <td>
                  <div className="row-actions exam-row-actions">
                    {((isProfessor && item.status==="DRAFT") || (canManage && item.status!=="CANCELLED")) && <ActionIconButton variant="edit" label={t("Modifiko provimin")} disabled={busy} onClick={()=>editExam(item)} />}
                    {canManage && item.status==="DRAFT" && <button type="button" className="row-action-button" disabled={busy} onClick={()=>changeExamStatus(item.id,"PUBLISHED")}>{t("Publiko")}</button>}
                    {canManage && item.status!=="CANCELLED" && <button type="button" className="row-action-button danger" disabled={busy} onClick={()=>changeExamStatus(item.id,"CANCELLED")}>{t("Anulo")}</button>}
                  </div>
                </td>}
              </tr>)}
              {!filteredExams.length && <tr>
                <td colSpan={(canManage || isProfessor) ? 9 : 8} className="empty-cell">
                  {exams.length
                    ? t("Nuk u gjetën provime sipas filtrave.")
                    : isStudent
                      ? t("Nuk ka provime të publikuara për lëndët ku je regjistruar.")
                      : t("Nuk ka ende provime për t'u shfaqur.")}
                </td>
              </tr>}
            </tbody>
          </table>
        </div>
        <p className="admin-table-note">
          {isStudent
            ? t("Shfaqen vetëm provimet e publikuara për lëndët në të cilat je i regjistruar.")
            : isProfessor
              ? t("Provimet e krijuara ruhen si draft. Administratori ose Drejtoria Akademike i publikon pasi të verifikohen.")
              : t("Publikimi i bën provimet të dukshme për studentët e regjistruar. Provimet e anuluara ruhen në sistem.")}
        </p>
      </section>
    </>}

    <p className="planning-footnote">
      {view === "Orari Mësimor"
        ? isStudent
          ? t("Ky orar përfshin vetëm seancat e publikuara për lëndët në të cilat je i regjistruar.")
          : isProfessor
            ? t("Orari përfshin vetëm lëndët e caktuara për ty.")
            : t("Seancat e orarit kufizohen sipas rolit dhe departamentit. Konfliktet e orarit kontrollohen para ruajtjes.")
        : isStudent
          ? t("Shfaqen vetëm provimet e publikuara për lëndët në të cilat je i regjistruar.")
          : isProfessor
            ? t("Mund të shohësh vetëm lëndët e caktuara për ty. Provimet që krijon ruhen si draft.")
            : t("Të dhënat kufizohen sipas departamentit dhe rolit të përdoruesit.")}
    </p>
  </section>;
}
