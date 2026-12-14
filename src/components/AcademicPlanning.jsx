import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays, ClipboardList, Clock3, MapPin, RefreshCw,
  Plus, BookOpen, GraduationCap, CheckCircle2, AlertCircle, Trash2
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

function formatDate(value) {
  if (!value) return "—";
  return new Date(value + "T00:00:00").toLocaleDateString("sq-AL", {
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

export default function AcademicPlanning({ token, role, view }) {
  const isStudent = role === "Student";
  const isProfessor = role === "Professor";
  const canManage = role === "Administrator" || role === "AcademicDirector";
  const canCreateExam = canManage || isProfessor;

  const [options, setOptions] = useState({ professors: [], courses: [], semesters: [] });
  const [assignments, setAssignments] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [assignmentForm, setAssignmentForm] = useState({
    professor_id: "", course_id: "", semester_id: ""
  });
  const [scheduleForm, setScheduleForm] = useState({
    assignment_id: "", day_of_week: "1", start_time: "08:00",
    end_time: "09:30", room: "", session_type: "LECTURE"
  });
  const [examForm, setExamForm] = useState({
    assignment_id: "", exam_type: "FINAL", exam_date: todayISO(),
    start_time: "09:00", end_time: "11:00", room: "", notes: ""
  });
  const [editingExamId, setEditingExamId] = useState(null);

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
          setOptions({ professors: [], courses: [], semesters: [] });
          errors.push("Lista e pedagogëve/lëndëve: " + resultMap.options.error);
        } else {
          setOptions(resultMap.options?.data || { professors: [], courses: [], semesters: [] });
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

  const courseOptions = useMemo(() => {
    const selected = assignmentForm.professor_id
      ? options.courses.filter(course => {
          const professor = options.professors.find(item => String(item.id) === assignmentForm.professor_id);
          return !professor || professor.department_id === course.department_id;
        })
      : options.courses;
    return selected;
  }, [options, assignmentForm.professor_id]);

  const semesterOptions = useMemo(() => {
    const course = options.courses.find(item => String(item.id) === assignmentForm.course_id);
    return course
      ? options.semesters.filter(item => item.number === course.semester_number)
      : options.semesters;
  }, [options, assignmentForm.course_id]);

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
      semester_id: Number(assignmentForm.semester_id)
    }, "Caktimi i pedagogut u ruajt me sukses.");
    if (ok) setAssignmentForm({ professor_id: "", course_id: "", semester_id: "" });
  }

  async function createSchedule(event) {
    event.preventDefault();
    const ok = await submit("/planning/schedule", {
      assignment_id: Number(scheduleForm.assignment_id),
      day_of_week: Number(scheduleForm.day_of_week),
      start_time: scheduleForm.start_time,
      end_time: scheduleForm.end_time,
      room: scheduleForm.room.trim(),
      session_type: scheduleForm.session_type
    }, "Orari u regjistrua me sukses.");
    if (ok) setScheduleForm(v => ({ ...v, room: "" }));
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
        ? "Provimi draft u përditësua."
        : isProfessor
          ? "Provimi u ruajt si draft dhe pret publikimin."
          : "Provimi u krijua si draft.");
      setEditingExamId(null);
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
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function changeExamStatus(examId, status) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/planning/exams/" + examId + "/status", token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status })
      });
      setMessage(status === "PUBLISHED" ? "Provimi u publikua." : "Provimi u anulua.");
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

  const assignmentForSelect = isProfessor
    ? assignments
    : assignments;

  if (loading) {
    return <section className="planning-page"><div className="panel planning-empty"><RefreshCw className="spin" size={22}/><h3>Duke ngarkuar planifikimin...</h3></div></section>;
  }

  return <section className="planning-page">
    <div className="planning-toolbar">
      <div>
        <span className="eyebrow">PLANIFIKIMI AKADEMIK</span>
        <h2>{view === "Caktimet" ? "Caktimet e pedagogëve" : view === "Orari Mësimor" ? "Orari mësimor" : "Provimet"}</h2>
        <p>
          {view === "Caktimet"
            ? "Lidh pedagogët me lëndët dhe semestrat përkatës."
            : view === "Orari Mësimor"
              ? isStudent ? "Orari i lëndëve në të cilat je i regjistruar." : "Orari i sesioneve mësimore për lëndët e caktuara."
              : isStudent ? "Datat dhe oraret e provimeve të publikuara për lëndët e tua." : "Krijo, shqyrto dhe publiko datat e provimeve."}
        </p>
      </div>
      <button type="button" className="secondary-action" onClick={() => load(true)} disabled={busy}>
        <RefreshCw size={15}/> Rifresko
      </button>
    </div>

    <Message error>{error}</Message>
    <Message>{message}</Message>

    {view === "Caktimet" && canManage && <>
      <article className="panel planning-panel">
        <div className="panel-title"><GraduationCap/><div><h3>Cakto pedagog në lëndë</h3><p>Zgjidh pedagogun, lëndën dhe semestrin përkatës.</p></div></div>
        <form className="planning-form planning-form-grid" onSubmit={createAssignment}>
          <Field label="Pedagogu">
            <select required value={assignmentForm.professor_id} onChange={e=>setAssignmentForm({ professor_id:e.target.value, course_id:"", semester_id:"" })}>
              <option value="">{options.professors.length ? "Zgjidh pedagogun" : "Nuk u gjet pedagog aktiv"}</option>
              {options.professors.map(item=><option key={item.id} value={item.id}>{item.full_name} · {item.department_name}</option>)}
            </select>
          </Field>
          <Field label="Lënda">
            <select required value={assignmentForm.course_id} onChange={e=>setAssignmentForm(v=>({ ...v, course_id:e.target.value, semester_id:"" }))}>
              <option value="">Zgjidh lëndën</option>
              {courseOptions.map(item=><option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
            </select>
          </Field>
          <Field label="Semestri">
            <select required value={assignmentForm.semester_id} onChange={e=>setAssignmentForm(v=>({ ...v, semester_id:e.target.value }))}>
              <option value="">Zgjidh semestrin</option>
              {semesterOptions.map(item=><option key={item.id} value={item.id}>{item.academic_year} · Semestri {item.number}{item.is_current?" · Aktual":""}</option>)}
            </select>
          </Field>
          <div className="planning-form-action"><button className="primary-action" type="submit" disabled={busy || !assignmentForm.professor_id || !assignmentForm.course_id || !assignmentForm.semester_id}><Plus size={16}/> Krijo caktimin</button></div>
        </form>
      </article>
      <article className="panel planning-panel">
        <div className="panel-title"><ClipboardList/><div><h3>Caktimet ekzistuese</h3><p>{assignments.length} caktime të regjistruara</p></div></div>
        <div className="table-scroll"><table className="admin-enrollment-table">
          <thead><tr><th>Pedagogu</th><th>Lënda</th><th>Semestri</th><th>Viti akademik</th><th>Veprime</th></tr></thead>
          <tbody>{assignments.map(item=><tr key={item.id}>
            <td><b>{item.professor_name}</b></td><td>{item.course_code} · {item.course_name}</td>
            <td>Semestri {item.semester_number}</td><td>{item.academic_year}</td>
            <td><button type="button" className="row-action-button danger" disabled={busy} onClick={()=>removeItem("/planning/assignments/"+item.id,"Të fshihet caktimi i pedagogut?","Caktimi u fshi.")}><Trash2 size={13}/> Fshi</button></td>
          </tr>)}
          {!assignments.length && <tr><td colSpan="5" className="empty-cell">Nuk ka ende caktime pedagogësh.</td></tr>}</tbody>
        </table></div>
      </article>
    </>}

    {view === "Orari Mësimor" && <>
      {canManage && <article className="panel planning-panel">
        <div className="panel-title"><CalendarDays/><div><h3>Shto orar mësimor</h3><p>Orari lidhet me një caktim ekzistues pedagog–lëndë–semesër.</p></div></div>
        <form className="planning-form planning-form-grid" onSubmit={createSchedule}>
          <Field label="Lënda dhe pedagogu">
            <select required value={scheduleForm.assignment_id} onChange={e=>setScheduleForm(v=>({ ...v, assignment_id:e.target.value }))}>
              <option value="">{assignments.length ? "Zgjidh caktimin" : "Nuk ka caktime. Krijo fillimisht te Caktimet."}</option>
              {assignmentForSelect.map(item=><option key={item.id} value={item.id}>{item.course_code} · {item.course_name} — {item.professor_name} · {item.academic_year}/S{item.semester_number}</option>)}
            </select>
          </Field>
          <Field label="Dita">
            <select value={scheduleForm.day_of_week} onChange={e=>setScheduleForm(v=>({ ...v, day_of_week:e.target.value }))}>
              {DAYS.map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Lloji i orës">
            <select value={scheduleForm.session_type} onChange={e=>setScheduleForm(v=>({ ...v, session_type:e.target.value }))}>
              {SESSION_TYPES.map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Ora e fillimit"><input type="time" required value={scheduleForm.start_time} onChange={e=>setScheduleForm(v=>({ ...v, start_time:e.target.value }))}/></Field>
          <Field label="Ora e përfundimit"><input type="time" required value={scheduleForm.end_time} onChange={e=>setScheduleForm(v=>({ ...v, end_time:e.target.value }))}/></Field>
          <Field label="Salla"><input required maxLength="100" value={scheduleForm.room} onChange={e=>setScheduleForm(v=>({ ...v, room:e.target.value }))} placeholder="p.sh. Salla 204"/></Field>
          <div className="planning-form-action"><button className="primary-action" type="submit" disabled={busy || !scheduleForm.assignment_id}><Plus size={16}/> Shto në orar</button></div>
        </form>
      </article>}
      <article className="panel planning-panel">
        <div className="panel-title"><CalendarDays/><div><h3>Orari javor</h3><p>{schedule.length} sesione mësimore</p></div></div>
        <div className="table-scroll"><table className="admin-enrollment-table">
          <thead><tr><th>Dita</th><th>Ora</th><th>Lënda</th><th>Pedagogu</th><th>Salla</th><th>Lloji</th><th>Semestri</th>{canManage && <th>Veprime</th>}</tr></thead>
          <tbody>{schedule.map(item=><tr key={item.id}>
            <td><b>{DAYS.find(([value])=>value===item.day_of_week)?.[1] || item.day_of_week}</b></td>
            <td>{formatTime(item.start_time)}–{formatTime(item.end_time)}</td>
            <td>{item.course_code} · {item.course_name}</td><td>{item.professor_name}</td><td><MapPin size={13}/> {item.room}</td>
            <td>{SESSION_TYPES.find(([value])=>value===item.session_type)?.[1] || item.session_type}</td>
            <td>{item.academic_year} · S{item.semester_number}</td>
            {canManage && <td><button type="button" className="row-action-button danger" disabled={busy} onClick={()=>removeItem("/planning/schedule/"+item.id,"Të hiqet ky orar mësimor?","Orari u hoq.")}><Trash2 size={13}/> Hiq</button></td>}
          </tr>)}
          {!schedule.length && <tr><td colSpan={canManage?8:7} className="empty-cell">Nuk ka orar të publikuar për periudhën e regjistrimeve të tua.</td></tr>}</tbody>
        </table></div>
      </article>
    </>}

    {view === "Provimet" && <>
      {canCreateExam && <article className="panel planning-panel">
        <div className="panel-title"><ClipboardList/><div><h3>{editingExamId ? "Përditëso provim" : "Regjistro provim"}</h3><p>{isProfessor ? "Provimi ruhet si draft dhe dërgohet për publikim." : "Krijo një provim si draft; publikoje pasi të jetë verifikuar."}</p></div></div>
        <form className="planning-form planning-form-grid" onSubmit={createExam}>
          <Field label="Lënda dhe pedagogu">
            <select required disabled={Boolean(editingExamId)} value={examForm.assignment_id} onChange={e=>setExamForm(v=>({ ...v, assignment_id:e.target.value }))}>
              <option value="">{assignments.length ? "Zgjidh caktimin" : "Nuk ka caktime. Krijo fillimisht te Caktimet."}</option>
              {assignmentForSelect.map(item=><option key={item.id} value={item.id}>{item.course_code} · {item.course_name} — {item.professor_name} · {item.academic_year}/S{item.semester_number}</option>)}
            </select>
          </Field>
          <Field label="Lloji i provimit">
            <select value={examForm.exam_type} onChange={e=>setExamForm(v=>({ ...v, exam_type:e.target.value }))}>
              {EXAM_TYPES.map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Data"><input type="date" required min={todayISO()} value={examForm.exam_date} onChange={e=>setExamForm(v=>({ ...v, exam_date:e.target.value }))}/></Field>
          <Field label="Ora e fillimit"><input type="time" required value={examForm.start_time} onChange={e=>setExamForm(v=>({ ...v, start_time:e.target.value }))}/></Field>
          <Field label="Ora e përfundimit"><input type="time" required value={examForm.end_time} onChange={e=>setExamForm(v=>({ ...v, end_time:e.target.value }))}/></Field>
          <Field label="Salla"><input required maxLength="100" value={examForm.room} onChange={e=>setExamForm(v=>({ ...v, room:e.target.value }))} placeholder="p.sh. Amfiteatri 1"/></Field>
          <Field label="Shënime (opsionale)"><input maxLength="1000" value={examForm.notes} onChange={e=>setExamForm(v=>({ ...v, notes:e.target.value }))} placeholder="Informacion shtesë"/></Field>
          <div className="planning-form-action">
            {editingExamId && <button type="button" className="secondary-action" onClick={()=>{setEditingExamId(null);setExamForm({assignment_id:"",exam_type:"FINAL",exam_date:todayISO(),start_time:"09:00",end_time:"11:00",room:"",notes:""});}} disabled={busy}>Anulo editimin</button>}
            <button className="primary-action" type="submit" disabled={busy || !examForm.assignment_id}><Plus size={16}/> {editingExamId?"Ruaj ndryshimet":"Ruaj provimin"}</button>
          </div>
        </form>
      </article>}
      <article className="panel planning-panel">
        <div className="panel-title"><ClipboardList/><div><h3>Kalendari i provimeve</h3><p>{exams.length} provime të disponueshme</p></div></div>
        <div className="table-scroll"><table className="admin-enrollment-table">
          <thead><tr><th>Data</th><th>Ora</th><th>Lënda</th><th>Pedagogu</th><th>Salla</th><th>Lloji</th><th>Statusi</th>{(canManage || isProfessor) && <th>Veprime</th>}</tr></thead>
          <tbody>{exams.map(item=><tr key={item.id}>
            <td><b>{formatDate(item.exam_date)}</b></td>
            <td>{formatTime(item.start_time)}–{formatTime(item.end_time)}</td>
            <td>{item.course_code} · {item.course_name}</td><td>{item.professor_name}</td><td>{item.room}</td>
            <td>{EXAM_TYPES.find(([value])=>value===item.exam_type)?.[1] || item.exam_type}</td>
            <td><span className={"status-pill " + (item.status==="PUBLISHED" ? "passed" : item.status==="CANCELLED" ? "failed" : "pending")}>{item.status==="PUBLISHED"?"Publikuar":item.status==="CANCELLED"?"Anuluar":"Draft"}</span></td>
            {(canManage || isProfessor) && <td className="planning-actions">
              {item.status==="DRAFT" && <button type="button" className="row-action-button" disabled={busy} onClick={()=>editExam(item)}>Modifiko</button>}
              {canManage && item.status==="DRAFT" && <button type="button" className="row-action-button" disabled={busy} onClick={()=>changeExamStatus(item.id,"PUBLISHED")}>Publiko</button>}
              {canManage && item.status!=="CANCELLED" && <button type="button" className="row-action-button danger" disabled={busy} onClick={()=>changeExamStatus(item.id,"CANCELLED")}>Anulo</button>}
            </td>}
          </tr>)}
          {!exams.length && <tr><td colSpan={(canManage || isProfessor)?8:7} className="empty-cell">{isStudent ? "Nuk ka provime të publikuara për lëndët ku je regjistruar." : "Nuk ka ende provime për t'u shfaqur."}</td></tr>}</tbody>
        </table></div>
      </article>
    </>}

    <p className="planning-footnote">
      {isStudent
        ? "Shfaqen vetëm oraret dhe provimet që lidhen me regjistrimet e tua aktive."
        : isProfessor
          ? "Mund të shohësh vetëm lëndët e caktuara për ty. Provimet që krijon ruhen si draft."
          : "Të dhënat kufizohen sipas departamentit dhe rolit të përdoruesit. Konfliktet e orarit kontrollohen para ruajtjes."}
    </p>
  </section>;
}
