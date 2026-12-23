import React, { useCallback, useEffect, useMemo, useState } from "react";
import AcademicPlanning from "./components/AcademicPlanning";
import AcademicHistory from "./pages/AcademicHistory/AcademicHistory";
import MyAcademicHistory from "./pages/AcademicHistory/MyAcademicHistory";
import StudentDocuments from "./pages/StudentDocuments/StudentDocuments";
import ActionIconButton from "./components/ActionIconButton";
import { translate } from "./i18n";
import {
  Activity, Bell, BookOpen, CalendarDays, ChartNoAxesCombined, ChevronDown, Clock3, CheckCircle2, FileText,
  CircleUserRound, ClipboardList, GraduationCap, LayoutDashboard, LogOut, Camera, Download,
  Settings, Star, Target, TrendingUp, LockKeyhole, Mail, RefreshCw,
  Palette, Globe2, Monitor, ShieldCheck
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from "recharts";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";
const nav = [
  ["Dashboard", LayoutDashboard], ["Notat e Mia", BookOpen], ["Historiku im Akademik", GraduationCap], ["Dokumentet e Mia", FileText],
  ["Orari Mësimor", CalendarDays], ["Provimet", ClipboardList],
  ["Profili Im", CircleUserRound], ["Analiza Akademike", ChartNoAxesCombined]
];
const gradeColors = ["#3478d4", "#76a9ed", "#31a879", "#e7a34b", "#9879d5", "#e47777", "#78909c"];
const profileAvatars = [
  { key: "blue", label: "Blu", emoji: "🎓", color: "#28558A" },
  { key: "violet", label: "Vjollcë", emoji: "🦉", color: "#6546A5" },
  { key: "teal", label: "Jeshile", emoji: "🌿", color: "#167C75" },
  { key: "amber", label: "Ari", emoji: "📚", color: "#9A681C" },
  { key: "rose", label: "Rozë", emoji: "🌸", color: "#A64F75" },
  { key: "slate", label: "Gri", emoji: "💡", color: "#52677F" },
  { key: "scholar", label: "Studiues", emoji: "🧑‍🎓", color: "#315A83" },
  { key: "reader", label: "Lexues", emoji: "📖", color: "#426B61" },
  { key: "analyst", label: "Analist", emoji: "📊", color: "#405C9B" },
  { key: "graduate", label: "Diplomuar", emoji: "🏅", color: "#87652F" }
];

async function apiRequest(path, token, options = {}) {
  const requestUrl = API_BASE + path;
  let response;

  try {
    response = await fetch(requestUrl, {
      ...options,
      headers: {
        ...(options.headers || {}),
        ...(token ? { Authorization: "Bearer " + token } : {})
      }
    });
  } catch (error) {
    const method = (options.method || "GET").toUpperCase();
    const reason = error?.message || "Gabim i panjohur i rrjetit.";
    throw new Error(
      "Gabim lidhjeje te " + method + " " + path +
      " (" + requestUrl + "). " + reason +
      " Kontrollo API URL, serverin dhe CORS."
    );
  }

  if (!response.ok) {
    let message = "Kërkesa dështoi (" + response.status + ").";
    try {
      const body = await response.json();
      message = body.detail || message;
    } catch {}
    throw new Error(
      (options.method || "GET").toUpperCase() + " " + path +
      " [HTTP " + response.status + "]: " + message
    );
  }
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") || "";
  return contentType.includes("application/json") ? response.json() : null;
}

async function fetchAllStudentGrades(token) {
  const pageSize = 100;
  const allGrades = [];
  let skip = 0;

  while (true) {
    const page = await apiRequest("/grades?skip=" + skip + "&limit=" + pageSize, token);
    const rows = Array.isArray(page) ? page : [];
    allGrades.push(...rows);

    if (rows.length < pageSize) break;
    skip += pageSize;
  }

  return allGrades;
}

function Metric({ icon: Icon, label, value, detail, tone }) {
  return <article className="metric-card">
    <div className={"metric-icon " + tone}><Icon size={21} /></div>
    <div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
  </article>;
}

function Login({ onLogin, onMfaSetup, onMfaVerify, onAuthenticated, busy, error, language = "sq" }) {
  const t = value => translate(value, language);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState("credentials");
  const [mfaTicket, setMfaTicket] = useState("");
  const [mfaSetup, setMfaSetup] = useState(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [localError, setLocalError] = useState("");
  const [pendingAuthentication, setPendingAuthentication] = useState(null);

  async function submitCredentials(event) {
    event.preventDefault();
    setLocalError("");
    try {
      const result = await onLogin(email, password);
      setPassword("");
      if (result?.access_token) {
        onAuthenticated(result);
        return;
      }
      if (!result?.mfa_ticket) throw new Error(t("Përgjigjja e autentifikimit nuk është e plotë."));
      setMfaTicket(result.mfa_ticket);
      if (result.mfa_setup_required) {
        const setup = await onMfaSetup(result.mfa_ticket);
        setMfaSetup(setup);
        setStep("setup");
      } else if (result.mfa_required) {
        setStep("verify");
      } else {
        throw new Error(t("Nuk u konfirmua mënyra e autentifikimit."));
      }
    } catch (err) {
      setLocalError(err.message || t("Hyrja nuk u krye."));
    }
  }

  async function submitMfa(event) {
    event.preventDefault();
    setLocalError("");
    try {
      const result = await onMfaVerify(mfaTicket, verificationCode.trim());
      if (result?.recovery_codes?.length) {
        setPendingAuthentication(result);
        setStep("recovery");
      } else {
        onAuthenticated(result);
      }
    } catch (err) {
      setLocalError(err.message || t("Kodi nuk u verifikua."));
    }
  }

  function returnToCredentials() {
    setStep("credentials");
    setMfaTicket("");
    setMfaSetup(null);
    setVerificationCode("");
    setPendingAuthentication(null);
    setLocalError("");
  }

  return <main className="login-page">
    <section className="login-card">
      <div className="login-brand"><div className="brand-logo"><GraduationCap size={29} /></div><div><b>APAS</b><small>Academic Performance Analytics System</small></div></div>

      {step === "credentials" && <>
        <div className="login-heading"><span className="eyebrow">{t("MIRË SE ERDHËT")}</span><h1>{t("Hyr në llogarinë tënde")}</h1><p>{t("Menaxho dhe ndiq performancën tënde akademike.")}</p></div>
        <form onSubmit={submitCredentials} className="login-form">
          <label htmlFor="email">{t("Email")}</label>
          <div className="login-input"><Mail size={17}/><input id="email" type="email" autoComplete="username" placeholder="email@universiteti.edu.al" value={email} onChange={e=>setEmail(e.target.value)} required /></div>
          <label htmlFor="password">{t("Fjalëkalimi")}</label>
          <div className="login-input"><LockKeyhole size={17}/><input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder={t("Shkruaj fjalëkalimin")} value={password} onChange={e=>setPassword(e.target.value)} required/><button type="button" className="password-toggle" onClick={()=>setShowPassword(v=>!v)}>{showPassword ? t("Fshih") : t("Shfaq")}</button></div>
          {(localError || error) && <div className="login-error" role="alert">{localError || error}</div>}
          <button className="login-submit" type="submit" disabled={busy}>{busy ? t("Duke u lidhur...") : t("Hyr në sistem")}</button>
        </form>
      </>}

      {(step === "setup" || step === "verify") && <>
        <div className="login-heading">
          <span className="eyebrow"><ShieldCheck size={14}/> {t("VERIFIKIM I SIGURISË")}</span>
          <h1>{step === "setup" ? t("Aktivizo autentifikimin me dy faktorë") : t("Konfirmo hyrjen")}</h1>
          <p>{step === "setup" ? t("Llogaria jote kërkon një faktor të dytë. Lidhe një aplikacion autentifikimi përpara se të vazhdosh.") : t("Hap aplikacionin tënd të autentifikimit dhe shkruaj kodin aktual.")}</p>
        </div>
        {step === "setup" && mfaSetup && <div className="login-mfa-setup">
          <div className="login-mfa-qr"><img src={mfaSetup.qr_code_data_uri} alt={t("Kodi QR për konfigurimin e autentifikimit")} /></div>
          <p>{t("Skano kodin QR me aplikacionin tënd të autentifikimit.")}</p>
          <label>{t("Çelësi manual")}</label>
          <code className="login-mfa-secret">{mfaSetup.manual_secret}</code>
          <small>{t("Ruaje këtë çelës në vend të sigurt. Mos e ndaj me askënd.")}</small>
        </div>}
        <form onSubmit={submitMfa} className="login-form">
          <label htmlFor="mfa-code">{t("Kodi 6-shifror ose kodi i rikuperimit")}</label>
          <div className="login-input"><ShieldCheck size={17}/><input id="mfa-code" type="text" inputMode="text" autoComplete="one-time-code" autoFocus maxLength={32} placeholder="000000" value={verificationCode} onChange={e=>setVerificationCode(e.target.value)} required /></div>
          {(localError || error) && <div className="login-error" role="alert">{localError || error}</div>}
          <button className="login-submit" type="submit" disabled={busy || verificationCode.trim().length < 6}>{busy ? t("Duke verifikuar...") : t("Verifiko dhe vazhdo")}</button>
          <button type="button" className="login-back-button" onClick={returnToCredentials} disabled={busy}>{t("Kthehu te hyrja")}</button>
        </form>
      </>}

      {step === "recovery" && pendingAuthentication && <>
        <div className="login-heading">
          <span className="eyebrow"><ShieldCheck size={14}/> {t("AUTENTIFIKIMI U AKTIVIZUA")}</span>
          <h1>{t("Kodet e rikuperimit")}</h1>
          <p>{t("Këto kode shfaqen vetëm një herë. Ruaji në një vend të sigurt, të ndarë nga pajisja jote.")}</p>
        </div>
        <div className="login-recovery-grid">
          {pendingAuthentication.recovery_codes.map(code=><code key={code}>{code}</code>)}
        </div>
        <div className="login-mfa-note">{t("Çdo kod mund të përdoret vetëm një herë në rast se nuk ke qasje te aplikacioni i autentifikimit.")}</div>
        <button className="login-submit" type="button" onClick={()=>onAuthenticated(pendingAuthentication)}>{t("I ruajta kodet – vazhdo në APAS")}</button>
      </>}

      <p className="login-foot">{t("Të dhënat e hyrjes verifikohen në mënyrë të sigurt nga APAS API.")}</p>
    </section>
  </main>;
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem("apas_access_token") || "");
  const [theme, setTheme] = useState(() => localStorage.getItem("apas_theme") === "light" ? "light" : "dark");
  const [language, setLanguage] = useState(() => localStorage.getItem("apas_language") === "en" ? "en" : "sq");
  const [user, setUser] = useState(null);
  const [summary, setSummary] = useState(null);
  const [programProgress, setProgramProgress] = useState(null);
  const [showAllProgramCourses, setShowAllProgramCourses] = useState(false);
  const [performance, setPerformance] = useState([]);
  const [grades, setGrades] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [upcomingExams, setUpcomingExams] = useState([]);
  const [studentProfile, setStudentProfile] = useState(null);
  const [accountProfile, setAccountProfile] = useState(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState("");
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [professorAssignments, setProfessorAssignments] = useState([]);
  const [directorDashboard, setDirectorDashboard] = useState(null);
  const [directorFilters, setDirectorFilters] = useState({ academic_year_id: "all", semester_id: "all", program_id: "all" });
  const [professorCourseFilter, setProfessorCourseFilter] = useState("all");
  const [gradeForm, setGradeForm] = useState({ enrollment_id: "", value: "10", grade_id: null });
  const [adminEnrollments, setAdminEnrollments] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminStudents, setAdminStudents] = useState([]);
  const [adminProfessors, setAdminProfessors] = useState([]);
  const [adminDirectors, setAdminDirectors] = useState([]);
  const [adminCourses, setAdminCourses] = useState([]);
  const [adminSemesters, setAdminSemesters] = useState([]);
  const [adminPrograms, setAdminPrograms] = useState([]);
  const [adminDepartments, setAdminDepartments] = useState([]);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [provisionedCredential, setProvisionedCredential] = useState(null);
  const [studentImportFile, setStudentImportFile] = useState(null);
  const [studentImportAccounts, setStudentImportAccounts] = useState([]);
  const [firstPassword, setFirstPassword] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [firstPasswordBusy, setFirstPasswordBusy] = useState(false);
  const [firstPasswordError, setFirstPasswordError] = useState("");
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({ full_name: "", email: "", password: "", role_name: "Student", program_id: "", department_id: "", student_number: "", enrollment_year: "2026" });
  const [adminSearch, setAdminSearch] = useState("");
  const [adminSemester, setAdminSemester] = useState("all");
  const [adminProgram, setAdminProgram] = useState("all");
  const [enrollmentModal, setEnrollmentModal] = useState(null);
  const [deleteEnrollment, setDeleteEnrollment] = useState(null);
  const [enrollmentForm, setEnrollmentForm] = useState({ student_id: "", course_id: "", semester_id: "" });
  const [enrollmentBusy, setEnrollmentBusy] = useState(false);
  const [enrollmentMessage, setEnrollmentMessage] = useState("");
  const [enrollmentError, setEnrollmentError] = useState("");
  const [activePage, setActivePage] = useState(() => sessionStorage.getItem("apas_active_page") || "Dashboard");
  const [semesterFilter, setSemesterFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState("");
  const [dataError, setDataError] = useState("");
  const [sessions, setSessions] = useState([]);
  const [sessionsBusy, setSessionsBusy] = useState(false);
  const [sessionsError, setSessionsError] = useState("");
  const [revokingSessionId, setRevokingSessionId] = useState("");
  const [securityEvents, setSecurityEvents] = useState([]);
  const [securityEventsBusy, setSecurityEventsBusy] = useState(false);
  const [securityEventsError, setSecurityEventsError] = useState("");
  const [securityEventFilter, setSecurityEventFilter] = useState("all");
  const [securityResultFilter, setSecurityResultFilter] = useState("all");
  const [securitySearch, setSecuritySearch] = useState("");
  const [mfaStatus, setMfaStatus] = useState(null);
  const [mfaStatusBusy, setMfaStatusBusy] = useState(false);
  const [mfaActionBusy, setMfaActionBusy] = useState(false);
  const [mfaError, setMfaError] = useState("");
  const [mfaMessage, setMfaMessage] = useState("");
  const [mfaSetup, setMfaSetup] = useState(null);
  const [mfaPassword, setMfaPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaRecoveryCodes, setMfaRecoveryCodes] = useState([]);
  const [mfaMode, setMfaMode] = useState("idle");
  const [announcements, setAnnouncements] = useState([]);
  const [announcementCourses, setAnnouncementCourses] = useState([]);
  const [announcementBusy, setAnnouncementBusy] = useState(false);
  const [announcementError, setAnnouncementError] = useState("");
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [announcementForm, setAnnouncementForm] = useState({ title: "", body: "", course_id: "", priority: "NORMAL" });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("apas_theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language === "en" ? "en" : "sq";
    localStorage.setItem("apas_language", language);
  }, [language]);

  const refreshSessions = useCallback(async (activeToken = token) => {
    if (!activeToken) return;
    setSessionsBusy(true);
    setSessionsError("");
    try {
      const result = await apiRequest("/auth/sessions", activeToken);
      setSessions(Array.isArray(result) ? result : []);
    } catch (err) {
      setSessionsError(err.message || "Sesionet nuk u ngarkuan.");
    } finally {
      setSessionsBusy(false);
    }
  }, [token]);

  const revokeSession = useCallback(async (sessionId) => {
    if (!token || !sessionId) return;
    setRevokingSessionId(sessionId);
    setSessionsError("");
    try {
      await apiRequest("/auth/sessions/" + encodeURIComponent(sessionId), token, { method: "DELETE" });
      await refreshSessions(token);
    } catch (err) {
      setSessionsError(err.message || "Sesioni nuk u revokua.");
    } finally {
      setRevokingSessionId("");
    }
  }, [token, refreshSessions]);

  useEffect(() => {
    if (token && activePage === "Cilësimet") refreshSessions(token);
  }, [token, activePage, refreshSessions]);

  const refreshMfaStatus = useCallback(async (activeToken = token) => {
    if (!activeToken) return;
    setMfaStatusBusy(true);
    setMfaError("");
    try {
      const result = await apiRequest("/auth/mfa/status", activeToken);
      setMfaStatus(result);
    } catch (err) {
      setMfaError(err.message || "Statusi i autentifikimit me dy faktorë nuk u ngarkua.");
    } finally {
      setMfaStatusBusy(false);
    }
  }, [token]);

  useEffect(() => {
    const roleName = typeof user?.role === "string" ? user.role : user?.role?.name;
    if (token && activePage === "Cilësimet" && ["Student", "Professor"].includes(roleName)) {
      refreshMfaStatus(token);
    }
  }, [token, activePage, user, refreshMfaStatus]);

  const refreshSecurityEvents = useCallback(async (activeToken = token) => {
    if (!activeToken) return;
    setSecurityEventsBusy(true);
    setSecurityEventsError("");
    try {
      const result = await apiRequest("/auth/audit-events?limit=100", activeToken);
      setSecurityEvents(Array.isArray(result) ? result : []);
    } catch (err) {
      setSecurityEventsError(err.message || "Regjistrat e sigurisë nuk u ngarkuan.");
    } finally {
      setSecurityEventsBusy(false);
    }
  }, [token]);

  useEffect(() => {
    if (token && activePage === "Monitorimi i Sigurisë") refreshSecurityEvents(token);
  }, [token, activePage, refreshSecurityEvents]);

  const logout = useCallback(() => {
    const activeToken = token || sessionStorage.getItem("apas_access_token");

    // Revoke on the server in the background, but never wait before clearing
    // local credentials and private UI state (especially after a 401 response).
    if (activeToken) {
      void apiRequest("/auth/logout", activeToken, { method: "POST" }).catch(() => {});
    }

    sessionStorage.removeItem("apas_access_token");
    sessionStorage.removeItem("apas_active_page");
    setToken("");
    setUser(null);
    setSummary(null);
    setPerformance([]);
    setGrades([]);
    setEnrollments([]);
    setStudentProfile(null);
    setAccountProfile(null);
    setProfessorAssignments([]);
    setDirectorDashboard(null);
    setAnnouncements([]);
    setAnnouncementCourses([]);
    setAnnouncementForm({ title: "", body: "", course_id: "", priority: "NORMAL" });
    setAnnouncementError("");
    setAnnouncementMessage("");
    setProfessorCourseFilter("all");
    setGradeForm({ enrollment_id: "", value: "10", grade_id: null });
    setAdminEnrollments([]);
    setAdminUsers([]);
    setAdminStudents([]);
    setAdminProfessors([]);
    setAdminDirectors([]);
    setAdminCourses([]);
    setAdminSemesters([]);
    setAdminPrograms([]);
    setAdminDepartments([]);
    setUserModalOpen(false);
    setEditingUser(null);
    setActivePage("Dashboard");
    setError("");
    setDataError("");
    setSessions([]);
    setSessionsError("");
    setSecurityEvents([]);
    setSecurityEventsError("");
    setSecuritySearch("");
    setSecurityEventFilter("all");
    setSecurityResultFilter("all");
    setMfaStatus(null);
    setMfaStatusBusy(false);
    setMfaActionBusy(false);
    setMfaError("");
    setMfaMessage("");
    setMfaSetup(null);
    setMfaPassword("");
    setMfaCode("");
    setMfaRecoveryCodes([]);
    setMfaMode("idle");
  }, [token]);

  const loadDashboard = useCallback(async (activeToken) => {
    setLoadingData(true);
    setDataError("");
    try {
      const me = await apiRequest("/auth/me", activeToken);
      setUser(me);
      if (me.must_change_password) return;
      const accountData = await apiRequest("/users/me/profile", activeToken);
      setAccountProfile(accountData);
      const roleName = typeof me.role === "string" ? me.role : me.role?.name;
      if (roleName === "Administrator") {
        const savedPage = sessionStorage.getItem("apas_active_page");
        setActivePage(["Regjistrimet", "Historiku Akademik", "Dokumentet e Studentëve", "Përdoruesit", "Caktimet", "Orari Mësimor", "Provimet", "Profili Im", "Cilësimet", "Monitorimi i Sigurisë"].includes(savedPage) ? savedPage : "Regjistrimet");
        const [allEnrollments, students, courses, semesters, users, programs, departments, professors, directors] = await Promise.all([
          apiRequest("/enrollments?limit=100", activeToken),
          apiRequest("/students?limit=100", activeToken),
          apiRequest("/courses", activeToken),
          apiRequest("/semesters", activeToken),
          apiRequest("/users?limit=100", activeToken),
          apiRequest("/programs", activeToken),
          apiRequest("/departments", activeToken),
          apiRequest("/professors?limit=100", activeToken),
          apiRequest("/academic-directors?limit=100", activeToken)
        ]);
        setAdminEnrollments(allEnrollments || []);
        setAdminUsers(users || []);
        setAdminStudents(students || []);
        setAdminCourses(courses || []);
        setAdminSemesters(semesters || []);
        setAdminPrograms(programs || []);
        setAdminDepartments(departments || []);
        setAdminProfessors(professors || []);
        setAdminDirectors(directors || []);
        setSummary(null);
        setPerformance([]);
        setGrades([]);
        setEnrollments([]);
        setStudentProfile(null);
      } else if (roleName === "Student") {
        const savedPage = sessionStorage.getItem("apas_active_page");
        setActivePage(["Dashboard", "Notat e Mia", "Historiku im Akademik", "Dokumentet e Mia", "Orari Mësimor", "Provimet", "Profili Im", "Analiza Akademike", "Cilësimet"].includes(savedPage) ? savedPage : "Dashboard");
        const now = new Date();
        const fromDate = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
        const [academicSummary, progressData, semesterData, gradeData, enrollmentData, profileData, examData] = await Promise.all([
          apiRequest("/students/me/academic-summary", activeToken),
          apiRequest("/students/me/progress", activeToken),
          apiRequest("/students/me/semester-performance", activeToken),
          fetchAllStudentGrades(activeToken),
          apiRequest("/students/me/enrollments", activeToken),
          apiRequest("/students/me/profile", activeToken),
          apiRequest("/planning/exams?from_date=" + fromDate, activeToken).catch(() => [])
        ]);
        setSummary(academicSummary);
        setProgramProgress(progressData);
        setPerformance(semesterData.semesters || []);
        setGrades(gradeData || []);
        setEnrollments(enrollmentData.enrollments || []);
        setStudentProfile(profileData);
        setUpcomingExams(Array.isArray(examData) ? examData : []);
      } else if (roleName === "Professor") {
        const savedPage = sessionStorage.getItem("apas_active_page");
        setActivePage(["Lëndët e Mia", "Orari Mësimor", "Provimet", "Profili Im", "Cilësimet"].includes(savedPage) ? savedPage : "Lëndët e Mia");
        const assignments = await apiRequest("/grades/professors/me/assignments", activeToken);
        setProfessorAssignments(assignments || []);
        setSummary(null);
        setPerformance([]);
        setGrades([]);
        setEnrollments([]);
        setStudentProfile(null);
      } else if (roleName === "AcademicDirector") {
        const savedPage = sessionStorage.getItem("apas_active_page");
        setActivePage(["Analiza Departamentale", "Historiku Akademik", "Caktimet", "Orari Mësimor", "Provimet", "Profili Im", "Cilësimet"].includes(savedPage) ? savedPage : "Analiza Departamentale");
        const dashboard = await apiRequest("/academic-director/dashboard", activeToken);
        setDirectorDashboard(dashboard);
        setDirectorFilters({ academic_year_id: "all", semester_id: "all", program_id: "all" });
        setSummary(null);
        setPerformance([]);
        setGrades([]);
        setEnrollments([]);
        setStudentProfile(null);
        setProfessorAssignments([]);
      } else {
        setSummary(null);
        setPerformance([]);
        setGrades([]);
        setEnrollments([]);
        setStudentProfile(null);
      }
    } catch (err) {
      if (/401|unauthorized|token/i.test(err.message)) logout();
      setDataError(err.message || "Nuk u arrit marrja e të dhënave.");
    } finally {
      setLoadingData(false);
    }
  }, [logout]);

  useEffect(() => {
    if (token) loadDashboard(token);
  }, [token, loadDashboard]);

  useEffect(() => {
    if (token && activePage) sessionStorage.setItem("apas_active_page", activePage);
  }, [token, activePage]);

  const loadAnnouncements = useCallback(async () => {
    setAnnouncementBusy(true);
    setAnnouncementError("");
    try {
      const items = await apiRequest("/announcements", token);
      setAnnouncements(items || []);
    } catch (err) {
      setAnnouncementError(err.message || "Nuk u ngarkuan njoftimet.");
    } finally {
      setAnnouncementBusy(false);
    }
  }, [token]);

  const loadAnnouncementCourses = useCallback(async () => {
    try {
      const items = await apiRequest("/announcements/options/courses", token);
      const availableCourses = items || [];
      setAnnouncementCourses(availableCourses);

      const roleName = typeof user?.role === "string" ? user.role : user?.role?.name;
      if (roleName === "Professor" && availableCourses.length) {
        setAnnouncementForm(current => ({
          ...current,
          course_id: availableCourses.some(item => String(item.id) === current.course_id)
            ? current.course_id
            : String(availableCourses[0].id)
        }));
      }
    } catch (err) {
      setAnnouncementCourses([]);
      setAnnouncementError(err.message || "Nuk u ngarkuan lëndët për njoftim.");
    }
  }, [token, user]);

  useEffect(() => {
    if (!token || activePage !== "Njoftimet") return;

    loadAnnouncements();

    const roleName = typeof user?.role === "string" ? user.role : user?.role?.name;
    if (["Professor", "Administrator", "AcademicDirector"].includes(roleName)) {
      loadAnnouncementCourses();
    } else {
      setAnnouncementCourses([]);
    }
  }, [token, activePage, user, loadAnnouncements, loadAnnouncementCourses]);


  async function publishAnnouncement(event) {
    event.preventDefault();
    setAnnouncementBusy(true);
    setAnnouncementError("");
    setAnnouncementMessage("");
    try {
      await apiRequest("/announcements", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: announcementForm.title,
          body: announcementForm.body,
          course_id: announcementForm.course_id ? Number(announcementForm.course_id) : null,
          priority: announcementForm.priority
        })
      });
      setAnnouncementForm({ title: "", body: "", course_id: "", priority: "NORMAL" });
      setAnnouncementMessage("Njoftimi u publikua me sukses.");
      await loadAnnouncements();
    } catch (err) {
      setAnnouncementError(err.message || "Njoftimi nuk u publikua.");
    } finally {
      setAnnouncementBusy(false);
    }
  }

  async function saveStudentAvatar(avatarKey) {
    setAvatarBusy(true);
    setDataError("");
    try {
      await apiRequest("/users/me/profile/avatar", token, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar_key: avatarKey })
      });
      setAccountProfile(current => current ? { ...current, profile_avatar_key: avatarKey } : current);
      setStudentProfile(current => current ? { ...current, profile_avatar_key: avatarKey } : current);
      setAvatarPickerOpen(false);
      setProfilePhotoPreview("");
    } catch (err) {
      setDataError(err.message || "Avatari nuk u ruajt.");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function beginOptionalMfaSetup(event) {
    event.preventDefault();
    setMfaActionBusy(true);
    setMfaError("");
    setMfaMessage("");
    try {
      const result = await apiRequest("/auth/mfa/optional/setup", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: mfaPassword })
      });
      setMfaSetup(result);
      setMfaPassword("");
      setMfaCode("");
      setMfaMode("enable");
      setMfaMessage("Konfigurimi u përgatit. Skano kodin QR dhe verifiko kodin aktual për ta aktivizuar MFA-në.");
    } catch (err) {
      setMfaError(err.message || "Konfigurimi MFA nuk u përgatit.");
    } finally {
      setMfaPassword("");
      setMfaActionBusy(false);
    }
  }

  async function enableOptionalMfa(event) {
    event.preventDefault();
    setMfaActionBusy(true);
    setMfaError("");
    setMfaMessage("");
    try {
      const result = await apiRequest("/auth/mfa/optional/enable", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: mfaPassword, code: mfaCode.trim() })
      });
      setMfaStatus(current => ({
        ...(current || {}),
        enabled: true,
        recovery_codes_remaining: result.recovery_codes?.length || 0
      }));
      setMfaRecoveryCodes(Array.isArray(result.recovery_codes) ? result.recovery_codes : []);
      setMfaPassword("");
      setMfaCode("");
      setMfaMode("recovery");
      setMfaSetup(null);
      setMfaMessage("Autentifikimi me dy faktorë u aktivizua.");
    } catch (err) {
      setMfaError(err.message || "MFA nuk u aktivizua. Kontrollo fjalëkalimin dhe kodin.");
    } finally {
      setMfaPassword("");
      setMfaActionBusy(false);
    }
  }

  async function disableOptionalMfa(event) {
    event.preventDefault();
    setMfaActionBusy(true);
    setMfaError("");
    setMfaMessage("");
    try {
      await apiRequest("/auth/mfa/optional/disable", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: mfaPassword, code: mfaCode.trim() })
      });
      setMfaStatus(current => ({
        ...(current || {}),
        enabled: false,
        recovery_codes_remaining: 0
      }));
      setMfaPassword("");
      setMfaCode("");
      setMfaSetup(null);
      setMfaRecoveryCodes([]);
      setMfaMode("idle");
      setMfaMessage("MFA u çaktivizua për këtë llogari.");
    } catch (err) {
      setMfaError(err.message || "MFA nuk u çaktivizua. Kontrollo të dhënat e verifikimit.");
    } finally {
      setMfaPassword("");
      setMfaActionBusy(false);
    }
  }

  async function handleLogin(email, password) {
    setBusy(true);
    setError("");
    try {
      const form = new URLSearchParams();
      form.set("username", email);
      form.set("password", password);
      const response = await fetch(API_BASE + "/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString()
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Email ose fjalëkalim i pasaktë.");
      return body;
    } catch (err) {
      setError(err.message || "Nuk u arrit lidhja me serverin.");
      throw err;
    } finally {
      setBusy(false);
    }
  }

  async function handleMfaSetup(mfaTicket) {
    setBusy(true);
    setError("");
    try {
      return await apiRequest("/auth/mfa/setup", null, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mfa_ticket: mfaTicket })
      });
    } catch (err) {
      setError(err.message || "Nuk u përgatit konfigurimi MFA.");
      throw err;
    } finally {
      setBusy(false);
    }
  }

  async function handleMfaVerify(mfaTicket, code) {
    setBusy(true);
    setError("");
    try {
      return await apiRequest("/auth/mfa/verify", null, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mfa_ticket: mfaTicket, code })
      });
    } catch (err) {
      setError(err.message || "Kodi nuk u verifikua.");
      throw err;
    } finally {
      setBusy(false);
    }
  }

  function completeLogin(authentication) {
    if (!authentication?.access_token || !authentication?.user) {
      setError("Përgjigjja e autentifikimit nuk përmban sesion të vlefshëm.");
      return;
    }
    sessionStorage.setItem("apas_access_token", authentication.access_token);
    setToken(authentication.access_token);
    setUser(authentication.user);
    setError("");
  }

  async function loadDirectorDashboard(filters = directorFilters) {
    const params = new URLSearchParams();
    if (filters.academic_year_id !== "all") params.set("academic_year_id", filters.academic_year_id);
    if (filters.semester_id !== "all") params.set("semester_id", filters.semester_id);
    if (filters.program_id !== "all") params.set("program_id", filters.program_id);
    setLoadingData(true);
    setDataError("");
    try {
      const suffix = params.toString() ? "?" + params.toString() : "";
      const dashboard = await apiRequest("/academic-director/dashboard" + suffix, token);
      setDirectorDashboard(dashboard);
    } catch (err) {
      setDataError(err.message || "Nuk u arrit marrja e analizës.");
    } finally {
      setLoadingData(false);
    }
  }

  function buildDirectorReportHtml() {
    const report = directorDashboard;
    if (!report) return "";
    const esc = value => String(value ?? "—").replace(/[&<>"']/g, char => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    }[char]));
    const selectedYear = directorFilters.academic_year_id === "all"
      ? "Të gjitha vitet"
      : report.filters.academic_years.find(item => String(item.id) === directorFilters.academic_year_id)?.label || "—";
    const selectedSemester = directorFilters.semester_id === "all"
      ? "Të gjithë semestrat"
      : report.filters.semesters.find(item => String(item.id) === directorFilters.semester_id)?.number || "—";
    const selectedProgram = directorFilters.program_id === "all"
      ? "Të gjitha programet"
      : report.filters.programs.find(item => String(item.id) === directorFilters.program_id)?.name || "—";

    const studentRows = (report.students || []).map((item, index) =>
      "<tr><td>" + (index + 1) + "</td><td><strong>" + esc(item.full_name) +
      "</strong><small>" + esc(item.student_number) + "</small></td><td>" +
      esc(item.program_name) + "</td><td class='num'>" + (item.total_courses ?? 0) +
      "</td><td class='num'>" + (item.graded_courses ?? 0) + "</td><td class='num'>" +
      (item.passed_courses ?? 0) + "</td><td class='num'>" + (item.failed_courses ?? 0) +
      "</td><td class='num'>" + (item.earned_credits ?? 0) + "</td><td class='num strong'>" +
      esc(item.weighted_average) + "</td><td class='num'>" +
      (item.pass_rate == null ? "—" : item.pass_rate + "%") + "</td></tr>"
    ).join("");

    const programRows = (report.program_performance || []).map(item =>
      "<tr><td><strong>" + esc(item.program_name) + "</strong></td><td>" +
      esc(item.degree_level) + "</td><td class='num'>" + (item.student_count ?? 0) +
      "</td><td class='num'>" + (item.enrollment_count ?? 0) + "</td><td class='num'>" +
      (item.graded_courses ?? 0) + "</td><td class='num'>" + (item.passed_courses ?? 0) +
      "</td><td class='num'>" + (item.failed_courses ?? 0) + "</td><td class='num'>" +
      esc(item.weighted_average) + "</td><td class='num'>" +
      (item.pass_rate == null ? "—" : item.pass_rate + "%") + "</td></tr>"
    ).join("");

    const semesterRows = (report.semester_program_performance || []).map(item =>
      "<tr><td>" + esc(item.academic_year) + "</td><td class='num'>" +
      esc(item.semester_number) + "</td><td>" + esc(item.program_name) +
      "</td><td class='num'>" + (item.enrollment_count ?? 0) + "</td><td class='num'>" +
      (item.graded_courses ?? 0) + "</td><td class='num'>" + (item.passed_courses ?? 0) +
      "</td><td class='num'>" + (item.failed_courses ?? 0) + "</td><td class='num'>" +
      esc(item.weighted_average) + "</td><td class='num'>" +
      (item.pass_rate == null ? "—" : item.pass_rate + "%") + "</td></tr>"
    ).join("");

    const emptyRow = '<tr><td colspan="9" class="empty">Nuk ka të dhëna për këtë përzgjedhje.</td></tr>';
    const generated = new Date().toLocaleDateString(language === "en" ? "en-GB" : "sq-AL");

    return "<!doctype html><html lang='sq'><head><meta charset='utf-8'>" +
      "<title>Raport APAS - " + esc(report.department_name) + "</title>" +
      "<style>" +
      "*{box-sizing:border-box} @page{size:A4 landscape;margin:12mm}" +
      "body{font-family:Arial,Helvetica,sans-serif;color:#24364b;margin:0;background:#fff;font-size:9pt;line-height:1.4}" +
      ".sheet{width:100%;margin:0 auto}" +
      ".brand{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #285b91;padding-bottom:12px;margin-bottom:22px}" +
      ".brandmark{font-size:22pt;font-weight:800;letter-spacing:1px;color:#234f7d}.brandmark span{color:#4a9b83}" +
      ".tag{font-size:8pt;letter-spacing:1px;color:#7890a8;text-align:right;font-weight:bold}" +
      "h1{font-size:23pt;color:#1c3552;margin:28px 0 8px}h2{font-size:14pt;color:#234665;margin:24px 0 8px}" +
      ".subtitle{font-size:11pt;color:#71839a;margin:0 0 20px}" +
      ".meta{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:20px 0}" +
      ".meta div{background:#f4f7fb;border:1px solid #e5ebf2;padding:11px;border-radius:5px}" +
      ".meta label,.metric label{display:block;font-size:7pt;text-transform:uppercase;letter-spacing:.7px;color:#8292a5;margin-bottom:5px}" +
      ".meta strong{font-size:9pt;color:#304b68}" +
      ".metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0 26px}" +
      ".metric{border:1px solid #e4eaf1;border-top:3px solid #3974ad;border-radius:5px;padding:12px}" +
      ".metric:nth-child(2){border-top-color:#419b83}.metric:nth-child(3){border-top-color:#8b79bd}.metric:nth-child(4){border-top-color:#d39a4e}" +
      ".metric strong{font-size:19pt;color:#203b59}" +
      "table{width:100%;border-collapse:collapse;font-size:7.5pt;table-layout:auto;margin:10px 0 20px}" +
      "thead{display:table-header-group}th{background:#244f78;color:#fff;text-align:left;padding:8px 6px;font-size:7pt}" +
      "td{padding:7px 6px;border-bottom:1px solid #e5ebf1;vertical-align:top;overflow-wrap:anywhere}" +
      "tbody tr:nth-child(even){background:#f6f8fb}tr{page-break-inside:avoid}td small{display:block;color:#8795a6;font-size:7pt;margin-top:3px}" +
      ".num{text-align:center;white-space:nowrap}.strong{font-weight:bold;color:#245d91}.empty{text-align:center;padding:18px;color:#8795a6}" +
      ".note{margin-top:18px;padding:11px 13px;background:#f1f6fa;border-left:3px solid #4b8baf;color:#637990;font-size:8pt;line-height:1.5}" +
      ".footer{display:flex;justify-content:space-between;border-top:1px solid #e3eaf1;margin-top:28px;padding-top:9px;color:#94a1b0;font-size:7pt}" +
      "@media screen{body{background:#e9eef4;padding:24px}.sheet{max-width:277mm;background:#fff;padding:16mm;margin:auto;box-shadow:0 3px 18px #203b5918}}" +
      "@media print{body{background:#fff}.sheet{max-width:none;padding:0;box-shadow:none}thead{display:table-header-group}tr{page-break-inside:avoid}}" +
      "</style></head><body><main class='sheet'>" +
      "<header class='brand'><div class='brandmark'>APAS<span>.</span></div><div class='tag'>RAPORT ZYRTAR<br>PERFORMANCA AKADEMIKE</div></header>" +
      "<h1>Raport i Performancës Akademike</h1>" +
      "<p class='subtitle'>Përmbledhje analitike e rezultateve akademike në nivel departamenti.</p>" +
      "<section class='meta'>" +
      "<div><label>Departamenti</label><strong>" + esc(report.department_name) + "</strong></div>" +
      "<div><label>Viti akademik</label><strong>" + esc(selectedYear) + "</strong></div>" +
      "<div><label>Semestri</label><strong>" + esc(selectedSemester) + "</strong></div>" +
      "<div><label>Programi</label><strong>" + esc(selectedProgram) + "</strong></div></section>" +
      "<section class='metrics'>" +
      "<div class='metric'><label>Studentë të analizuar</label><strong>" + (report.student_count ?? 0) + "</strong></div>" +
      "<div class='metric'><label>Mesatarja e ponderuar</label><strong>" + esc(report.department_average) + "</strong></div>" +
      "<div class='metric'><label>Norma e kalueshmërisë</label><strong>" + (report.pass_rate == null ? "—" : report.pass_rate + "%") + "</strong></div>" +
      "<div class='metric'><label>Regjistrime akademike</label><strong>" + (report.enrollment_count ?? 0) + "</strong></div></section>" +
      "<h2>Performanca sipas programeve të studimit</h2>" +
      "<table><thead><tr><th>Programi</th><th>Niveli</th><th>Studentë</th><th>Regj.</th><th>Vlerës.</th><th>Kaluar</th><th>Pa kaluar</th><th>Mes.</th><th>Kalueshmëria</th></tr></thead><tbody>" +
      (programRows || emptyRow) + "</tbody></table>" +
      "<h2>Krahasimi sipas semestrave dhe programeve</h2>" +
      "<table><thead><tr><th>Viti akademik</th><th>Sem.</th><th>Programi</th><th>Regj.</th><th>Vlerës.</th><th>Kaluar</th><th>Pa kaluar</th><th>Mes.</th><th>Kalueshmëria</th></tr></thead><tbody>" +
      (semesterRows || emptyRow) + "</tbody></table>" +
      "<h2>Detajet e performancës sipas studentëve</h2>" +
      "<table><thead><tr><th>#</th><th>Studenti</th><th>Programi</th><th>Regj.</th><th>Vlerës.</th><th>Kaluar</th><th>Pa kaluar</th><th>ECTS</th><th>Mes.</th><th>Kalueshmëria</th></tr></thead><tbody>" +
      (studentRows || '<tr><td colspan="10" class="empty">Nuk ka studentë për këtë përzgjedhje.</td></tr>') +
      "</tbody></table>" +
      "<div class='note'>Mesatarja llogaritet e ponderuar sipas krediteve ECTS. Kalueshmëria bazohet në notat e regjistruara, me notë kaluese 5 ose më shumë. Raporti përmban vetëm të dhënat që lejohen për departamentin e caktuar.</div>" +
      "<footer class='footer'><span>APAS · Academic Performance Analytics System</span><span>Gjeneruar më " + generated + "</span></footer>" +
      "</main></body></html>";
  }

  function openDirectorReport() {
    if (!directorDashboard) return;
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) {
      setDataError("Shfletuesi bllokoi dritaren e raportit. Lejo pop-up për APAS dhe provo përsëri.");
      return;
    }
    reportWindow.document.open();
    reportWindow.document.write(buildDirectorReportHtml());
    reportWindow.document.close();
    reportWindow.focus();
    reportWindow.print();
  }

  function exportDirectorReport() {
    if (!directorDashboard) return;
    const html = buildDirectorReportHtml().replace("</body>", "<script>window.onload=function(){document.title='APAS - Raport akademik';};<\\/script></body>");
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "APAS_Raport_Akademik.xls";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function openStudentReport() {
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) {
      setDataError("Shfletuesi bllokoi raportin. Lejo pop-up për APAS dhe provo përsëri.");
      return;
    }
    const esc = value => String(value ?? "—").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
    const semesterRows = performance.map(item => "<tr><td>" + esc(item.academic_year) + "</td><td>" + esc(item.semester_number) + "</td><td>" + (item.total_courses ?? 0) + "</td><td>" + (item.graded_courses ?? 0) + "</td><td>" + (item.earned_credits ?? 0) + "</td><td>" + esc(item.weighted_average) + "</td></tr>").join("");
    const gradeRows = Object.entries(analytics.gradeCounts).filter(([,item])=>item.count>0).map(([,item])=>"<tr><td>"+item.grade+"</td><td>"+item.count+"</td></tr>").join("");
    const generated = new Date().toLocaleDateString(language === "en" ? "en-GB" : "sq-AL");
    reportWindow.document.write("<!doctype html><html lang='sq'><head><meta charset='utf-8'><title>APAS - Raport studentor</title><style>body{font-family:Arial,sans-serif;color:#24364b;margin:32px;line-height:1.5}header{display:flex;justify-content:space-between;border-bottom:3px solid #3478d4;padding-bottom:14px}.brand{font-size:25px;font-weight:800;color:#285b91}h1{margin:28px 0 5px;color:#1c3552}p{color:#657991}.meta,.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:18px 0}.meta div,.metrics div{padding:12px;border:1px solid #dce5ef;border-radius:7px;background:#f6f9fc}.meta small,.metrics small{display:block;color:#71839a;font-size:10px;text-transform:uppercase}.metrics strong{display:block;font-size:22px;color:#285b91;margin-top:5px}h2{font-size:16px;margin:25px 0 8px;color:#285b91}table{width:100%;border-collapse:collapse;margin:10px 0 20px;font-size:12px}th{background:#244f78;color:white;text-align:left}th,td{padding:9px;border-bottom:1px solid #e1e8ef}footer{margin-top:30px;padding-top:12px;border-top:1px solid #dce5ef;color:#8292a5;font-size:10px}@media print{body{margin:12mm}}</style></head><body><header><div class='brand'>APAS.</div><div>RAPORT PERSONAL AKADEMIK<br>Gjeneruar më "+generated+"</div></header><h1>Raporti im akademik</h1><p>"+esc(studentProfile?.full_name||fullName)+" · "+esc(studentProfile?.student_number)+" · "+esc(studentProfile?.program_name)+"</p><section class='meta'><div><small>Viti i regjistrimit</small><b>"+esc(studentProfile?.enrollment_year)+"</b></div><div><small>Niveli i studimit</small><b>"+esc(studentProfile?.degree_level)+"</b></div><div><small>Viti akademik</small><b>"+esc(currentYear)+"</b></div></section><section class='metrics'><div><small>Mesatarja e ponderuar</small><strong>"+esc(summary?.weighted_average)+"</strong></div><div><small>ECTS të fituara</small><strong>"+esc(summary?.earned_credits??0)+"</strong></div><div><small>Kalueshmëria</small><strong>"+(analytics.passRate===null?"—":analytics.passRate+"%")+"</strong></div></section><h2>Përmbledhje sipas semestrave</h2><table><thead><tr><th>Viti akademik</th><th>Semestri</th><th>Lëndë</th><th>Të vlerësuara</th><th>ECTS të fituara</th><th>Mesatarja</th></tr></thead><tbody>"+(semesterRows||"<tr><td colspan='6'>Nuk ka të dhëna për semestrat.</td></tr>")+"</tbody></table><h2>Shpërndarja e notave</h2><table><thead><tr><th>Nota</th><th>Numri i rezultateve</th></tr></thead><tbody>"+(gradeRows||"<tr><td colspan='2'>Nuk ka nota të regjistruara.</td></tr>")+"</tbody></table><footer>APAS · Academic Performance Analytics System · Ky raport pasqyron të dhënat e disponueshme në sistem në datën e gjenerimit.</footer></body></html>");
    reportWindow.document.close();
    reportWindow.focus();
    reportWindow.print();
  }

  async function saveProfessorGrade(event) {
    event.preventDefault();
    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    try {
      const editing = Boolean(gradeForm.grade_id);
      await apiRequest(editing ? "/grades/" + gradeForm.grade_id : "/grades", token, {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing
          ? { value: Number(gradeForm.value), reason: "Përditësim nga paneli i profesorit" }
          : { enrollment_id: Number(gradeForm.enrollment_id), value: Number(gradeForm.value) })
      });
      setGradeForm({ enrollment_id: "", value: "10", grade_id: null });
      setEnrollmentMessage(editing ? "Nota u përditësua me sukses." : "Nota u regjistrua me sukses.");
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message || "Nota nuk u ruajt.");
    } finally {
      setEnrollmentBusy(false);
    }
  }

  function openProfessorGrade(student) {
    setGradeForm({
      enrollment_id: String(student.enrollment_id),
      value: String(student.grade ?? 10),
      grade_id: student.grade_id
    });
    setEnrollmentError("");
    setEnrollmentMessage("");
  }

  async function saveEnrollment(event) {
    event.preventDefault();
    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    try {
      const isEdit = enrollmentModal?.mode === "edit";
      const payload = {
        course_id: Number(enrollmentForm.course_id),
        semester_id: Number(enrollmentForm.semester_id),
        ...(isEdit ? {} : { student_id: Number(enrollmentForm.student_id) })
      };
      await apiRequest(isEdit ? "/enrollments/" + enrollmentModal.id : "/enrollments", token, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      setEnrollmentModal(null);
      setEnrollmentMessage(isEdit ? "Regjistrimi u përditësua me sukses." : "Regjistrimi u krijua me sukses.");
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message);
    } finally {
      setEnrollmentBusy(false);
    }
  }

  async function createUser(event) {
    event.preventDefault();
    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    setProvisionedCredential(null);
    const role = userForm.role_name;
    try {
      if (role === "Student" || role === "Professor") {
        const created = await apiRequest("/users/provision", token, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: userForm.full_name,
            email: userForm.email,
            role_name: role,
            ...(role === "Student" ? {
              program_id: Number(userForm.program_id),
              student_number: userForm.student_number,
              enrollment_year: Number(userForm.enrollment_year)
            } : { department_id: Number(userForm.department_id) })
          })
        });
        setProvisionedCredential(created);
        setUserModalOpen(false);
        setUserForm({ full_name: "", email: "", password: "", role_name: "Student", program_id: "", department_id: "", student_number: "", enrollment_year: "2026" });
        setEnrollmentMessage("Llogaria dhe profili akademik u krijuan. Fjalëkalimi i përkohshëm shfaqet vetëm tani.");
        await loadDashboard(token);
        return;
      }

      const created = await apiRequest("/users", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: userForm.full_name,
          email: userForm.email,
          password: userForm.password,
          role_name: role
        })
      });
      if (role === "AcademicDirector") {
        await apiRequest("/academic-directors", token, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ user_id: created.id, department_id: Number(userForm.department_id) })
        });
      }
      setUserModalOpen(false);
      setUserForm({ full_name: "", email: "", password: "", role_name: "Student", program_id: "", department_id: "", student_number: "", enrollment_year: "2026" });
      setEnrollmentMessage("Përdoruesi dhe profili përkatës u krijuan me sukses.");
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message || "Nuk u krijua përdoruesi.");
    } finally {
      setEnrollmentBusy(false);
    }
  }

  async function importStudentsCsv() {
    if (!studentImportFile) return;
    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    setStudentImportAccounts([]);
    try {
      const formData = new FormData();
      formData.append("file", studentImportFile);
      const result = await apiRequest("/users/import-students", token, {
        method: "POST",
        body: formData
      });
      setStudentImportAccounts(result.accounts || []);
      setStudentImportFile(null);
      setEnrollmentMessage(result.message || (result.imported + " studentë u importuan."));
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message || "Importimi i studentëve dështoi.");
    } finally {
      setEnrollmentBusy(false);
    }
  }

  function downloadStudentCsvTemplate() {
    const rows = [
      ["full_name", "email", "student_number", "program_id", "enrollment_year"],
      ["Emër Mbiemër", "student@universiteti.edu.al", "2026-001", "", "2026"]
    ];
    const csv = rows.map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "apas-student-import-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function downloadStudentCredentials() {
    if (!studentImportAccounts.length) return;
    const quote = value => '"' + String(value ?? "").replace(/"/g, '""') + '"';
    const rows = [
      ["ID", "Emri", "Email", "Numri i studentit", "Fjalëkalimi i përkohshëm"],
      ...studentImportAccounts.map(item => [item.id, item.full_name, item.email, item.student_number, item.temporary_password])
    ];
    const csv = rows.map(row => row.map(quote).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "apas-student-credentials.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function submitFirstPassword(event) {
    event.preventDefault();
    setFirstPasswordError("");
    if (firstPassword.new_password !== firstPassword.confirm_password) {
      setFirstPasswordError("Fjalëkalimet e reja nuk përputhen.");
      return;
    }
    setFirstPasswordBusy(true);
    try {
      await apiRequest("/auth/change-password", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: firstPassword.current_password,
          new_password: firstPassword.new_password
        })
      });
      setFirstPassword({ current_password: "", new_password: "", confirm_password: "" });
      setUser(current => current ? { ...current, must_change_password: false } : current);
      await loadDashboard(token);
    } catch (err) {
      setFirstPasswordError(err.message || "Nuk u ndryshua fjalëkalimi.");
    } finally {
      setFirstPasswordBusy(false);
    }
  }

  async function saveUser(event) {
    event.preventDefault();
    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    try {
      if (editingUser) {
        await apiRequest("/users/" + editingUser.id, token, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ full_name: userForm.full_name, email: userForm.email })
        });
        if (editingUser.role === "Student") {
          const profile = adminStudents.find(item => item.user_id === editingUser.id);
          const payload = {
            program_id: Number(userForm.program_id),
            student_number: userForm.student_number,
            enrollment_year: Number(userForm.enrollment_year)
          };
          await apiRequest(profile ? "/students/" + profile.id : "/students", token, {
            method: profile ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(profile ? payload : { ...payload, user_id: editingUser.id })
          });
        } else if (editingUser.role === "Professor") {
          const profile = adminProfessors.find(item => item.user_id === editingUser.id);
          const payload = { department_id: Number(userForm.department_id) };
          await apiRequest(profile ? "/professors/" + profile.id : "/professors", token, {
            method: profile ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(profile ? payload : { ...payload, user_id: editingUser.id })
          });
        } else if (editingUser.role === "AcademicDirector") {
          const profile = adminDirectors.find(item => item.user_id === editingUser.id);
          const payload = { department_id: Number(userForm.department_id) };
          await apiRequest(profile ? "/academic-directors/" + profile.id : "/academic-directors", token, {
            method: profile ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(profile ? payload : { ...payload, user_id: editingUser.id })
          });
        }
        setEnrollmentMessage("Të dhënat e përdoruesit dhe profili akademik u përditësuan.");
      } else {
        await createUser(event);
        return;
      }
      setUserModalOpen(false);
      setEditingUser(null);
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message || "Nuk u ruajtën ndryshimet.");
    } finally {
      setEnrollmentBusy(false);
    }
  }

  function openEditUser(item) {
    const student = adminStudents.find(profile => profile.user_id === item.id);
    const professor = adminProfessors.find(profile => profile.user_id === item.id);
    const director = adminDirectors.find(profile => profile.user_id === item.id);
    setEditingUser(item);
    setUserForm({
      full_name: item.full_name,
      email: item.email,
      password: "",
      role_name: item.role,
      program_id: student ? String(student.program_id) : "",
      department_id: professor ? String(professor.department_id) : director ? String(director.department_id) : "",
      student_number: student?.student_number || "",
      enrollment_year: String(student?.enrollment_year || 2026)
    });
    setEnrollmentError("");
    setUserModalOpen(true);
  }

  async function toggleUserStatus(item) {
    const confirmation = item.is_active
      ? (language === "en"
        ? `Deactivate ${item.full_name}'s account? The user will no longer be able to sign in. Academic records will be retained.`
        : `Të çaktivizohet llogaria e ${item.full_name}? Përdoruesi nuk do të mund të hyjë në sistem, por të dhënat akademike do të ruhen.`)
      : (language === "en"
        ? `Reactivate ${item.full_name}'s account?`
        : `Të riaktivizohet llogaria e ${item.full_name}?`);
    if (!window.confirm(confirmation)) return;

    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    try {
      await apiRequest("/users/" + item.id + "/status", token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !item.is_active })
      });
      setEnrollmentMessage(item.is_active ? "Llogaria u çaktivizua." : "Llogaria u aktivizua.");
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message || "Nuk u ndryshua statusi i llogarisë.");
    } finally {
      setEnrollmentBusy(false);
    }
  }

  async function removeEnrollment() {
    if (!deleteEnrollment) return;
    const item = deleteEnrollment;
    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    try {
      await apiRequest("/enrollments/" + item.id, token, { method: "DELETE" });
      setDeleteEnrollment(null);
      setEnrollmentMessage("Regjistrimi u fshi me sukses.");
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message);
    } finally {
      setEnrollmentBusy(false);
    }
  }

  const chartSemesters = useMemo(() => performance.map(item => ({
    semester: item.academic_year + " · Sem. " + item.semester_number,
    average: item.weighted_average
  })).filter(item => item.average !== null && item.average !== undefined), [performance]);

  const gradeDistribution = useMemo(() => {
    const counts = grades.reduce((acc, item) => {
      acc[item.value] = (acc[item.value] || 0) + 1;
      return acc;
    }, {});
    return Object.keys(counts).sort((a,b)=>Number(b)-Number(a)).map((grade, index) => ({
      name: "Nota " + grade, value: counts[grade], color: gradeColors[index % gradeColors.length]
    }));
  }, [grades]);

  const recentGrades = useMemo(() => [...grades].sort((a,b) => new Date(b.recorded_at) - new Date(a.recorded_at)), [grades]);
  const analytics = useMemo(() => {
    const passed = grades.filter(item => item.value >= 5);
    const failed = grades.filter(item => item.value < 5);
    const gradeAverage = grades.length ? grades.reduce((sum,item)=>sum+item.value,0)/grades.length : null;
    const gradeCounts = Array.from({length:7},(_,index)=> {
      const value = index + 4;
      return { grade: String(value), count: grades.filter(item=>item.value===value).length };
    });
    return {
      passed: passed.length,
      failed: failed.length,
      passRate: grades.length ? Math.round(passed.length/grades.length*100) : null,
      gradeAverage: gradeAverage === null ? null : Number(gradeAverage.toFixed(2)),
      gradeCounts
    };
  }, [grades]);
  if (!token) return <Login onLogin={handleLogin} onMfaSetup={handleMfaSetup} onMfaVerify={handleMfaVerify} onAuthenticated={completeLogin} busy={busy} error={error} language={language} />;
  if (user?.must_change_password) return <main className="login-shell"><section className="login-card">
    <div className="login-heading"><span className="eyebrow"><ShieldCheck size={14}/> APAS · SIGURIA E LLOGARISË</span><h1>{t("Ndrysho fjalëkalimin")}</h1><p>{t("Përpara se të përdorësh APAS, vendos një fjalëkalim personal dhe të sigurt.")}</p></div>
    <form className="login-form" onSubmit={submitFirstPassword}>
      <label>{t("Fjalëkalimi i përkohshëm")}<input type="password" autoComplete="current-password" minLength="1" value={firstPassword.current_password} onChange={e=>setFirstPassword(v=>({...v,current_password:e.target.value}))} required /></label>
      <label>{t("Fjalëkalimi i ri")}<input type="password" autoComplete="new-password" minLength="12" maxLength="72" value={firstPassword.new_password} onChange={e=>setFirstPassword(v=>({...v,new_password:e.target.value}))} required /></label>
      <label>{t("Konfirmo fjalëkalimin e ri")}<input type="password" autoComplete="new-password" minLength="12" maxLength="72" value={firstPassword.confirm_password} onChange={e=>setFirstPassword(v=>({...v,confirm_password:e.target.value}))} required /></label>
      <p className="login-foot">{t("Përdor të paktën 12 karaktere. Mos përdor fjalëkalimin e përkohshëm si fjalëkalim të ri.")}</p>
      {firstPasswordError && <div className="form-error" role="alert">{firstPasswordError}</div>}
      <button className="login-submit" type="submit" disabled={firstPasswordBusy}>{firstPasswordBusy ? t("Duke ruajtur...") : t("Ruaj fjalëkalimin dhe vazhdo")}</button>
      <button className="secondary-button" type="button" onClick={logout}>{t("Dil nga APAS")}</button>
    </form>
  </section></main>;



  const fullName = user?.full_name || "Student";
  const initials = fullName.split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase();
  const currentYear = performance.length ? performance[performance.length - 1].academic_year : "2026–2027";
  const isStudent = (typeof user?.role === "string" ? user.role : user?.role?.name) === "Student";
  const isAdmin = (typeof user?.role === "string" ? user.role : user?.role?.name) === "Administrator";
  const isProfessor = (typeof user?.role === "string" ? user.role : user?.role?.name) === "Professor";
  const isDirector = (typeof user?.role === "string" ? user.role : user?.role?.name) === "AcademicDirector";
  const t = value => translate(value, language);


  const professorStudents = professorAssignments.flatMap(course => course.students.map(student => ({ ...student, course_id: course.course_id, course_name: course.course_name, course_code: course.course_code, semester_number: course.semester_number, academic_year: course.academic_year, credits: course.credits })));
  const filteredProfessorCourses = professorAssignments.filter(course => professorCourseFilter === "all" || String(course.assignment_id) === professorCourseFilter);
  const selectedEnrollmentStudent = adminStudents.find(item => String(item.id) === String(enrollmentForm.student_id));
  const selectedEnrollmentCourse = adminCourses.find(item => String(item.id) === String(enrollmentForm.course_id));
  const availableEnrollmentCourses = adminCourses.filter(item => {
    const targetProgram = enrollmentModal?.mode === "edit"
      ? adminEnrollments.find(row => row.id === enrollmentModal.id)?.program_id
      : selectedEnrollmentStudent?.program_id;
    return !targetProgram || item.program_id === targetProgram;
  });
  const selectedCourseAcademicTerm = selectedEnrollmentCourse
    ? ((selectedEnrollmentCourse.semester_number - 1) % 2) + 1
    : null;
  const availableEnrollmentSemesters = adminSemesters.filter(item =>
    !selectedEnrollmentCourse || item.number === selectedCourseAcademicTerm
  );
  const adminFilteredEnrollments = adminEnrollments.filter(item => {
    const q = adminSearch.trim().toLowerCase();
    const matchesSearch = !q || [item.student_name, item.student_number, item.course_name, item.course_code].some(value => String(value || "").toLowerCase().includes(q));
    const matchesSemester = adminSemester === "all" || String(item.semester_id) === adminSemester;
    const matchesProgram = adminProgram === "all" || String(item.program_id) === adminProgram;
    return matchesSearch && matchesSemester && matchesProgram;
  });

  const visibleSecurityEvents = securityEvents.filter(item => {
    const matchesEvent = securityEventFilter === "all" || item.event_type === securityEventFilter;
    const matchesResult = securityResultFilter === "all"
      || (securityResultFilter === "success" ? item.success : !item.success);
    const details = item.details_json || "";
    const searchable = [
      item.event_type, item.user_id, item.user_name, item.user_email,
      item.ip_address, item.user_agent, details
    ].join(" ").toLowerCase();
    return matchesEvent && matchesResult && (!securitySearch.trim()
      || searchable.includes(securitySearch.trim().toLowerCase()));
  });
  const securityFailedEvents = securityEvents.filter(item => !item.success).length;
  const securitySuccessfulLogins = securityEvents.filter(item => item.event_type === "login_success").length;
  const securityRevocations = securityEvents.filter(item => item.event_type === "session_revoked").length;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-logo"><GraduationCap size={27}/></div><div><strong>APAS</strong><small>Academic Performance<br/>Analytics System</small></div></div>
      <div className="nav-caption">{t("MENUJA")}</div>
      <nav>{(isAdmin ? [["Regjistrimet", ClipboardList], ["Historiku Akademik", GraduationCap], ["Dokumentet e Studentëve", FileText], ["Përdoruesit", CircleUserRound], ["Caktimet", GraduationCap], ["Orari Mësimor", CalendarDays], ["Provimet", ClipboardList], ["Monitorimi i Sigurisë", ShieldCheck], ["Profili Im", CircleUserRound]] : isProfessor ? [["Lëndët e Mia", BookOpen], ["Orari Mësimor", CalendarDays], ["Provimet", ClipboardList], ["Profili Im", CircleUserRound]] : isDirector ? [["Analiza Departamentale", ChartNoAxesCombined], ["Caktimet", GraduationCap], ["Orari Mësimor", CalendarDays], ["Provimet", ClipboardList], ["Profili Im", CircleUserRound]] : nav).map(([label, Icon])=><a key={label} className={activePage===label?"nav-item active":"nav-item"} href="#" onClick={e=>{e.preventDefault(); setActivePage(label);}}><Icon size={18}/><span>{t(label)}</span></a>)}</nav>
      <div className="sidebar-bottom">
        <button type="button" className={activePage==="Cilësimet"?"nav-item active":"nav-item"} onClick={()=>setActivePage("Cilësimet")}><Settings size={18}/><span>{t("Cilësimet")}</span></button>
        <button className="nav-item sidebar-logout" onClick={logout}><LogOut size={18}/>{t("Dil")}</button>
        <div className="sidebar-user"><div className="avatar">{initials}</div><div><strong>{fullName}</strong><small>{user?.role || "Student"}</small></div></div>
      </div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div><span className="eyebrow">{isDirector ? "APAS / DREJTORIA AKADEMIKE" : "APAS / STUDENT"}</span><strong>{t(isDirector ? "Paneli i departamentit" : "Paneli akademik")}</strong></div><div className="top-actions"><span className="academic-year"><CalendarDays size={15}/>{t("Viti akademik")} <b>{currentYear}</b><ChevronDown size={14}/></span><div className="profile"><div className="avatar">{initials}</div><div><b>{fullName}</b><small>{user?.role || "Student"}</small></div></div></div></header>
      {!["Caktimet", "Orari Mësimor", "Provimet", "Njoftimet", "Cilësimet", "Monitorimi i Sigurisë"].includes(activePage) && <section className="page-heading"><div><span className="eyebrow">{t(isAdmin ? "ADMINISTRIMI" : isDirector ? "ANALIZA E DEPARTAMENTIT" : "PËRSHËNDETJE")}</span><h1>{t(activePage)}</h1><p>{t(isAdmin ? t("Menaxhimi i regjistrimeve akademike të studentëve.") : isDirector ? t("Treguesit e performancës akademike për departamentin tënd.") : isProfessor ? t("Lëndët e caktuara dhe vlerësimi i studentëve.") : activePage==="Notat e Mia"?t("Të gjitha lëndët e regjistruara dhe rezultatet e tyre."):activePage==="Profili Im"?t("Të dhënat personale dhe programi yt i studimit."):activePage==="Analiza Akademike"?t("Analizë e notave, krediteve dhe ecurisë sipas semestrave."):activePage==="Caktimet"?t("Menaxhimi i caktimeve pedagog–lëndë–semesër."):activePage==="Orari Mësimor"?t("Orari javor i leksioneve, seminareve dhe laboratorëve."):activePage==="Provimet"?t("Kalendari i provimeve dhe afatet e vlerësimit."):activePage==="Njoftimet"?t("Njoftimet akademike për lëndët dhe periudhën tënde."):"")}</p></div><button className="refresh-button" onClick={()=>loadDashboard(token)} disabled={loadingData}><RefreshCw size={14}/>{loadingData?t("Duke rifreskuar"):t("Rifresko të dhënat")}</button></section>}
      {dataError && <div className="data-error" role="alert">{dataError} <button onClick={()=>loadDashboard(token)}>{t("Provo përsëri")}</button></div>}
      {["Caktimet", "Orari Mësimor", "Provimet"].includes(activePage) && <AcademicPlanning
        token={token}
        language={language}
        role={isAdmin ? "Administrator" : isProfessor ? "Professor" : isDirector ? "AcademicDirector" : "Student"}
        view={activePage}
      />}
      {isAdmin && activePage === "Historiku Akademik" && <AcademicHistory token={token} students={adminStudents} programs={adminPrograms} language={language} />}
      {isStudent && activePage === "Historiku im Akademik" && <MyAcademicHistory token={token} />}
      {isAdmin && activePage === "Dokumentet e Studentëve" && <StudentDocuments token={token} isAdmin students={adminStudents} />}
      {isStudent && activePage === "Dokumentet e Mia" && <StudentDocuments token={token} />}
      {isAdmin && activePage === "Përdoruesit" && <section className="panel admin-enrollments-panel">
        <div className="admin-enrollment-heading"><div><h2>{t("Llogaritë e përdoruesve")}</h2><p>{adminUsers.length} përdorues të regjistruar në sistem</p></div><button className="primary-action" onClick={()=>{setEditingUser(null);setUserForm({full_name:"",email:"",password:"",role_name:"Student",program_id:"",department_id:"",student_number:"",enrollment_year:"2026"});setEnrollmentError("");setUserModalOpen(true);}}>{t("+ Përdorues i ri")}</button></div>
        {enrollmentMessage && <div className="success-message" role="status">{enrollmentMessage}</div>}
        {enrollmentError && <div className="form-error" role="alert">{enrollmentError}</div>}
        {provisionedCredential && <div className="settings-mfa-recovery">
          <strong>Kredencialet fillestare · shfaqen vetëm një herë</strong>
          <p>{provisionedCredential.full_name} · {provisionedCredential.role}</p>
          <p>Email: <code>{provisionedCredential.email}</code></p>
          <p>Fjalëkalimi i përkohshëm: <code>{provisionedCredential.temporary_password}</code></p>
          <button type="button" className="secondary-button" onClick={()=>{navigator.clipboard?.writeText(provisionedCredential.email + "\t" + provisionedCredential.temporary_password);}}>Kopjo kredencialet</button>
          <button type="button" className="secondary-button" onClick={()=>setProvisionedCredential(null)}>Mbyll</button>
        </div>}
        <div className="admin-import-row">
          <label>{t("Importo studentët nga CSV")}<input type="file" accept=".csv,text/csv" onChange={e=>setStudentImportFile(e.target.files?.[0] || null)} /></label>
          <button type="button" className="secondary-button" onClick={downloadStudentCsvTemplate}>{t("Shkarko modelin CSV")}</button>
          <button type="button" className="secondary-button" disabled={!studentImportFile || enrollmentBusy} onClick={importStudentsCsv}>{enrollmentBusy ? t("Duke importuar...") : t("Importo studentët")}</button>
          <small>CSV: full_name,email,student_number,program_id,enrollment_year · maksimumi 500 rreshta. ID-të e programeve: {adminPrograms.map(p=>p.id + " – " + p.name).join("; ")}</small>
        </div>
        {studentImportAccounts.length > 0 && <div className="settings-mfa-recovery">
          <strong>{studentImportAccounts.length} llogari studentore u krijuan</strong>
          <p>Shkarko kredencialet tani. Fjalëkalimet e përkohshme nuk mund të rikthehen pas largimit nga kjo faqe.</p>
          <button type="button" className="primary-action" onClick={downloadStudentCredentials}><Download size={15}/> Shkarko kredencialet CSV</button>
        </div>}
        <div className="table-scroll"><table className="admin-enrollment-table"><thead><tr><th>{t("Emri")}</th><th>Email</th><th>{t("Roli")}</th><th>{t("Statusi")}</th><th>{t("Veprime")}</th></tr></thead><tbody>
          {adminUsers.map(item=><tr key={item.id}><td><b>{item.full_name}</b><small>ID: {item.id}</small></td><td>{item.email}</td><td>{item.role}</td><td><span className={"status-pill "+(item.is_active?"passed":"failed")}>{item.is_active?"Aktiv":"Joaktiv"}</span>{item.must_change_password && <small>{t("Ndryshimi i fjalëkalimit në pritje")}</small>}</td><td><div className="row-actions"><ActionIconButton variant="edit" label={t("Ndrysho përdoruesin")} onClick={()=>openEditUser(item)} disabled={enrollmentBusy} /><ActionIconButton variant={item.is_active ? "deactivate" : "activate"} label={t(item.is_active ? "Çaktivizo përdoruesin" : "Aktivizo përdoruesin")} onClick={()=>toggleUserStatus(item)} disabled={enrollmentBusy || item.id===user?.id} /></div></td></tr>)}
          {!adminUsers.length && <tr><td colSpan="5" className="empty-cell">{t("Nuk ka përdorues për t’u shfaqur.")}</td></tr>}
        </tbody></table></div>
        <p className="admin-table-note">Llogaria jote nuk mund të çaktivizohet nga ky panel. Çaktivizimi nuk fshin të dhënat akademike të përdoruesit.</p>
      </section>}
      {userModalOpen && <div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!enrollmentBusy)setUserModalOpen(false);}}>
        <section className="enrollment-modal" role="dialog" aria-modal="true" aria-labelledby="user-modal-title">
          <div className="modal-heading"><div><span className="eyebrow">{t("ADMINISTRIMI")}</span><h2 id="user-modal-title">{editingUser ? t("Ndrysho përdoruesin") : t("Krijo përdorues të ri")}</h2></div><button className="modal-close" onClick={()=>setUserModalOpen(false)} disabled={enrollmentBusy} aria-label="Mbyll">×</button></div>
          <form onSubmit={saveUser}>
            <label>{t("Emri i plotë")}<input required minLength="2" maxLength="120" value={userForm.full_name} onChange={e=>setUserForm(v=>({...v,full_name:e.target.value}))} placeholder={t("Emër Mbiemër")}/></label>
            <label>Email<input required type="email" value={userForm.email} onChange={e=>setUserForm(v=>({...v,email:e.target.value}))} placeholder="email@universiteti.edu.al"/></label>
            {!editingUser && !["Student","Professor"].includes(userForm.role_name) && <label>{t("Fjalëkalimi fillestar")}<input required type="password" minLength="12" maxLength="72" value={userForm.password} onChange={e=>setUserForm(v=>({...v,password:e.target.value}))} placeholder={t("Të paktën 12 karaktere")}/></label>}
            <label>{t("Roli")}<select disabled={!!editingUser} value={userForm.role_name} onChange={e=>setUserForm(v=>({...v,role_name:e.target.value}))}><option value="Student">Student</option><option value="Professor">Professor</option><option value="AcademicDirector">{t("Drejtor Akademik")}</option><option value="Administrator">Administrator</option></select></label>
            {userForm.role_name==="Student" && <>
              <label>{t("Programi i studimit")}<select required value={userForm.program_id} onChange={e=>setUserForm(v=>({...v,program_id:e.target.value}))}><option value="">{t("Zgjidh programin")}</option>{adminPrograms.map(p=><option key={p.id} value={p.id}>{p.name} · {p.degree_level}</option>)}</select></label>
              <label>{t("Numri i studentit")}<input required maxLength="30" value={userForm.student_number} onChange={e=>setUserForm(v=>({...v,student_number:e.target.value}))} placeholder="p.sh. 2026-001"/></label>
              <label>{t("Viti i regjistrimit")}<input required type="number" min="1900" max="2100" value={userForm.enrollment_year} onChange={e=>setUserForm(v=>({...v,enrollment_year:e.target.value}))}/></label>
            </>}
            {(userForm.role_name==="Professor" || userForm.role_name==="AcademicDirector") && <label>{t("Departamenti")}<select required value={userForm.department_id} onChange={e=>setUserForm(v=>({...v,department_id:e.target.value}))}><option value="">{t("Zgjidh departamentin")}</option>{adminDepartments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
            <p className="modal-hint">{["Student","Professor"].includes(userForm.role_name) ? "APAS gjeneron automatikisht fjalëkalim të përkohshëm. Përdoruesi duhet ta ndryshojë në hyrjen e parë." : "Për rolin e zgjedhur krijohet edhe profili përkatës. Fjalëkalimi duhet të ketë të paktën 12 karaktere."}</p>
            {enrollmentError && <div className="form-error" role="alert">{enrollmentError}</div>}
            <div className="modal-actions"><button type="button" className="secondary-action" onClick={()=>setUserModalOpen(false)} disabled={enrollmentBusy}>{t("Anulo")}</button><button type="submit" className="primary-action" disabled={enrollmentBusy}>{enrollmentBusy?"Duke ruajtur...":editingUser?t("Ruaj ndryshimet"):t("Krijo përdoruesin")}</button></div>
          </form>
        </section>
      </div>}
      {isAdmin && activePage === "Regjistrimet" && <section className="panel admin-enrollments-panel">
        <div className="admin-enrollment-heading">
          <div><h2>{t("Regjistrimet e studentëve")}</h2><p>{adminFilteredEnrollments.length} nga {adminEnrollments.length} regjistrime</p></div>
          <button className="primary-action" onClick={() => { setEnrollmentForm({student_id:"",course_id:"",semester_id:""}); setEnrollmentError(""); setEnrollmentModal({mode:"create"}); }}>{t("+ Regjistrim i ri")}</button>
        </div>
        {enrollmentMessage && <div className="success-message" role="status">{enrollmentMessage}</div>}
        {enrollmentError && <div className="form-error" role="alert">{enrollmentError}</div>}
        <div className="admin-enrollment-filters">
          <input value={adminSearch} onChange={e=>setAdminSearch(e.target.value)} placeholder={t("Kërko student, numër ose lëndë...")} aria-label={t("Kërko regjistrime")}/>
          <select value={adminProgram} onChange={e=>setAdminProgram(e.target.value)} aria-label="Filtro sipas programit"><option value="all">{t("Të gjitha programet")}</option>{[...new Map(adminEnrollments.map(x=>[x.program_id,x.program_name])).entries()].map(([id,name])=><option key={id} value={String(id)}>{name}</option>)}</select>
          <select value={adminSemester} onChange={e=>setAdminSemester(e.target.value)} aria-label="Filtro sipas semestrit"><option value="all">{t("Të gjithë semestrat")}</option>{[...new Map(adminEnrollments.map(x=>[x.semester_id, "Semestri "+x.semester_number+" · "+x.academic_year])).entries()].map(([id,name])=><option key={id} value={String(id)}>{name}</option>)}</select>
        </div>
        <div className="table-scroll"><table className="admin-enrollment-table"><thead><tr><th>{t("Studenti")}</th><th>{t("Programi")}</th><th>{t("Kodi")}</th><th>{t("Lënda")}</th><th>{t("ECTS")}</th><th>{t("Semestri")}</th><th>{t("Nota")}</th><th>{t("Veprime")}</th></tr></thead><tbody>
          {adminFilteredEnrollments.map(item=><tr key={item.id}><td><b>{item.student_name}</b><small>{item.student_number}</small></td><td>{item.program_name}</td><td>{item.course_code}</td><td>{item.course_name}</td><td>{item.credits}</td><td>{item.semester_number}</td><td>{item.grade ?? "—"}</td><td><div className="row-actions"><ActionIconButton variant="edit" label={t(item.grade != null ? "Regjistrimi me notë nuk mund të ndryshohet" : "Ndrysho regjistrimin")} onClick={()=>{setEnrollmentForm({student_id:String(item.student_id),course_id:String(item.course_id),semester_id:String(item.semester_id)});setEnrollmentError("");setEnrollmentModal({mode:"edit",id:item.id});}} disabled={enrollmentBusy || item.grade != null} /><ActionIconButton variant="delete" label={t(item.grade != null ? "Regjistrimi me notë nuk mund të fshihet" : "Fshi regjistrimin")} onClick={()=>{setDeleteEnrollment(item);setEnrollmentError("");}} disabled={enrollmentBusy || item.grade != null} /></div></td></tr>)}
          {!adminFilteredEnrollments.length && <tr><td colSpan="8" className="empty-cell">{t("Nuk u gjetën regjistrime.")}</td></tr>}
        </tbody></table></div>
        <p className="admin-table-note">Regjistrimet me notë të regjistruar nuk mund të ndryshohen ose fshihen. Kurse dhe semestra kontrollohen nga Backend-i.</p>
      </section>}
      {deleteEnrollment && <div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!enrollmentBusy)setDeleteEnrollment(null);}}>
        <section className="enrollment-modal delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-modal-title" aria-describedby="delete-modal-description">
          <div className="delete-modal-icon"><span>!</span></div>
          <div className="delete-modal-copy">
            <span className="eyebrow">{t("KONFIRMIMI I VEPRIMIT")}</span>
            <h2 id="delete-modal-title">{t("Fshi regjistrimin?")}</h2>
            <p id="delete-modal-description">{t("Je duke fshirë regjistrimin e")} <strong>{deleteEnrollment.student_name}</strong> {t("në lëndën")} <strong>{deleteEnrollment.course_name}</strong>{t(". Ky veprim nuk mund të zhbëhet.")}</p>
          </div>
          {enrollmentError && <div className="form-error">{enrollmentError}</div>}
          <div className="modal-actions">
            <button type="button" className="secondary-action" onClick={()=>setDeleteEnrollment(null)} disabled={enrollmentBusy}>{t("Anulo")}</button>
            <button type="button" className="delete-confirm-button" onClick={removeEnrollment} disabled={enrollmentBusy}>{enrollmentBusy?t("Duke fshirë..."):"Po, fshije regjistrimin"}</button>
          </div>
        </section>
      </div>}
      {enrollmentModal && <div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!enrollmentBusy)setEnrollmentModal(null);}}>
        <section className="enrollment-modal" role="dialog" aria-modal="true" aria-labelledby="enrollment-modal-title">
          <div className="modal-heading"><div><span className="eyebrow">{t("ADMINISTRIMI")}</span><h2 id="enrollment-modal-title">{enrollmentModal.mode==="edit"?"Ndrysho regjistrimin":t("Krijo regjistrim të ri")}</h2></div><button className="modal-close" onClick={()=>setEnrollmentModal(null)} disabled={enrollmentBusy} aria-label="Mbyll">×</button></div>
          <form onSubmit={saveEnrollment}>
            {enrollmentModal.mode==="create" && <label>{t("Studenti")}<select required value={enrollmentForm.student_id} onChange={e=>setEnrollmentForm(v=>({...v,student_id:e.target.value}))}><option value="">{t("Zgjidh studentin")}</option>{adminStudents.map(s=><option key={s.id} value={s.id}>{s.full_name} · {s.student_number}</option>)}</select></label>}
            <label>{t("Lënda")}<select required value={enrollmentForm.course_id} onChange={e=>setEnrollmentForm(v=>({...v,course_id:e.target.value,semester_id:""}))}><option value="">{t("Zgjidh lëndën")}</option>{availableEnrollmentCourses.map(course=><option key={course.id} value={course.id}>{course.code} · {course.name} ({course.credits} ECTS)</option>)}</select></label>
            <label>{t("Semestri")}<select required value={enrollmentForm.semester_id} onChange={e=>setEnrollmentForm(v=>({...v,semester_id:e.target.value}))}><option value="">{t("Zgjidh semestrin")}</option>{availableEnrollmentSemesters.map(semester=><option key={semester.id} value={semester.id}>Semestri {semester.number} · {semester.academic_year}{semester.is_current?" (Aktual)":""}</option>)}</select></label>
            {enrollmentError && <div className="form-error">{enrollmentError}</div>}
            <p className="modal-hint">{t("Backend-i verifikon programin, semestrin dhe dublikatat përpara ruajtjes.")}</p>
            <div className="modal-actions"><button type="button" className="secondary-action" onClick={()=>setEnrollmentModal(null)} disabled={enrollmentBusy}>{t("Anulo")}</button><button type="submit" className="primary-action" disabled={enrollmentBusy}>{enrollmentBusy?"Duke ruajtur...":"Ruaj regjistrimin"}</button></div>
          </form>
        </section>
      </div>}
      {isProfessor && activePage === "Lëndët e Mia" && <section className="panel professor-panel">
        <div className="admin-enrollment-heading"><div><h2>{t("Lëndët e caktuara")}</h2><p>{professorAssignments.length} lëndë · {professorStudents.length} regjistrime studentore</p></div><select value={professorCourseFilter} onChange={e=>setProfessorCourseFilter(e.target.value)} aria-label={t("Filtro lëndët")}><option value="all">{t("Të gjitha lëndët")}</option>{professorAssignments.map(course=><option key={course.assignment_id} value={String(course.assignment_id)}>{course.course_code} · {course.course_name}</option>)}</select></div>
        {enrollmentMessage && <div className="success-message" role="status">{enrollmentMessage}</div>}
        {enrollmentError && <div className="form-error" role="alert">{enrollmentError}</div>}
        {filteredProfessorCourses.map(course=><article className="professor-course-card" key={course.assignment_id}>
          <div className="professor-course-heading"><div><span className="eyebrow">{course.course_code} · {course.credits} ECTS</span><h3>{course.course_name}</h3><p>Viti {course.academic_year} · Semestri {course.semester_number}</p></div><span className="status-pill pending">{course.students.length} studentë</span></div>
          <div className="table-scroll"><table className="admin-enrollment-table professor-student-table"><thead><tr><th>{t("Studenti")}</th><th>{t("Numri")}</th><th>{t("Nota")}</th><th>{t("Veprimi")}</th></tr></thead><tbody>
            {course.students.map(student=><tr key={student.enrollment_id}><td><b>{student.student_name}</b></td><td>{student.student_number}</td><td>{student.grade ?? t("Pa notë")}</td><td><ActionIconButton variant={student.grade_id ? "edit" : "add"} label={student.grade_id ? t("Ndrysho notën") : t("Regjistro notën")} onClick={()=>openProfessorGrade(student)} disabled={enrollmentBusy} /></td></tr>)}
            {!course.students.length && <tr><td colSpan="4" className="empty-cell">{t("Nuk ka studentë të regjistruar në këtë lëndë.")}</td></tr>}
          </tbody></table></div>
        </article>)}
        {!filteredProfessorCourses.length && <div className="empty-cell">{t("Nuk ka lëndë të caktuara për t’u shfaqur.")}</div>}
        <p className="admin-table-note">{t("Notat lejohen vetëm për studentët e regjistruar në lëndët dhe semestrat që të janë caktuar.")}</p>
      </section>}
      {isProfessor && gradeForm.enrollment_id && <div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!enrollmentBusy)setGradeForm({enrollment_id:"",value:"10",grade_id:null});}}>
        <section className="enrollment-modal professor-grade-modal" role="dialog" aria-modal="true" aria-labelledby="professor-grade-title">
          <div className="modal-heading"><div><span className="eyebrow">{t("VLERËSIMI AKADEMIK")}</span><h2 id="professor-grade-title">{gradeForm.grade_id ? t("Përditëso notën") : t("Regjistro notë")}</h2><p className="modal-hint">{professorStudents.find(student=>String(student.enrollment_id)===gradeForm.enrollment_id)?.student_name || "Studenti"} · {professorStudents.find(student=>String(student.enrollment_id)===gradeForm.enrollment_id)?.course_name || "Lënda"}</p></div><button type="button" className="modal-close" onClick={()=>setGradeForm({enrollment_id:"",value:"10",grade_id:null})} disabled={enrollmentBusy} aria-label="Mbyll">×</button></div>
          {enrollmentError && <div className="form-error" role="alert">{enrollmentError}</div>}
          <form onSubmit={saveProfessorGrade}>
            <label>{t("Nota")}<select autoFocus value={gradeForm.value} onChange={e=>setGradeForm(v=>({...v,value:e.target.value}))}>{[4,5,6,7,8,9,10].map(value=><option key={value} value={value}>{value}</option>)}</select></label>
            <div className="modal-actions"><button type="button" className="secondary-action" onClick={()=>setGradeForm({enrollment_id:"",value:"10",grade_id:null})} disabled={enrollmentBusy}>{t("Anulo")}</button><button className="primary-action" type="submit" disabled={enrollmentBusy}>{enrollmentBusy?"Duke ruajtur...":t("Ruaj notën")}</button></div>
          </form>
        </section>
      </div>}
      {isDirector && activePage === "Analiza Departamentale" && <section className="academic-analysis">
        <article className="panel director-filter-panel">
          <div className="admin-enrollment-heading"><div><h2>{t("Filtrat e analizës")}</h2><p>{t("Përzgjidh periudhën dhe programin brenda departamentit tënd.")}</p></div><div className="director-report-actions"><button className="secondary-action" onClick={exportDirectorReport} disabled={!directorDashboard}>{t("Eksporto Excel (.xls)")}</button><button className="secondary-action" onClick={openDirectorReport} disabled={!directorDashboard}>{t("Printo / Ruaj PDF")}</button><button className="secondary-action" onClick={()=>{const reset={academic_year_id:"all",semester_id:"all",program_id:"all"};setDirectorFilters(reset);loadDirectorDashboard(reset);}} disabled={loadingData}>{t("Pastro filtrat")}</button></div></div>
          <div className="admin-enrollment-filters">
            <select value={directorFilters.academic_year_id} onChange={e=>setDirectorFilters(v=>({...v,academic_year_id:e.target.value,semester_id:"all"}))} aria-label="Viti akademik"><option value="all">{t("Të gjitha vitet akademike")}</option>{(directorDashboard?.filters?.academic_years||[]).map(y=><option key={y.id} value={String(y.id)}>{y.label}{y.is_current?" · Aktual":""}</option>)}</select>
            <select value={directorFilters.semester_id} onChange={e=>setDirectorFilters(v=>({...v,semester_id:e.target.value}))} aria-label="Semestri"><option value="all">{t("Të gjithë semestrat")}</option>{(directorDashboard?.filters?.semesters||[]).filter(s=>directorFilters.academic_year_id==="all"||String(s.academic_year_id)===directorFilters.academic_year_id).map(s=><option key={s.id} value={String(s.id)}>{s.academic_year} · Semestri {s.number}</option>)}</select>
            <select value={directorFilters.program_id} onChange={e=>setDirectorFilters(v=>({...v,program_id:e.target.value}))} aria-label="Programi i studimit"><option value="all">{t("Të gjitha programet")}</option>{(directorDashboard?.filters?.programs||[]).map(p=><option key={p.id} value={String(p.id)}>{p.name} · {p.degree_level}</option>)}</select>
            <button className="primary-action" onClick={()=>loadDirectorDashboard()} disabled={loadingData}>{loadingData?"Duke analizuar...":"Apliko filtrat"}</button>
          </div>
        </article>
        <div className="analysis-metrics">
          <Metric icon={GraduationCap} label={t("Studentë në departament")} value={directorDashboard?.student_count ?? "—"} detail={directorDashboard?.department_name || "Departamenti"} tone="navy"/>
          <Metric icon={ClipboardList} label="Regjistrime gjithsej" value={directorDashboard?.enrollment_count ?? "—"} detail={t("Lëndë të regjistruara nga studentët")} tone="purple"/>
          <Metric icon={TrendingUp} label="Mesatarja e departamentit" value={directorDashboard?.department_average ?? "—"} detail="Mesatare e ponderuar sipas ECTS" tone="green"/>
          <Metric icon={Target} label={t("Norma e kalueshmërisë")} value={directorDashboard?.pass_rate == null ? "—" : directorDashboard.pass_rate + "%"} detail={`${directorDashboard?.passed_courses ?? 0} lëndë të kaluara`} tone="orange"/>
        </div>
        <div className="analysis-metrics">
          <Metric icon={BookOpen} label={t("Lëndë të vlerësuara")} value={directorDashboard?.graded_courses ?? "—"} detail={t("Nota të regjistruara")} tone="navy"/>
          <Metric icon={Activity} label={t("Lëndë të kaluara")} value={directorDashboard?.passed_courses ?? "—"} detail="Nota 5–10" tone="green"/>
          <Metric icon={Activity} label={t("Lëndë të pakaluara")} value={directorDashboard?.failed_courses ?? "—"} detail={t("Nota nën 5")} tone="orange"/>
          <Metric icon={GraduationCap} label={t("Studentë të analizuar")} value={directorDashboard?.students?.length ?? "—"} detail={t("Sipas programit të departamentit")} tone="purple"/>
        </div>
        <div className="analysis-grid director-trends">
          <article className="panel"><div className="panel-title"><TrendingUp/><div><h2>{t("Ecuria e mesatares")}</h2><p>{t("Mesatarja e ponderuar sipas vitit dhe semestrit")}</p></div></div>
            <div className="analysis-bar-chart">{(directorDashboard?.semester_performance||[]).some(item=>item.weighted_average!=null) ? <ResponsiveContainer width="100%" height="100%"><BarChart data={(directorDashboard?.semester_performance||[]).filter(item=>item.weighted_average!=null).map(item=>({...item,period:item.academic_year+" · S"+item.semester_number}))}><CartesianGrid stroke="#263750" strokeDasharray="4 5"/><XAxis dataKey="period" tick={{fill:"#91A3BA",fontSize:10}} axisLine={{stroke:"#30445F"}} tickLine={{stroke:"#30445F"}}/><YAxis domain={[4,10]} tick={{fill:"#91A3BA",fontSize:10}} axisLine={{stroke:"#30445F"}} tickLine={{stroke:"#30445F"}}/><Tooltip contentStyle={{background:"#17263C",border:"1px solid #304764",borderRadius:10,color:"#E6EDF7",boxShadow:"0 10px 30px #0005"}} labelStyle={{color:"#E6EDF7"}} itemStyle={{color:"#BFDBFE"}}/><Bar dataKey="weighted_average" name="Mesatarja e ponderuar" fill="#3B82F6" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer>:<div className="empty-chart">{t("Nuk ka ende nota të mjaftueshme për krahasim.")}</div>}</div>
          </article>
          <article className="panel"><div className="panel-title"><Target/><div><h2>{t("Kalueshmëria sipas semestrave")}</h2><p>{t("Përqindja e lëndëve të kaluara")}</p></div></div>
            <div className="analysis-bar-chart">{(directorDashboard?.semester_performance||[]).some(item=>item.pass_rate!=null) ? <ResponsiveContainer width="100%" height="100%"><BarChart data={(directorDashboard?.semester_performance||[]).filter(item=>item.pass_rate!=null).map(item=>({...item,period:item.academic_year+" · S"+item.semester_number}))}><CartesianGrid stroke="#263750" strokeDasharray="4 5"/><XAxis dataKey="period" tick={{fill:"#91A3BA",fontSize:10}} axisLine={{stroke:"#30445F"}} tickLine={{stroke:"#30445F"}}/><YAxis domain={[0,100]} tickFormatter={value=>value+"%"} tick={{fill:"#91A3BA",fontSize:10}} axisLine={{stroke:"#30445F"}} tickLine={{stroke:"#30445F"}}/><Tooltip formatter={value=>value+"%"}/><Bar dataKey="pass_rate" name="Kalueshmëria" fill="#3B82F6" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer>:<div className="empty-chart">{t("Kalueshmëria do të shfaqet pasi të regjistrohen nota.")}</div>}</div>
          </article>
        </div>
        <article className="panel semester-analysis"><div className="panel-title"><CalendarDays/><div><h2>{t("Krahasimi i programeve sipas semestrave")}</h2><p>{t("Mesatarja dhe kalueshmëria për çdo program në çdo periudhë akademike")}</p></div></div>
          <div className="table-scroll"><table className="admin-enrollment-table"><thead><tr><th>{t("Viti akademik")}</th><th>{t("Semestri")}</th><th>{t("Programi")}</th><th>{t("Regjistrime")}</th><th>{t("Të vlerësuara")}</th><th>{t("Të kaluara")}</th><th>{t("Të pakaluara")}</th><th>{t("Mesatarja")}</th><th>{t("Kalueshmëria")}</th></tr></thead><tbody>
            {(directorDashboard?.semester_program_performance || []).map((item,index)=><tr key={item.academic_year+"-"+item.semester_number+"-"+item.program_id}><td>{item.academic_year}</td><td>{item.semester_number}</td><td><b>{item.program_name}</b></td><td>{item.enrollment_count}</td><td>{item.graded_courses}</td><td>{item.passed_courses}</td><td>{item.failed_courses}</td><td>{item.weighted_average ?? "—"}</td><td>{item.pass_rate == null ? "—" : item.pass_rate + "%"}</td></tr>)}
            {!directorDashboard?.semester_program_performance?.length && <tr><td colSpan="9" className="empty-cell">{t("Nuk ka ende të dhëna për krahasim sipas semestrave dhe programeve.")}</td></tr>}
          </tbody></table></div>
          <p className="admin-table-note">{t("Krahasimi bazohet vetëm në regjistrimet dhe notat e regjistruara për secilin semestër.")}</p>
        </article>
        <article className="panel semester-analysis"><div className="panel-title"><BookOpen/><div><h2>{t("Raport sipas programeve të studimit")}</h2><p>{t("Krahasimi i rezultateve akademike për programet e departamentit")}</p></div></div>
          <div className="table-scroll"><table className="admin-enrollment-table"><thead><tr><th>{t("Programi")}</th><th>{t("Niveli")}</th><th>{t("Studentë")}</th><th>{t("Regjistrime")}</th><th>{t("Të vlerësuara")}</th><th>{t("Të kaluara")}</th><th>{t("Të pakaluara")}</th><th>{t("Mesatarja")}</th><th>{t("Kalueshmëria")}</th></tr></thead><tbody>
            {(directorDashboard?.program_performance || []).map(item=><tr key={item.program_id}><td><b>{item.program_name}</b></td><td>{item.degree_level}</td><td>{item.student_count}</td><td>{item.enrollment_count}</td><td>{item.graded_courses}</td><td>{item.passed_courses}</td><td>{item.failed_courses}</td><td>{item.weighted_average ?? "—"}</td><td>{item.pass_rate == null ? "—" : item.pass_rate + "%"}</td></tr>)}
            {!directorDashboard?.program_performance?.length && <tr><td colSpan="9" className="empty-cell">{t("Nuk ka të dhëna për programet e këtij departamenti.")}</td></tr>}
          </tbody></table></div>
        </article>
        <article className="panel semester-analysis"><div className="panel-title"><GraduationCap/><div><h2>{t("Performanca sipas studentëve")}</h2><p>{directorDashboard?.department_name || "Departamenti"} · mesatare e ponderuar dhe kredite</p></div></div>
          <div className="table-scroll"><table className="admin-enrollment-table"><thead><tr><th>{t("Studenti")}</th><th>{t("Numri")}</th><th>{t("Programi")}</th><th>{t("Regjistrime")}</th><th>{t("Të vlerësuara")}</th><th>{t("Të kaluara")}</th><th>{t("Të pakaluara")}</th><th>{t("ECTS të fituara")}</th><th>{t("Mesatarja")}</th><th>{t("Kalueshmëria")}</th></tr></thead><tbody>
            {(directorDashboard?.students || []).map(item=><tr key={item.student_id}><td><b>{item.full_name}</b></td><td>{item.student_number}</td><td>{item.program_name}</td><td>{item.total_courses}</td><td>{item.graded_courses}</td><td>{item.passed_courses}</td><td>{item.failed_courses}</td><td>{item.earned_credits}</td><td>{item.weighted_average ?? "—"}</td><td>{item.pass_rate == null ? "—" : item.pass_rate + "%"}</td></tr>)}
            {!directorDashboard?.students?.length && <tr><td colSpan="10" className="empty-cell">{t("Nuk ka ende të dhëna studentore për këtë departament.")}</td></tr>}
          </tbody></table></div>
          <p className="admin-table-note">{t("Të dhënat kufizohen nga Backend-i te departamenti i caktuar në profilin e Drejtorit Akademik.")}</p>
        </article>
      </section>}
      {activePage === "Analiza Akademike" && <section className="academic-analysis">
        <div className="analysis-report-toolbar"><div><span className="eyebrow">{t("RAPORTIM AKADEMIK")}</span><p>{t("Shkarko një përmbledhje të përditësuar të performancës dhe progresit tënd.")}</p></div><button className="primary-action" onClick={openStudentReport}><Download size={16}/> {t("Shkarko raportin PDF")}</button></div>
        <div className="analysis-metrics">
          <Metric icon={TrendingUp} label="Mesatarja e notave" value={analytics.gradeAverage ?? "—"} detail={t("Mesatare aritmetike e notave të regjistruara")} tone="navy"/>
          <Metric icon={Target} label={t("Norma e kalueshmërisë")} value={analytics.passRate === null ? "—" : analytics.passRate + "%"} detail={analytics.passed + " lëndë të kaluara"} tone="green"/>
          <Metric icon={Activity} label={t("Lëndë të pakaluara")} value={analytics.failed} detail={t("Nota më e vogël se 5")} tone="orange"/>
          <Metric icon={GraduationCap} label={t("ECTS të fituara")} value={summary?.earned_credits ?? "—"} detail={t("Nga lëndët e kaluara")} tone="purple"/>
        </div>
        <div className="analysis-grid">
          <article className="panel"><div className="panel-title"><TrendingUp/><div><h2>{t("Ecuria e mesatares")}</h2><p>{t("Mesatarja e ponderuar sipas semestrave")}</p></div></div>
            <div className="area-chart">{chartSemesters.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={chartSemesters}><defs><linearGradient id="analysisFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3478d4" stopOpacity={.25}/><stop offset="100%" stopColor="#3478d4" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#263750" strokeDasharray="4 5"/><XAxis dataKey="semester" tick={{fill:"#91A3BA",fontSize:10}} axisLine={{stroke:"#30445F"}} tickLine={{stroke:"#30445F"}}/><YAxis domain={[4,10]} tick={{fill:"#91A3BA",fontSize:10}} axisLine={{stroke:"#30445F"}} tickLine={{stroke:"#30445F"}}/><Tooltip contentStyle={{background:"#17263C",border:"1px solid #304764",borderRadius:10,color:"#E6EDF7",boxShadow:"0 10px 30px #0005"}} labelStyle={{color:"#E6EDF7"}} itemStyle={{color:"#BFDBFE"}}/><Area type="monotone" dataKey="average" name="Mesatarja" stroke="#60A5FA" strokeWidth={3} fill="url(#analysisFill)"/></AreaChart></ResponsiveContainer>:<div className="empty-chart">{t("Grafiku do të plotësohet pasi të regjistrohen nota në semestra të tjerë.")}</div>}</div>
          </article>
          <article className="panel"><div className="panel-title"><ChartNoAxesCombined/><div><h2>{t("Shpërndarja e notave")}</h2><p>{t("Numri i notave për secilën vlerë")}</p></div></div>
            <div className="analysis-bar-chart">{grades.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={analytics.gradeCounts}><CartesianGrid stroke="#263750" strokeDasharray="4 5"/><XAxis dataKey="grade" tick={{fill:"#91A3BA",fontSize:10}} axisLine={{stroke:"#30445F"}} tickLine={{stroke:"#30445F"}}/><YAxis allowDecimals={false} tick={{fill:"#91A3BA",fontSize:10}} axisLine={{stroke:"#30445F"}} tickLine={{stroke:"#30445F"}}/><Tooltip contentStyle={{background:"#17263C",border:"1px solid #304764",borderRadius:10,color:"#E6EDF7",boxShadow:"0 10px 30px #0005"}} labelStyle={{color:"#E6EDF7"}} itemStyle={{color:"#BFDBFE"}}/><Bar dataKey="count" name="Numri i notave" fill="#3B82F6" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer>:<div className="empty-chart">{t("Nuk ka ende nota për analizë.")}</div>}</div>
          </article>
        </div>
        <article className="panel semester-analysis"><div className="panel-title"><CalendarDays/><div><h2>{t("Përmbledhje sipas semestrave")}</h2><p>{t("Krahasimi i lëndëve dhe krediteve")}</p></div></div>
          <div className="table-scroll"><table><thead><tr><th>{t("Viti akademik")}</th><th>{t("Semestri")}</th><th>{t("Lëndë")}</th><th>{t("Të vlerësuara")}</th><th>{t("ECTS të fituara")}</th><th>{t("Mesatarja")}</th></tr></thead><tbody>
            {performance.map((item,index)=><tr key={item.academic_year+"-"+item.semester_number}><td>{item.academic_year}</td><td>{item.semester_number}</td><td>{item.total_courses}</td><td>{item.graded_courses}</td><td>{item.earned_credits}</td><td>{item.weighted_average ?? "—"}</td></tr>)}
            {!performance.length&&<tr><td colSpan="6" className="empty-cell">{t("Nuk ka ende të dhëna sipas semestrave.")}</td></tr>}
          </tbody></table></div>
        </article>
        <p className="analysis-note">Shënim: Mesatarja e notave në kartën e parë është aritmetike; grafiku i ecurisë përdor mesataren e ponderuar sipas krediteve ECTS. Norma e kalueshmërisë llogaritet mbi notat e regjistruara.</p>
      </section>}
      {activePage === "Monitorimi i Sigurisë" && isAdmin && <section className="security-monitoring-page">
        <div className="security-monitoring-toolbar">
          <div>
            <span className="eyebrow">{t("QENDRA E SIGURISE")}</span>
            <h2>{t("Monitorimi i Sigurisë")}</h2>
            <p>{t("Vëzhgo hyrjet, verifikimet MFA, tentativat e dështuara dhe revokimet e sesioneve.")}</p>
          </div>
          <button type="button" className="secondary-action" onClick={() => refreshSecurityEvents()} disabled={securityEventsBusy}>
            <RefreshCw size={15} className={securityEventsBusy ? "spin" : ""}/>
            {securityEventsBusy ? t("Duke rifreskuar...") : t("Rifresko regjistrat")}
          </button>
        </div>

        {securityEventsError && <div className="form-error" role="alert">{securityEventsError}</div>}

        <div className="security-monitoring-metrics">
          <Metric icon={ShieldCheck} label={t("Ngjarje të fundit")} value={securityEvents.length} detail={t("Regjistrat e fundit të auditimit")} tone="navy"/>
          <Metric icon={CheckCircle2} label={t("Hyrje të suksesshme")} value={securitySuccessfulLogins} detail={t("Autentifikime të përfunduara")} tone="green"/>
          <Metric icon={Activity} label={t("Ngjarje të pasuksesshme")} value={securityFailedEvents} detail={t("Kërkojnë shqyrtim")} tone="orange"/>
          <Metric icon={LockKeyhole} label={t("Sesione të revokuara")} value={securityRevocations} detail={t("Revokime të regjistruara")} tone="purple"/>
        </div>

        <article className="panel security-monitoring-panel">
          <div className="security-monitoring-panel-heading">
            <div>
              <h3>{t("Regjistri i ngjarjeve")}</h3>
              <p>{t("Shfaqen deri në 100 ngjarjet më të fundit. Të dhënat janë të kufizuara për Administratorin.")}</p>
            </div>
            <span className="security-event-count">{visibleSecurityEvents.length} / {securityEvents.length}</span>
          </div>

          <div className="security-monitoring-filters">
            <input
              type="search"
              value={securitySearch}
              onChange={event => setSecuritySearch(event.target.value)}
              placeholder={t("Kërko sipas përdoruesit, IP-së ose ngjarjes...")}
              aria-label={t("Kërko regjistrat e sigurisë")}
            />
            <select value={securityEventFilter} onChange={event => setSecurityEventFilter(event.target.value)} aria-label={t("Filtro sipas ngjarjes")}>
              <option value="all">{t("Të gjitha ngjarjet")}</option>
              <option value="login_success">login_success</option>
              <option value="login_failed">login_failed</option>
              <option value="login_rate_limited">login_rate_limited</option>
              <option value="mfa_challenge_issued">mfa_challenge_issued</option>
              <option value="mfa_verification_failed">mfa_verification_failed</option>
              <option value="session_revoked">session_revoked</option>
              <option value="logout">logout</option>
            </select>
            <select value={securityResultFilter} onChange={event => setSecurityResultFilter(event.target.value)} aria-label={t("Filtro sipas rezultatit")}>
              <option value="all">{t("Të gjitha rezultatet")}</option>
              <option value="success">{t("Suksese")}</option>
              <option value="failed">{t("Dështime")}</option>
            </select>
          </div>

          <div className="table-scroll security-event-table-wrap">
            <table className="security-event-table">
              <thead><tr>
                <th>{t("Data / Ora")}</th>
                <th>{t("Ngjarja")}</th>
                <th>{t("Përdoruesi")}</th>
                <th>{t("Rezultati")}</th>
                <th>IP</th>
                <th>{t("Shfletuesi / Pajisja")}</th>
                <th>{t("Detajet")}</th>
              </tr></thead>
              <tbody>
                {visibleSecurityEvents.map(item => {
                  let details = {};
                  try { details = item.details_json ? JSON.parse(item.details_json) : {}; } catch {}
                  const detailText = Object.entries(details).map(([key, value]) => key + ": " + String(value)).join(" · ");
                  return <tr key={item.id}>
                    <td>{new Date(item.created_at).toLocaleString(language === "en" ? "en-GB" : "sq-AL", { dateStyle: "medium", timeStyle: "short" })}</td>
                    <td><code className="security-event-type">{item.event_type}</code></td>
                    <td><strong>{item.user_name || item.user_email || (item.user_id ? "User #" + item.user_id : "—")}</strong><small>{item.user_email && item.user_name ? item.user_email : item.user_id ? "ID: " + item.user_id : t("Pa përdorues të lidhur")}</small></td>
                    <td><span className={item.success ? "security-event-result success" : "security-event-result failed"}>{item.success ? t("Sukses") : t("Dështoi")}</span></td>
                    <td>{item.ip_address || "—"}</td>
                    <td><span className="security-event-agent" title={item.user_agent || ""}>{item.user_agent || "—"}</span></td>
                    <td><span className="security-event-details" title={detailText}>{detailText || "—"}</span></td>
                  </tr>;
                })}
                {!visibleSecurityEvents.length && <tr><td colSpan="7" className="empty-cell">{securityEventsBusy ? t("Po ngarkohen regjistrat...") : t("Nuk u gjetën ngjarje sipas filtrave.")}</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="security-monitoring-note">{t("Shënim: regjistrat përmbajnë metadata të hyrjeve dhe veprimeve. Fjalëkalimet, kodet MFA dhe token-et nuk shfaqen këtu.")}</p>
        </article>
      </section>}
      {activePage === "Cilësimet" && <section className="account-settings-page">
        <div className="settings-toolbar">
          <div>
            <span className="eyebrow">{t("KONFIGURIMI I LLOGARISË")}</span>
            <h2>{t("Cilësimet")}</h2>
            <p>{t("Menaxho informacionin e llogarisë dhe shiko preferencat aktive të APAS.")}</p>
          </div>
        </div>

        <div className="settings-layout">
          <article className="panel settings-account-card">
            <div className="settings-section-heading">
              <span className="settings-heading-icon"><CircleUserRound size={19}/></span>
              <div><span className="eyebrow">{t("PROFILI")}</span><h3>{t("Informacioni i llogarisë")}</h3><p>{t("Të dhënat bazë të përdoruesit të identifikuar.")}</p></div>
            </div>
            <div className="settings-identity">
              <div className="settings-avatar">
                {profileAvatars.find(item=>item.key===accountProfile?.profile_avatar_key)
                  ? <span style={{background:profileAvatars.find(item=>item.key===accountProfile?.profile_avatar_key).color}}>{profileAvatars.find(item=>item.key===accountProfile?.profile_avatar_key).emoji}</span>
                  : initials}
              </div>
              <div><h4>{accountProfile?.full_name || fullName}</h4><p>{accountProfile?.role_name || user?.role || t("Përdorues")}</p><span className="settings-status"><i/> {t("Llogari aktive")}</span></div>
            </div>
            <div className="settings-details">
              <div><span>{t("Emri i plotë")}</span><strong>{accountProfile?.full_name || fullName}</strong></div>
              <div><span>{t("Adresa e email-it")}</span><strong>{accountProfile?.email || user?.email || "—"}</strong></div>
              <div><span>{t("Roli në sistem")}</span><strong>{accountProfile?.role_name || user?.role || "—"}</strong></div>
              <div><span>{t(isStudent ? "Fakulteti" : "Departamenti")}</span><strong>{isStudent ? studentProfile?.faculty_name || "—" : accountProfile?.department_name || "—"}</strong></div>
              {isStudent && <div className="settings-detail-wide"><span>{t("Programi i studimit")}</span><strong>{studentProfile?.program_name || "—"}</strong></div>}
            </div>
            <div className="settings-card-actions">
              <button type="button" className="primary-action" onClick={()=>setAvatarPickerOpen(true)}><Star size={15}/> {t("Personalizo avatarin")}</button>
              <span>{t("Avatarët e APAS ruhen në profilin tënd.")}</span>
            </div>
          </article>

          <article className="panel settings-preferences-card">
            <div className="settings-section-heading">
              <span className="settings-heading-icon"><Monitor size={19}/></span>
              <div><span className="eyebrow">{t("PREFERENCAT")}</span><h3>{t("Pamja dhe përdorimi")}</h3><p>{t("Konfigurimi aktual i ndërfaqes së sistemit.")}</p></div>
            </div>
            <div className="settings-preference-row">
              <span className="settings-preference-icon"><Palette size={17}/></span>
              <div><strong>{t("Ngjyra e ndërfaqes")}</strong><small>{t(theme === "dark" ? "Tema e errët" : "Tema e çelët")}</small></div>
              <select className="settings-preference-select" aria-label={t("Ngjyra e ndërfaqes")} value={theme} onChange={event=>setTheme(event.target.value)}>
                <option value="dark">{t("Tema e errët")}</option>
                <option value="light">{t("Tema e çelët")}</option>
              </select>
            </div>
            <div className="settings-preference-row">
              <span className="settings-preference-icon"><Globe2 size={17}/></span>
              <div><strong>{t("Gjuha")}</strong><small>{t(language === "en" ? "Anglisht" : "Shqip")}</small></div>
              <select className="settings-preference-select" aria-label={t("Gjuha")} value={language} onChange={event=>setLanguage(event.target.value)}>
                <option value="sq">{t("Shqip")}</option>
                <option value="en">{t("Anglisht")}</option>
              </select>
            </div>
            <div className="settings-preference-row">
              <span className="settings-preference-icon"><CalendarDays size={17}/></span>
              <div><strong>{t("Viti akademik")}</strong><small>{t("Periudha akademike e shfaqur në panel")}</small></div>
              <span className="settings-value-pill">{currentYear}</span>
            </div>
            <p className="settings-information-note">{t("Preferencat ruhen automatikisht në këtë pajisje dhe zbatohen në të gjithë ndërfaqen e APAS.")}</p>
          </article>

          <article className="panel settings-security-card">
            <div className="settings-section-heading">
              <span className="settings-heading-icon security"><ShieldCheck size={19}/></span>
              <div><span className="eyebrow">{t("SIGURIA")}</span><h3>{t("Sesioni dhe qasja")}</h3><p>{t("Kontrollo llogarinë aktive në këtë pajisje.")}</p></div>
            </div>
            {(isStudent || isProfessor) && <div className="settings-mfa-panel">
              <div className="settings-mfa-heading">
                <div>
                  <strong>{t("Autentifikimi me dy faktorë")}</strong>
                  <p>{t("Shto një shtresë shtesë sigurie në llogarinë tënde.")}</p>
                </div>
                {mfaStatus && <span className={mfaStatus.enabled ? "settings-value-pill" : "settings-neutral-pill"}>
                  {mfaStatus.enabled ? t("Aktiv") : t("Joaktiv")}
                </span>}
              </div>

              {mfaStatusBusy && <p className="settings-mfa-note">{t("Po kontrollohet statusi i MFA-së...")}</p>}
              {mfaError && <div className="form-error" role="alert">{mfaError}</div>}
              {mfaMessage && <div className="success-message" role="status">{t(mfaMessage)}</div>}

              {mfaStatus?.enabled ? <>
                <p className="settings-mfa-note">{t("MFA është aktive. Në hyrjet e ardhshme do të kërkohet edhe kodi nga aplikacioni yt i autentifikimit.")}</p>
                <div className="settings-mfa-count">
                  <span>{t("Kode rikuperimi të mbetura")}</span>
                  <strong>{mfaStatus.recovery_codes_remaining ?? 0}</strong>
                </div>
                {mfaMode === "disable" ? <form className="settings-mfa-form" onSubmit={disableOptionalMfa}>
                  <label>{t("Fjalëkalimi aktual")}</label>
                  <input className="settings-mfa-input" type="password" autoComplete="current-password" value={mfaPassword} onChange={event=>setMfaPassword(event.target.value)} required />
                  <label>{t("Kodi aktual ose kodi i rikuperimit")}</label>
                  <input className="settings-mfa-input" type="text" inputMode="text" autoComplete="one-time-code" value={mfaCode} onChange={event=>setMfaCode(event.target.value)} required />
                  <div className="settings-mfa-actions">
                    <button type="submit" className="primary-action" disabled={mfaActionBusy || !mfaPassword || mfaCode.trim().length < 6}>
                      {mfaActionBusy ? t("Duke verifikuar...") : t("Konfirmo çaktivizimin")}
                    </button>
                    <button type="button" className="secondary-button" onClick={()=>{setMfaMode("idle");setMfaPassword("");setMfaCode("");setMfaError("");}} disabled={mfaActionBusy}>{t("Anulo")}</button>
                  </div>
                </form> : mfaMode !== "recovery" && <button type="button" className="secondary-button" onClick={()=>{setMfaMode("disable");setMfaError("");setMfaMessage("");}}>
                  {t("Çaktivizo MFA-në")}
                </button>}
              </> : <>
                {mfaStatus && mfaMode === "idle" && <div className="settings-mfa-intro">
                  <p>{t("MFA është opsionale për studentët dhe pedagogët. Aktivizoje për të kërkuar një kod shtesë gjatë hyrjes.")}</p>
                  <button type="button" className="primary-action" onClick={()=>{setMfaMode("setup");setMfaError("");setMfaMessage("");}}>
                    <ShieldCheck size={15}/>{t("Konfiguro MFA-në")}
                  </button>
                </div>}

                {mfaMode === "setup" && <form className="settings-mfa-form" onSubmit={beginOptionalMfaSetup}>
                  <p>{t("Për të nisur konfigurimin, konfirmo fjalëkalimin e llogarisë.")}</p>
                  <label>{t("Fjalëkalimi aktual")}</label>
                  <input className="settings-mfa-input" type="password" autoComplete="current-password" value={mfaPassword} onChange={event=>setMfaPassword(event.target.value)} required />
                  <div className="settings-mfa-actions">
                    <button type="submit" className="primary-action" disabled={mfaActionBusy || !mfaPassword}>
                      {mfaActionBusy ? t("Duke përgatitur...") : t("Vazhdo me konfigurimin")}
                    </button>
                    <button type="button" className="secondary-button" onClick={()=>{setMfaMode("idle");setMfaPassword("");setMfaError("");}} disabled={mfaActionBusy}>{t("Anulo")}</button>
                  </div>
                </form>}

                {mfaMode === "enable" && mfaSetup && <div className="settings-mfa-setup">
                  <div className="settings-mfa-qr"><img src={mfaSetup.qr_code_data_uri} alt={t("Kodi QR për konfigurimin e autentifikimit")} /></div>
                  <p>{t("Skano kodin QR me aplikacionin tënd të autentifikimit.")}</p>
                  <label>{t("Çelësi manual")}</label>
                  <code>{mfaSetup.manual_secret}</code>
                  <form className="settings-mfa-form" onSubmit={enableOptionalMfa}>
                    <label>{t("Fjalëkalimi aktual")}</label>
                    <input className="settings-mfa-input" type="password" autoComplete="current-password" value={mfaPassword} onChange={event=>setMfaPassword(event.target.value)} required />
                    <label>{t("Kodi 6-shifror nga aplikacioni")}</label>
                    <input className="settings-mfa-input" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={mfaCode} onChange={event=>setMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required />
                    <div className="settings-mfa-actions">
                      <button type="submit" className="primary-action" disabled={mfaActionBusy || !mfaPassword || mfaCode.length !== 6}>
                        {mfaActionBusy ? t("Duke verifikuar...") : t("Verifiko dhe aktivizo")}
                      </button>
                      <button type="button" className="secondary-button" onClick={()=>{setMfaMode("idle");setMfaSetup(null);setMfaPassword("");setMfaCode("");setMfaError("");}} disabled={mfaActionBusy}>{t("Anulo")}</button>
                    </div>
                  </form>
                </div>}
              </>}

              {mfaMode === "recovery" && mfaRecoveryCodes.length > 0 && <div className="settings-mfa-recovery">
                <strong>{t("Ruaj kodet e rikuperimit")}</strong>
                <p>{t("Këto kode shfaqen vetëm një herë. Ruaji në një vend të sigurt.")}</p>
                <div className="settings-mfa-recovery-grid">
                  {mfaRecoveryCodes.map(code=><code key={code}>{code}</code>)}
                </div>
                <button type="button" className="primary-action" onClick={()=>{setMfaRecoveryCodes([]);setMfaMode("idle");}}>
                  {t("I ruajta kodet")}
                </button>
              </div>}
            </div>}
            <div className="settings-security-info">
              <div><strong>{t("Sesioni aktual")}</strong><span><i/> {t("I identifikuar")}</span></div>
              <p>{t("Dalja nga llogaria mbyll sesionin aktual dhe heq kredencialin e ruajtur për këtë sesion të shfletuesit.")}</p>
            </div>
            <div className="settings-session-heading">
              <strong>{t("Sesione aktive")}</strong>
              <button type="button" className="secondary-button" onClick={() => refreshSessions()} disabled={sessionsBusy}>
                <RefreshCw size={14}/>{sessionsBusy ? t("Duke ngarkuar...") : t("Rifresko")}
              </button>
            </div>
            {sessionsError && <div className="form-error" role="alert">{sessionsError}</div>}
            <div className="settings-session-list">
              {sessions.map(item => <div className="settings-preference-row" key={item.session_id}>
                <span className="settings-preference-icon"><ShieldCheck size={16}/></span>
                <div className="settings-session-details">
                  <strong>{item.is_current ? t("Kjo pajisje · sesioni aktual") : t("Sesioni tjetër")}</strong>
                  <small>{t("Hyrja")}: {new Date(item.created_at).toLocaleString(language === "en" ? "en-GB" : "sq-AL", { dateStyle: "medium", timeStyle: "short" })}</small>
                  <small>{item.ip_address ? "IP: " + item.ip_address : ""}{item.user_agent ? " · " + item.user_agent : ""}</small>
                </div>
                {!item.is_current && <button type="button" className="secondary-button" onClick={() => revokeSession(item.session_id)} disabled={revokingSessionId === item.session_id}>
                  {revokingSessionId === item.session_id ? t("Duke revokuar...") : t("Revoko")}
                </button>}
              </div>)}
              {!sessionsBusy && sessions.length === 0 && <p className="admin-table-note">{t("Nuk ka sesione aktive për t’u shfaqur.")}</p>}
            </div>
            <button type="button" className="settings-logout-button" onClick={logout}><LogOut size={15}/> {t("Dil nga APAS")}</button>
          </article>
        </div>
      </section>}
      {activePage === "Njoftimet" && <section className="announcements-page">
        <div className="announcements-toolbar">
          <div className="announcements-heading-copy">
            <span className="eyebrow">{t("QENDRA E KOMUNIKIMIT AKADEMIK")}</span>
            <h2>{t("Njoftimet akademike")}</h2>
            <p>{isStudent
              ? t("Ndiq njoftimet dhe informacionet e rëndësishme për studimet e tua.")
              : isProfessor
                ? t("Komuniko me studentët e regjistruar në lëndët që të janë caktuar.")
                : t("Publiko dhe menaxho komunikimet akademike për studentët dhe stafin.")}</p>
          </div>
          <button className="secondary-action announcements-refresh" onClick={loadAnnouncements} disabled={announcementBusy}>
            <RefreshCw size={15} className={announcementBusy ? "spin" : ""}/>
            {announcementBusy ? t("Duke rifreskuar...") : t("Përditëso njoftimet")}
          </button>
        </div>

        <div className="announcements-overview" aria-label={t("Përmbledhje e njoftimeve")}>
          <article className="announcement-stat-card">
            <span className="announcement-stat-icon"><Bell size={19}/></span>
            <div><span>{t("Njoftime të disponueshme")}</span><strong>{announcements.length}</strong><small>{t("Njoftime për llogarinë tënde")}</small></div>
          </article>
          <article className="announcement-stat-card">
            <span className="announcement-stat-icon important"><Activity size={19}/></span>
            <div><span>{t("Njoftime të rëndësishme")}</span><strong>{announcements.filter(item=>item.priority==="IMPORTANT").length}</strong><small>{t("Informacione me përparësi")}</small></div>
          </article>
          <article className="announcement-stat-card">
            <span className="announcement-stat-icon course"><BookOpen size={19}/></span>
            <div><span>{t("Njoftime për lëndë")}</span><strong>{announcements.filter(item=>item.course_id != null).length}</strong><small>{t("Komunikime të lidhura me lëndët")}</small></div>
          </article>
        </div>

        {(isProfessor || isAdmin || isDirector) && <form className="panel announcement-compose" onSubmit={publishAnnouncement}>
          <div className="announcement-compose-heading">
            <span className="announcement-compose-icon"><Bell size={19}/></span>
            <div>
              <span className="eyebrow">{t("KOMUNIKIM I RI")}</span>
              <h3>{t("Krijo njoftim")}</h3>
              <p>{isProfessor
                ? t("Njoftimi do t'u shfaqet studentëve të regjistruar në lëndën e zgjedhur.")
                : t("Shkruaj një njoftim të përgjithshëm ose cakto një lëndë për audiencën përkatëse.")}</p>
            </div>
          </div>
          {announcementMessage && <div className="success-message" role="status">{announcementMessage}</div>}
          <div className="announcement-compose-fields">
            <label>{t("Titulli i njoftimit")}
              <input required minLength="4" maxLength="180" value={announcementForm.title} onChange={e=>setAnnouncementForm(v=>({...v,title:e.target.value}))} placeholder={t("p.sh. Njoftim për zhvillimin e leksionit")}/>
            </label>
            <label>{t("Përmbajtja")}
              <textarea required minLength="5" maxLength="4000" rows="4" value={announcementForm.body} onChange={e=>setAnnouncementForm(v=>({...v,body:e.target.value}))} placeholder={t("Shkruaj informacionin që dëshiron të komunikosh...")}/>
            </label>
            <div className="announcement-form-row">
              <label>{t("Audienca / Lënda")}
                <select required={isProfessor} value={announcementForm.course_id} onChange={e=>setAnnouncementForm(v=>({...v,course_id:e.target.value}))}>
                  {isProfessor
                    ? <option value="" disabled>{t("Zgjidh lëndën ku je caktuar")}</option>
                    : <option value="">{t("Njoftim i përgjithshëm")}</option>}
                  {announcementCourses.map(item=><option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
                </select>
              </label>
              <label>{t("Niveli i rëndësisë")}
                <select value={announcementForm.priority} onChange={e=>setAnnouncementForm(v=>({...v,priority:e.target.value}))}>
                  <option value="NORMAL">{t("Normal")}</option>
                  <option value="IMPORTANT">{t("I rëndësishëm")}</option>
                </select>
              </label>
            </div>
          </div>
          {isProfessor && !announcementCourses.length && <p className="admin-table-note">{t("Nuk ke ende lëndë të caktuara për publikimin e njoftimeve.")}</p>}
          <div className="announcement-compose-actions">
            <span>{t("Fushat me * janë të detyrueshme.")}</span>
            <button className="primary-action" type="submit" disabled={announcementBusy || (isProfessor && !announcementCourses.length)}>
              <Bell size={15}/>{announcementBusy ? t("Duke publikuar...") : t("Publiko njoftimin")}
            </button>
          </div>
        </form>}

        {announcementError && <div className="form-error" role="alert">{announcementError}</div>}

        <div className="announcement-list-heading">
          <div>
            <span className="eyebrow">{t("PËRDITËSIMET E FUNDIT")}</span>
            <h3>{t("Njoftimet e tua")}</h3>
            <p>{announcements.length
              ? t("Informacionet më të fundit të publikuara për llogarinë tënde.")
              : t("Njoftimet do të shfaqen këtu pasi të publikohen.")}</p>
          </div>
          <span className="announcement-count">{announcements.length} {t("gjithsej")}</span>
        </div>

        {announcements.length > 0 && <div className="announcement-list">
          {announcements.map(item=><article className="panel announcement-card" key={item.id}>
            <div className="announcement-card-top">
              <span className={item.priority==="IMPORTANT"?"announcement-priority important":"announcement-priority"}>
                {item.priority==="IMPORTANT" ? <><Activity size={12}/> {t("I RËNDËSISHËM")}</> : <><Bell size={12}/> {t("NJOFTIM AKADEMIK")}</>}
              </span>
              <time dateTime={item.published_at}><CalendarDays size={13}/>{new Date(item.published_at).toLocaleString(language === "en" ? "en-GB" : "sq-AL",{dateStyle:"medium",timeStyle:"short"})}</time>
            </div>
            <h3>{item.title}</h3>
            <p>{item.body}</p>
            <div className="announcement-meta">
              <span className="announcement-meta-course"><BookOpen size={14}/>{item.course_name || "Njoftim i përgjithshëm"}</span>
              <span><CircleUserRound size={14}/>{item.author_name}</span>
            </div>
          </article>)}
        </div>}

        {announcementBusy && !announcements.length && <div className="panel announcement-empty announcement-loading">
          <span className="announcement-empty-icon"><RefreshCw size={25} className="spin"/></span>
          <h3>{t("Po ngarkohen njoftimet")}</h3>
          <p>{t("Po marrim përditësimet akademike për llogarinë tënde.")}</p>
        </div>}
        {!announcementBusy && !announcementError && !announcements.length && <div className="panel announcement-empty">
          <span className="announcement-empty-icon"><Bell size={25}/></span>
          <h3>{t("Nuk ka ende njoftime")}</h3>
          <p>{isStudent
            ? t("Nuk ka njoftime të publikuara për lëndët ku je i regjistruar. Kontrollo sërish më vonë për përditësime.")
            : t("Kur të publikohet një njoftim i ri, ai do të shfaqet automatikisht në këtë hapësirë.")}</p>
        </div>}
      </section>}
      {avatarPickerOpen && <div className="modal-backdrop" role="presentation" onClick={event=>{if(event.target===event.currentTarget)setAvatarPickerOpen(false);}}>
        <section className="modal-card avatar-picker-modal" role="dialog" aria-modal="true" aria-labelledby="avatar-picker-title">
          <div className="modal-header"><div><span className="eyebrow">{t("PERSONALIZO PROFILIN")}</span><h2 id="avatar-picker-title">{t("Zgjidh avatarin tënd")}</h2><p>{t("Avatarët e APAS ruhen në profilin tënd.")}</p></div><button type="button" className="modal-close" onClick={()=>setAvatarPickerOpen(false)}>×</button></div>
          <div className="avatar-gallery">
            {profileAvatars.map(avatar=><button type="button" key={avatar.key} className={"avatar-choice "+(accountProfile?.profile_avatar_key===avatar.key?"selected":"")} onClick={()=>saveStudentAvatar(avatar.key)} disabled={avatarBusy}>
              <span className="avatar-choice-image" style={{background:avatar.color}}>{avatar.emoji}</span><span>{avatar.label}</span>
            </button>)}
          </div>
          <div className="avatar-picker-footer"><button type="button" className="secondary-button" onClick={()=>saveStudentAvatar(null)} disabled={avatarBusy}>{t("Përdor inicialet")}</button><span>{avatarBusy?"Duke ruajtur...":"Përzgjedhja ruhet automatikisht."}</span></div>
        </section>
      </div>}
      {activePage === "Profili Im" && !isStudent && <section className="student-profile-layout">
        <article className="panel student-profile-hero">
          <div className="student-profile-cover" />
          <div className="student-profile-identity">
            <div className="student-profile-photo-wrap">
              {accountProfile?.profile_avatar_key && profileAvatars.some(item=>item.key===accountProfile.profile_avatar_key)
                ? <div className="student-profile-photo student-profile-avatar" style={{background:profileAvatars.find(item=>item.key===accountProfile.profile_avatar_key).color}}>{profileAvatars.find(item=>item.key===accountProfile.profile_avatar_key).emoji}</div>
                : <div className="student-profile-photo student-profile-photo-placeholder">{(accountProfile?.full_name||fullName).trim().split(/\\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()}</div>}
              <button type="button" className="profile-avatar-action" title="Zgjidh avatar nga APAS" onClick={()=>setAvatarPickerOpen(true)}><Star size={15}/></button>
            </div>
            <div className="student-profile-name"><span className="eyebrow">{t("PROFILI I LLOGARISË")}</span><h2>{accountProfile?.full_name||fullName}</h2><p>{accountProfile?.role_name||user?.role||"Përdorues"}</p><span className="student-profile-status"><i/> {t("Llogari aktive")}</span></div>
          </div>
          <div className="student-profile-photo-note">{t("Zgjidh një avatar nga galeria e APAS ose përdor inicialet.")}</div>
        </article>
        <section className="panel student-profile-section">
          <div className="student-profile-section-heading"><div><span className="eyebrow">{t("TË DHËNAT E LLOGARISË")}</span><h3>{t("Informacion personal")}</h3></div><CircleUserRound size={20}/></div>
          <div className="student-profile-info-grid"><div><span>{t("Emri i plotë")}</span><strong>{accountProfile?.full_name||fullName}</strong></div><div><span>Email</span><strong>{accountProfile?.email||user?.email||"—"}</strong></div><div><span>{t("Roli në sistem")}</span><strong>{accountProfile?.role_name||user?.role||"—"}</strong></div>{(accountProfile?.role_name==="Professor"||accountProfile?.role_name==="AcademicDirector")&&<div><span>{t("Departamenti")}</span><strong>{accountProfile?.department_name||"Nuk është caktuar"}</strong></div>}{accountProfile?.role_name==="Administrator"&&<div><span>{t("Fusha e aksesit")}</span><strong>{t("Administrimi i sistemit APAS")}</strong></div>}</div>
        </section>
      </section>}
      {activePage === "Profili Im" && isStudent && <section className="student-profile-layout">
        <article className="panel student-profile-hero">
          <div className="student-profile-cover" />
          <div className="student-profile-identity">
            <div className="student-profile-photo-wrap">
              {profilePhotoPreview
                ? <img className="student-profile-photo" src={profilePhotoPreview} alt="Foto e profilit" />
                : studentProfile?.profile_avatar_key && profileAvatars.find(item => item.key === studentProfile.profile_avatar_key)
                  ? <div className="student-profile-photo student-profile-avatar" style={{background:profileAvatars.find(item => item.key === studentProfile.profile_avatar_key).color}}>{profileAvatars.find(item => item.key === studentProfile.profile_avatar_key).emoji}</div>
                  : <div className="student-profile-photo student-profile-photo-placeholder">{(studentProfile?.full_name||fullName).trim().split(/\\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()}</div>}
              <button type="button" className="profile-avatar-action" title="Zgjidh avatar nga APAS" onClick={()=>setAvatarPickerOpen(true)}><Star size={15}/></button>
              <label className="profile-photo-action" title="Zgjidh foto profili">
                <Camera size={16}/>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event=>{
                  const file=event.target.files?.[0];
                  if(!file)return;
                  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){setDataError("Zgjidh një foto JPG, PNG ose WEBP deri në 5 MB.");event.target.value="";return;}
                  const reader=new FileReader();
                  reader.onload=()=>setProfilePhotoPreview(String(reader.result||""));
                  reader.readAsDataURL(file);
                  setDataError("");
                }}/>
              </label>
            </div>
            <div className="student-profile-name">
              <span className="eyebrow">{t("PROFILI STUDENTOR")}</span>
              <h2>{studentProfile?.full_name || fullName}</h2>
              <p>{studentProfile?.program_name || "Programi i studimit"} <span>·</span> {studentProfile?.degree_level || "Student"}</p>
              <span className="student-profile-status"><i/> {t("Llogari aktive")}</span>
            </div>
          </div>
          <div className="student-profile-photo-note">{t("Foto personale ose avatar nga galeria APAS · JPG, PNG ose WEBP deri në 5 MB")}</div>
        </article>
        <section className="panel student-profile-section">
          <div className="student-profile-section-heading"><div><span className="eyebrow">{t("TË DHËNAT E LLOGARISË")}</span><h3>{t("Informacion personal")}</h3></div><CircleUserRound size={20}/></div>
          <div className="student-profile-info-grid">
            <div><span>Email</span><strong>{studentProfile?.email || user?.email || "—"}</strong></div>
            <div><span>{t("Numri i studentit")}</span><strong>{studentProfile?.student_number || "—"}</strong></div>
            <div><span>{t("Viti i regjistrimit")}</span><strong>{studentProfile?.enrollment_year || "—"}</strong></div>
            <div><span>{t("Niveli i studimit")}</span><strong>{studentProfile?.degree_level || "—"}</strong></div>
          </div>
        </section>
        <section className="panel student-profile-section">
          <div className="student-profile-section-heading"><div><span className="eyebrow">{t("TË DHËNAT AKADEMIKE")}</span><h3>{t("Programi i studimit")}</h3></div><GraduationCap size={21}/></div>
          <div className="student-profile-program"><span>{t("PROGRAMI")}</span><strong>{studentProfile?.program_name || "—"}</strong></div>
          <div className="student-profile-info-grid">
            <div><span>{t("Fakulteti")}</span><strong>{studentProfile?.faculty_name || "—"}</strong></div>
            <div><span>{t("Departamenti")}</span><strong>{studentProfile?.department_name || "—"}</strong></div>
          </div>
        </section>
      </section>}
      {activePage === "Notat e Mia" && <section className="panel enrollments-panel">
        <div className="enrollment-toolbar">
          <div><h2>{t("Lëndët e regjistruara")}</h2><p>{enrollments.length} lëndë gjithsej</p></div>
          <select value={semesterFilter} onChange={e=>setSemesterFilter(e.target.value)} aria-label="Filtro sipas semestrit">
            <option value="all">{t("Të gjitha semestrat")}</option>
            {[...new Set(enrollments.map(item=>item.semester_number))].sort((a,b)=>a-b).map(n=><option key={n} value={String(n)}>Semestri {n}</option>)}
          </select>
        </div>
        <div className="table-scroll"><table className="enrollment-table"><thead><tr><th>{t("Kodi")}</th><th>{t("Lënda")}</th><th>{t("ECTS")}</th><th>{t("Viti akademik")}</th><th>{t("Semestri")}</th><th>{t("Nota")}</th><th>{t("Statusi")}</th></tr></thead>
          <tbody>{enrollments.filter(item=>semesterFilter==="all"||String(item.semester_number)===semesterFilter).map(item=><tr key={item.enrollment_id}>
            <td>{item.course_code}</td><td><b>{item.course_name}</b></td><td>{item.credits}</td><td>{item.academic_year}</td><td>{item.semester_number}</td>
            <td>{item.grade ?? "—"}</td><td><span className={"status-pill "+(item.status==="Kaluar"?"passed":item.status==="Pa kaluar"?"failed":"pending")}>{item.status}</span></td>
          </tr>)}
          {enrollments.length===0&&<tr><td colSpan="7" className="empty-cell">{t("Nuk ka regjistrime për t'u shfaqur.")}</td></tr>}</tbody></table></div>
      </section>}
      {activePage === "Dashboard" && <>
      <section className="metrics">
        <Metric icon={GraduationCap} label="Mesatarja e ponderuar" value={summary?.weighted_average ?? "—"} detail="Llogaritur sipas krediteve ECTS" tone="navy"/>
        <Metric icon={Star} label={t("ECTS të fituara")} value={summary?.earned_credits ?? "—"} detail={t("Kredite nga lëndët e kaluara")} tone="purple"/>
        <Metric icon={BookOpen} label={t("Lëndë me notë")} value={summary?.graded_courses ?? "—"} detail={t("Lëndë të vlerësuara")} tone="green"/>
        <Metric icon={ClipboardList} label={t("Lëndë pa notë")} value={summary?.ungraded_courses ?? "—"} detail={t("Në pritje të vlerësimit")} tone="orange"/>
      </section>
      <section className="charts">
        <article className="panel"><div className="panel-title"><TrendingUp/><div><h2>{t("Ecuria akademike")}</h2><p>{t("Mesatarja sipas semestrave")}</p></div></div>
          <div className="area-chart">{chartSemesters.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={chartSemesters}><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3478d4" stopOpacity={.25}/><stop offset="100%" stopColor="#3478d4" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#263750" strokeDasharray="4 5"/><XAxis dataKey="semester" tick={{fill:"#91A3BA",fontSize:10}} axisLine={{stroke:"#30445F"}} tickLine={{stroke:"#30445F"}}/><YAxis domain={[4,10]} tick={{fill:"#91A3BA",fontSize:10}} axisLine={{stroke:"#30445F"}} tickLine={{stroke:"#30445F"}}/><Tooltip contentStyle={{background:"#17263C",border:"1px solid #304764",borderRadius:10,color:"#E6EDF7",boxShadow:"0 10px 30px #0005"}} labelStyle={{color:"#E6EDF7"}} itemStyle={{color:"#BFDBFE"}}/><Area type="monotone" dataKey="average" name="Mesatarja" stroke="#60A5FA" strokeWidth={3} fill="url(#fill)"/></AreaChart></ResponsiveContainer>:<div className="empty-chart">{t("Nuk ka ende nota të mjaftueshme për të paraqitur ecurinë.")}</div>}</div>
        </article>
        <article className="panel"><div className="panel-title"><ChartNoAxesCombined/><div><h2>{t("Shpërndarja e notave")}</h2><p>{t("Numri i notave sipas vlerës")}</p></div></div>
          <div className="distribution">{gradeDistribution.length ? <><div className="donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={gradeDistribution} dataKey="value" innerRadius="62%" outerRadius="88%" paddingAngle={3}>{gradeDistribution.map(g=><Cell key={g.name} fill={g.color}/>)}</Pie><Tooltip contentStyle={{background:"#17263C",border:"1px solid #304764",borderRadius:10,color:"#E6EDF7",boxShadow:"0 10px 30px #0005"}} labelStyle={{color:"#E6EDF7"}} itemStyle={{color:"#BFDBFE"}}/></PieChart></ResponsiveContainer><b>{grades.length}<small>{t("Nota")}</small></b></div><div className="legend">{gradeDistribution.map(g=><span key={g.name}><i style={{background:g.color}}/>{g.name} · {g.value}</span>)}</div></>:<div className="empty-chart">{t("Notat do të shfaqen këtu pasi të regjistrohen.")}</div>}</div>
        </article>
      </section>
      <section className="panel upcoming-exams-panel">
        <div className="panel-title"><CalendarDays/><div><h2>{t("Provimet e ardhshme")}</h2><p>{t("Provimet e publikuara për lëndët ku je i regjistruar")}</p></div></div>
        {upcomingExams.length ? <div className="table-scroll"><table><thead><tr><th>{t("Data")}</th><th>{t("Lënda")}</th><th>{t("Lloji")}</th><th>{t("Ora")}</th><th>{t("Salla")}</th></tr></thead><tbody>{upcomingExams.slice(0, 6).map(exam => <tr key={exam.id}><td><b>{new Date(exam.exam_date + "T00:00:00").toLocaleDateString(language === "en" ? "en-GB" : "sq-AL")}</b></td><td><b>{exam.course_name}</b><small>{exam.course_code}</small></td><td>{({ MIDTERM: t("Parcial"), FINAL: t("Final"), MAKEUP: t("Riprovim"), OTHER: t("Tjetër") })[exam.exam_type] || exam.exam_type}</td><td>{String(exam.start_time || "").slice(0, 5)}–{String(exam.end_time || "").slice(0, 5)}</td><td>{exam.room}</td></tr>)}</tbody></table></div> : <div className="empty-chart">{t("Nuk ka provime të ardhshme të publikuara.")}</div>}
      </section>
      <section className="bottom">
        <article className="panel program-progress-panel"><div className="panel-title"><Target/><div><h2>{t("Progresi drejt përfundimit")}</h2><p>{programProgress?.program_name || "Programi i studimit"} · {programProgress?.degree_level || ""}</p></div></div>
          <div className="progress"><div className="ring" role="img" aria-label={t("Kredite të përfunduara") + ": " + (programProgress?.completion_percent ?? 0) + "%"} style={{ "--completion": Math.min(100, Math.max(0, Number(programProgress?.completion_percent) || 0)) + "%" }}><span>{Math.round(Number(programProgress?.completion_percent) || 0)}<small>%</small></span></div><div><b>{programProgress?.earned_credits ?? 0} / {programProgress?.total_program_credits ?? 0} ECTS</b><p>{programProgress?.remaining_credits ?? 0} ECTS të mbetura për t'u përfunduar sipas katalogut aktual të programit.</p></div></div>
          <div className="progress-stats"><span><b>{programProgress?.completed_courses ?? 0}</b> {t("Lëndë të përfunduara")}</span><span><b>{programProgress?.failed_courses ?? 0}</b> {t("Pa kaluar")}</span><span><b>{programProgress?.pending_courses ?? 0}</b> {t("Në pritje")}</span><span><b>{programProgress?.not_enrolled_courses ?? 0}</b> {t("Pa regjistrim")}</span></div>
          <div className="table-scroll"><table><thead><tr><th>{t("Kodi")}</th><th>{t("Lënda")}</th><th>{t("ECTS")}</th><th>{t("Semestri")}</th><th>{t("Statusi")}</th></tr></thead><tbody>{(programProgress?.courses || []).slice(0, showAllProgramCourses ? undefined : 6).map(course=><tr key={course.course_id}><td>{course.course_code}</td><td><b>{course.course_name}</b></td><td>{course.credits}</td><td>{course.semester_number}</td><td><span className={"status-pill "+(course.status==="Përfunduar"?"passed":course.status==="Pa kaluar"?"failed":"pending")}>{course.status}</span></td></tr>)}{!programProgress?.courses?.length&&<tr><td colSpan="5" className="empty-cell">{t("Nuk ka lëndë të regjistruara në katalogun e këtij programi.")}</td></tr>}</tbody></table></div>{(programProgress?.courses?.length || 0)>6&&<button type="button" className="show-more-button" onClick={()=>setShowAllProgramCourses(value=>!value)}>{showAllProgramCourses ? t("Shfaq më pak") : t("Shfaq të gjitha lëndët (")+programProgress.courses.length+")"}</button>}
          <p className="progress-note">Llogaritja bazohet në katalogun e lëndëve të regjistruara në APAS. Përqindja pasqyron kreditet e kaluara kundrejt totalit të krediteve të katalogut.</p>
        </article>
        <article className="panel facts"><div className="panel-title"><ClipboardList/><div><h2>{t("Të dhënat kryesore")}</h2><p>{t("Gjendja akademike")}</p></div></div><p>{t("Regjistrime totale")} <b>{summary?.total_enrollments ?? "—"}</b></p><p>{t("Kredite të vlerësuara")} <b>{summary?.graded_credits ?? "—"}</b></p><p>{t("Numri i studentit")} <b>{summary?.student_number ?? "—"}</b></p></article>
        <article className="panel grades"><div className="panel-title"><Star/><div><h2>{t("Notat e mia")}</h2><p>{t("Rezultatet e regjistruara")}</p></div></div><div className="table-scroll"><table><thead><tr><th>{t("Lënda")}</th><th>{t("Notë")}</th><th>{t("Semestri")}</th></tr></thead><tbody>{recentGrades.length ? recentGrades.slice(0,6).map(g=><tr key={g.id}><td><b>{g.course_name}</b><small>{g.course_code}</small></td><td><em>{g.value}</em></td><td>{g.semester_number}</td></tr>):<tr><td colSpan="3" className="empty-cell">{t("Nuk ka ende nota të regjistruara.")}</td></tr>}</tbody></table></div></article>
      </section>
      </>}
      <footer>{t("APAS · Academic Performance Analytics System")} <span>{t("Të dhëna të marra nga APAS API")}</span></footer>
    </main>
  </div>;
}