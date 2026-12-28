import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AcademicPlanning from "./components/AcademicPlanning";
import StudentGroups from "./components/StudentGroups";
import ActionIconButton from "./components/ActionIconButton";
import { translate } from "./i18n";
import {
  Activity, Bell, BookOpen, CalendarDays, ChartNoAxesCombined, ChevronDown, Clock3, CheckCircle2, FileText,
  CircleUserRound, Users, ClipboardList, GraduationCap, LayoutDashboard, LogOut, Camera, Download,
  Settings, Menu, X, Star, Target, TrendingUp, LockKeyhole, Mail, RefreshCw,
  Palette, Globe2, Monitor, ShieldCheck, Plus, XCircle
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from "recharts";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";
const nav = [
  ["Dashboard", LayoutDashboard], ["Notat e Mia", BookOpen],
  ["Orari Mësimor", CalendarDays], ["Provimet", ClipboardList],
  ["Profili Im", CircleUserRound], ["Analiza Akademike", ChartNoAxesCombined], ["Njoftimet", Bell]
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

async function fetchAllPages(path, token, pageSize = 100) {
  const allRows = [];
  let skip = 0;

  while (true) {
    const separator = path.includes("?") ? "&" : "?";
    const page = await apiRequest(path + separator + "skip=" + skip + "&limit=" + pageSize, token);
    const rows = Array.isArray(page) ? page : [];
    allRows.push(...rows);

    if (rows.length < pageSize) break;
    skip += pageSize;
  }

  return allRows;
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
  const [studentProfile, setStudentProfile] = useState(null);
  const [studentAcademicHistory, setStudentAcademicHistory] = useState([]);
  const [studentAcademicHistoryError, setStudentAcademicHistoryError] = useState("");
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
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({ full_name: "", email: "", password: "", role_name: "Student", program_id: "", department_id: "", student_number: "", enrollment_year: "2026" });
  const [adminSearch, setAdminSearch] = useState("");
  const [adminSemester, setAdminSemester] = useState("all");
  const [adminProgram, setAdminProgram] = useState("all");
  const [userAdminSearch, setUserAdminSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");
  const [userStatusFilter, setUserStatusFilter] = useState("all");
  const [userProgramFilter, setUserProgramFilter] = useState("all");
  const [userYearFilter, setUserYearFilter] = useState("all");
  const [userDepartmentFilter, setUserDepartmentFilter] = useState("all");
  const [enrollmentModal, setEnrollmentModal] = useState(null);
  const [deleteEnrollment, setDeleteEnrollment] = useState(null);
  const [enrollmentForm, setEnrollmentForm] = useState({ student_id: "", course_id: "", semester_id: "" });
  const [enrollmentBusy, setEnrollmentBusy] = useState(false);
  const [enrollmentMessage, setEnrollmentMessage] = useState("");
  const [enrollmentError, setEnrollmentError] = useState("");
  const [studentImportFile, setStudentImportFile] = useState(null);
  const [studentImportResult, setStudentImportResult] = useState(null);
  const [academicHistoryFile, setAcademicHistoryFile] = useState(null);
  const [academicHistoryImportResult, setAcademicHistoryImportResult] = useState(null);
  const [historicalEnrollmentFile, setHistoricalEnrollmentFile] = useState(null);
  const [historicalEnrollmentImportResult, setHistoricalEnrollmentImportResult] = useState(null);
  const [activePage, setActivePage] = useState(() => sessionStorage.getItem("apas_active_page") || "Dashboard");
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [desktopNavigation, setDesktopNavigation] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1101px)").matches);
  const navigationTriggerRef = useRef(null);
  const navigationCloseRef = useRef(null);
  const navigationDrawerRef = useRef(null);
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
  const [announcements, setAnnouncements] = useState([]);
  const [announcementCourses, setAnnouncementCourses] = useState([]);
  const [announcementGroups, setAnnouncementGroups] = useState([]);
  const [announcementBusy, setAnnouncementBusy] = useState(false);
  const [announcementError, setAnnouncementError] = useState("");
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [announcementForm, setAnnouncementForm] = useState({ title: "", body: "", course_id: "", group_id: "", priority: "NORMAL" });
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("apas_theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language === "en" ? "en" : "sq";
    localStorage.setItem("apas_language", language);
  }, [language]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1101px)");
    const handleNavigationBreakpoint = event => {
      setDesktopNavigation(event.matches);
      if (event.matches) setNavigationOpen(false);
    };

    setDesktopNavigation(mediaQuery.matches);
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", handleNavigationBreakpoint);
      return () => mediaQuery.removeEventListener("change", handleNavigationBreakpoint);
    }
    mediaQuery.addListener(handleNavigationBreakpoint);
    return () => mediaQuery.removeListener(handleNavigationBreakpoint);
  }, []);

  useEffect(() => {
    if (!navigationOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    const handleDrawerKeys = event => {
      if (event.key === "Escape") {
        setNavigationOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(
        navigationDrawerRef.current?.querySelectorAll('a[href], button:not([disabled])') || []
      ).filter(element => element.tabIndex >= 0);
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const focusIsInsideDrawer = navigationDrawerRef.current?.contains(document.activeElement);

      if (!focusIsInsideDrawer) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.body.style.overflow = "hidden";
    navigationCloseRef.current?.focus();
    window.addEventListener("keydown", handleDrawerKeys);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleDrawerKeys);
      navigationTriggerRef.current?.focus();
    };
  }, [navigationOpen]);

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
    setStudentAcademicHistory([]);
    setStudentAcademicHistoryError("");
    setAccountProfile(null);
    setProfessorAssignments([]);
    setDirectorDashboard(null);
    setAnnouncements([]);
    setAnnouncementCourses([]);
    setAnnouncementModalOpen(false);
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
    setStudentImportFile(null);
    setStudentImportResult(null);
    setAcademicHistoryFile(null);
    setAcademicHistoryImportResult(null);
    setHistoricalEnrollmentFile(null);
    setHistoricalEnrollmentImportResult(null);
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
  }, [token]);

  const loadDashboard = useCallback(async (activeToken) => {
    setLoadingData(true);
    setDataError("");
    try {
      const me = await apiRequest("/auth/me", activeToken);
      setUser(me);
      const accountData = await apiRequest("/users/me/profile", activeToken);
      setAccountProfile(accountData);
      const roleName = typeof me.role === "string" ? me.role : me.role?.name;
      if (roleName !== "Student") {
        setStudentAcademicHistory([]);
        setStudentAcademicHistoryError("");
      }
      if (roleName === "Administrator") {
        const savedPage = sessionStorage.getItem("apas_active_page");
        setActivePage(["Regjistrimet", "Përdoruesit", "Grupet Studentore", "Caktimet", "Orari Mësimor", "Provimet", "Profili Im", "Njoftimet", "Cilësimet", "Monitorimi i Sigurisë"].includes(savedPage) ? savedPage : "Regjistrimet");
        const [allEnrollments, students, courses, semesters, users, programs, departments, professors, directors] = await Promise.all([
          apiRequest("/enrollments?limit=100", activeToken),
          fetchAllPages("/students", activeToken),
          apiRequest("/courses", activeToken),
          apiRequest("/semesters", activeToken),
          fetchAllPages("/users", activeToken),
          apiRequest("/programs", activeToken),
          apiRequest("/departments", activeToken),
          fetchAllPages("/professors", activeToken),
          fetchAllPages("/academic-directors", activeToken)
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
        setActivePage(["Dashboard", "Notat e Mia", "Orari Mësimor", "Provimet", "Profili Im", "Analiza Akademike", "Njoftimet", "Cilësimet"].includes(savedPage) ? savedPage : "Dashboard");
        setStudentAcademicHistoryError("");
        const [academicSummary, progressData, semesterData, gradeData, enrollmentData, profileData, historyResult] = await Promise.all([
          apiRequest("/students/me/academic-summary", activeToken),
          apiRequest("/students/me/progress", activeToken),
          apiRequest("/students/me/semester-performance", activeToken),
          fetchAllStudentGrades(activeToken),
          apiRequest("/students/me/enrollments", activeToken),
          apiRequest("/students/me/profile", activeToken),
          apiRequest("/students/me/academic-history", activeToken)
            .then(data => ({ data }))
            .catch(err => ({ error: err.message || "Historiku akademik nuk u ngarkua." }))
        ]);
        setSummary(academicSummary);
        setProgramProgress(progressData);
        setPerformance(semesterData.semesters || []);
        setGrades(gradeData || []);
        setEnrollments(enrollmentData.enrollments || []);
        setStudentProfile(profileData);
        setStudentAcademicHistory(Array.isArray(historyResult.data) ? historyResult.data : []);
        setStudentAcademicHistoryError(historyResult.error || "");
      } else if (roleName === "Professor") {
        const savedPage = sessionStorage.getItem("apas_active_page");
        setActivePage(["Lëndët e Mia", "Orari Mësimor", "Provimet", "Profili Im", "Njoftimet", "Cilësimet"].includes(savedPage) ? savedPage : "Lëndët e Mia");
        const assignments = await apiRequest("/grades/professors/me/assignments", activeToken);
        setProfessorAssignments(assignments || []);
        setSummary(null);
        setPerformance([]);
        setGrades([]);
        setEnrollments([]);
        setStudentProfile(null);
      } else if (roleName === "AcademicDirector") {
        const savedPage = sessionStorage.getItem("apas_active_page");
        setActivePage(["Analiza Departamentale", "Grupet Studentore", "Caktimet", "Orari Mësimor", "Provimet", "Profili Im", "Njoftimet", "Cilësimet"].includes(savedPage) ? savedPage : "Analiza Departamentale");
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

  useEffect(() => {
    if (!token || !announcementModalOpen || !announcementForm.course_id) {
      setAnnouncementGroups([]);
      return;
    }
    let cancelled = false;
    apiRequest("/announcements/options/groups?course_id=" + encodeURIComponent(announcementForm.course_id), token)
      .then(items => {
        if (!cancelled) setAnnouncementGroups(items || []);
      })
      .catch(err => {
        if (!cancelled) {
          setAnnouncementGroups([]);
          setAnnouncementError(err.message || "Nuk u ngarkuan grupet për këtë lëndë.");
        }
      });
    return () => { cancelled = true; };
  }, [token, announcementModalOpen, announcementForm.course_id]);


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
          group_id: announcementForm.group_id ? Number(announcementForm.group_id) : null,
          priority: announcementForm.priority
        })
      });
      setAnnouncementForm({ title: "", body: "", course_id: "", group_id: "", priority: "NORMAL" });
      setAnnouncementMessage("Njoftimi u publikua me sukses.");
      setAnnouncementModalOpen(false);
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

  async function importStudentsCsv() {
    if (!studentImportFile) {
      setEnrollmentError("Zgjidh fillimisht një skedar CSV.");
      return;
    }
    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    setStudentImportResult(null);
    try {
      const formData = new FormData();
      formData.append("file", studentImportFile);
      const result = await apiRequest("/users/import-students", token, {
        method: "POST",
        body: formData
      });
      setStudentImportResult(result);
      setStudentImportFile(null);
      setEnrollmentMessage(result?.message || (String(result?.imported || 0) + " studentë u importuan."));
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message || "Importimi i studentëve dështoi.");
    } finally {
      setEnrollmentBusy(false);
    }
  }


  async function importAcademicHistoryCsv() {
    if (!academicHistoryFile) {
      setEnrollmentError("Zgjidh fillimisht një skedar CSV për historikun akademik.");
      return;
    }
    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    setAcademicHistoryImportResult(null);
    try {
      const formData = new FormData();
      formData.append("file", academicHistoryFile);
      const result = await apiRequest("/students/academic-history/import", token, {
        method: "POST",
        body: formData
      });
      setAcademicHistoryImportResult(result);
      setAcademicHistoryFile(null);
      setEnrollmentMessage(result?.message || "Historiku vjetor akademik u importua.");
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message || "Importimi i historikut akademik dështoi.");
    } finally {
      setEnrollmentBusy(false);
    }
  }

  async function importHistoricalEnrollmentsCsv() {
    if (!historicalEnrollmentFile) {
      setEnrollmentError("Zgjidh fillimisht një skedar CSV për regjistrimet historike.");
      return;
    }
    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    setHistoricalEnrollmentImportResult(null);
    try {
      const formData = new FormData();
      formData.append("file", historicalEnrollmentFile);
      const result = await apiRequest("/enrollments/import-history", token, {
        method: "POST",
        body: formData
      });
      setHistoricalEnrollmentImportResult(result);
      setHistoricalEnrollmentFile(null);
      setEnrollmentMessage(result?.message || "Regjistrimet historike u importuan.");
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message || "Importimi i regjistrimeve historike dështoi.");
    } finally {
      setEnrollmentBusy(false);
    }
  }

  async function createUser(event) {
    event.preventDefault();
    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    const role = userForm.role_name;
    try {
      let created;
      if (role === "Student" || role === "Professor") {
        created = await apiRequest("/users/provision", token, {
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
      } else {
        created = await apiRequest("/users", token, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ full_name: userForm.full_name, email: userForm.email, role_name: role })
        });
        if (role === "AcademicDirector") {
          await apiRequest("/academic-directors", token, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ user_id: created.id, department_id: Number(userForm.department_id) })
          });
        }
      }
      setUserModalOpen(false);
      setUserForm({ full_name: "", email: "", password: "", role_name: "Student", program_id: "", department_id: "", student_number: "", enrollment_year: "2026" });
      const creationDetails = [created.message || "Llogaria u krijua dhe pret aktivizimin."];
      if (created.activation_url) creationDetails.push("Linku individual (i vlefshëm 24 orë): " + created.activation_url);
      setEnrollmentMessage(creationDetails.join(" "));
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message || "Nuk u krijua përdoruesi.");
    } finally {
      setEnrollmentBusy(false);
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

  async function resendActivationInvite(item) {
    setEnrollmentBusy(true);
    setEnrollmentError("");
    setEnrollmentMessage("");
    try {
      const result = await apiRequest("/users/" + item.id + "/activation-invite", token, { method: "POST" });
      const details = [result?.message || "Ftesa e re e aktivizimit u krijua."];
      if (result?.activation_url) details.push("Linku i ri (i vlefshëm 24 orë): " + result.activation_url);
      setEnrollmentMessage(details.join(" "));
      await loadDashboard(token);
    } catch (err) {
      setEnrollmentError(err.message || "Ftesa e aktivizimit nuk u ridërgua.");
    } finally {
      setEnrollmentBusy(false);
    }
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

  const fullName = user?.full_name || "Student";
  const initials = fullName.split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase();
  const currentYear = performance.length ? performance[performance.length - 1].academic_year : "2026–2027";
  const isStudent = (typeof user?.role === "string" ? user.role : user?.role?.name) === "Student";
  const isAdmin = (typeof user?.role === "string" ? user.role : user?.role?.name) === "Administrator";
  const isProfessor = (typeof user?.role === "string" ? user.role : user?.role?.name) === "Professor";
  const isDirector = (typeof user?.role === "string" ? user.role : user?.role?.name) === "AcademicDirector";
  const profileName = isStudent ? studentProfile?.full_name || accountProfile?.full_name || fullName : accountProfile?.full_name || fullName;
  const profileRole = accountProfile?.role_name || (typeof user?.role === "string" ? user.role : user?.role?.name) || "Përdorues";
  const profileEmail = isStudent ? studentProfile?.email || accountProfile?.email || user?.email : accountProfile?.email || user?.email;
  const profileAvatarKey = isStudent ? studentProfile?.profile_avatar_key || accountProfile?.profile_avatar_key : accountProfile?.profile_avatar_key;
  const selectedProfileAvatar = profileAvatars.find(item => item.key === profileAvatarKey);
  const profileInitials = profileName.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  const profileDepartment = isStudent ? studentProfile?.department_name : accountProfile?.department_name;
  const t = value => translate(value, language);
  const profileAvatarDisplay = isStudent && profilePhotoPreview
    ? <img className="avatar profile-avatar-image" src={profilePhotoPreview} alt={t("Foto e profilit")}/>
    : selectedProfileAvatar
      ? <span className="avatar profile-avatar-emoji" style={{background:selectedProfileAvatar.color}} role="img" aria-label={selectedProfileAvatar.label}>{selectedProfileAvatar.emoji}</span>
      : <span className="avatar profile-avatar-initials">{profileInitials || initials}</span>;
  const openProfile = () => {
    setActivePage("Profili Im");
    setNavigationOpen(false);
  };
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

  const adminUserRows = adminUsers.map(item => {
    const student = item.role === "Student" ? adminStudents.find(profile => profile.user_id === item.id) : null;
    const professor = item.role === "Professor" ? adminProfessors.find(profile => profile.user_id === item.id) : null;
    const director = item.role === "AcademicDirector" ? adminDirectors.find(profile => profile.user_id === item.id) : null;
    const program = student ? adminPrograms.find(entry => entry.id === student.program_id) : null;
    const departmentId = professor?.department_id ?? director?.department_id ?? program?.department_id ?? null;
    const department = departmentId ? adminDepartments.find(entry => entry.id === departmentId) : null;
    return {
      ...item,
      student_number: student?.student_number || "",
      enrollment_year: student?.enrollment_year ?? null,
      program_id: student?.program_id ?? null,
      program_name: program?.name || "",
      department_id: departmentId,
      department_name: department?.name || "",
      profile_label: student
        ? (program?.name || "Programi nuk është caktuar")
        : professor || director
          ? (department?.name || "Departamenti nuk është caktuar")
          : "—"
    };
  });

  const adminFilteredUsers = adminUserRows.filter(item => {
    const query = userAdminSearch.trim().toLowerCase();
    const searchable = [item.full_name, item.email, item.id, item.student_number, item.program_name, item.department_name]
      .some(value => String(value ?? "").toLowerCase().includes(query));
    const matchesSearch = !query || searchable;
    const matchesRole = userRoleFilter === "all" || item.role === userRoleFilter;
    const matchesStatus = userStatusFilter === "all"
      || (userStatusFilter === "active" ? item.is_active : !item.is_active);
    const matchesProgram = userProgramFilter === "all" || String(item.program_id ?? "") === userProgramFilter;
    const matchesYear = userYearFilter === "all" || String(item.enrollment_year ?? "") === userYearFilter;
    const matchesDepartment = userDepartmentFilter === "all" || String(item.department_id ?? "") === userDepartmentFilter;
    return matchesSearch && matchesRole && matchesStatus && matchesProgram && matchesYear && matchesDepartment;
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
    <aside
      id="apas-navigation-drawer"
      ref={navigationDrawerRef}
      className={navigationOpen ? "sidebar is-open" : "sidebar"}
      aria-hidden={!navigationOpen && !desktopNavigation}
    >
      <div className="sidebar-brand-row">
        <div className="brand">
          <div className="brand-logo"><GraduationCap size={25}/></div>
          <div><strong>APAS</strong><small>Academic Performance Analytics System</small></div>
        </div>
        <button
          ref={navigationCloseRef}
          type="button"
          className="sidebar-close"
          onClick={() => setNavigationOpen(false)}
          aria-label={t("Mbyll menunë")}
          tabIndex={navigationOpen || desktopNavigation ? 0 : -1}
        ><X size={18}/></button>
      </div>
      <div className="nav-caption">{t("MENUJA")}</div>
      <nav aria-label={t("Navigimi kryesor")}>
        {(isAdmin ? [["Regjistrimet", ClipboardList], ["Përdoruesit", CircleUserRound], ["Grupet Studentore", Users], ["Caktimet", GraduationCap], ["Orari Mësimor", CalendarDays], ["Provimet", ClipboardList], ["Monitorimi i Sigurisë", ShieldCheck], ["Profili Im", CircleUserRound], ["Njoftimet", Bell]] : isProfessor ? [["Lëndët e Mia", BookOpen], ["Orari Mësimor", CalendarDays], ["Provimet", ClipboardList], ["Profili Im", CircleUserRound], ["Njoftimet", Bell]] : isDirector ? [["Analiza Departamentale", ChartNoAxesCombined], ["Grupet Studentore", Users], ["Caktimet", GraduationCap], ["Orari Mësimor", CalendarDays], ["Provimet", ClipboardList], ["Profili Im", CircleUserRound], ["Njoftimet", Bell]] : nav).map(([label, Icon])=><a key={label} className={activePage===label?"nav-item active":"nav-item"} href="#" tabIndex={navigationOpen || desktopNavigation ? 0 : -1} aria-current={activePage===label ? "page" : undefined} onClick={event=>{event.preventDefault();setActivePage(label);setNavigationOpen(false);}}><Icon size={18}/><span>{t(label)}</span></a>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-user">
          {profileAvatarDisplay}
          <div><strong>{profileName}</strong><small>{t(profileRole)}</small></div>
        </div>
        <button type="button" className={activePage==="Cilësimet"?"nav-item active":"nav-item"} onClick={()=>{setActivePage("Cilësimet");setNavigationOpen(false);}} tabIndex={navigationOpen || desktopNavigation ? 0 : -1}><Settings size={18}/><span>{t("Cilësimet")}</span></button>
        <button type="button" className="nav-item sidebar-logout" onClick={()=>{setNavigationOpen(false);logout();}} tabIndex={navigationOpen || desktopNavigation ? 0 : -1}><LogOut size={18}/><span>{t("Dil")}</span></button>
      </div>
    </aside>
    <button
      type="button"
      className={navigationOpen ? "sidebar-backdrop is-visible" : "sidebar-backdrop"}
      aria-label={t("Mbyll menunë")}
      aria-hidden={!navigationOpen}
      tabIndex={navigationOpen ? 0 : -1}
      onClick={() => setNavigationOpen(false)}
    />
    <main className="main-content">
      <header className="topbar">
        <div className="topbar-title-group">
          <button
            ref={navigationTriggerRef}
            type="button"
            className="menu-toggle"
            aria-label={navigationOpen ? t("Mbyll menunë") : t("Hap menunë")}
            aria-expanded={navigationOpen}
            aria-controls="apas-navigation-drawer"
            onClick={() => setNavigationOpen(open => !open)}
          >{navigationOpen ? <X size={20}/> : <Menu size={20}/>}</button>
          <div><span className="eyebrow">{isDirector ? "APAS / DREJTORIA AKADEMIKE" : "APAS / STUDENT"}</span><strong>{t(isDirector ? "Paneli i departamentit" : "Paneli akademik")}</strong></div>
        </div>
        <div className="top-actions"><span className="academic-year"><CalendarDays size={15}/>{t("Viti akademik")} <b>{currentYear}</b><ChevronDown size={14}/></span><button className="bell" aria-label={t("Njoftimet")} onClick={()=>setActivePage("Njoftimet")}><Bell size={19}/></button><button type="button" className="profile profile-trigger" onClick={openProfile} aria-label={t("Hap profilin") + ": " + profileName} title={t("Hap profilin")}>
          {profileAvatarDisplay}
          <span className="profile-trigger-copy"><b>{profileName}</b><small>{t(profileRole)}</small></span>
        </button></div>
      </header>
      {!["Caktimet", "Orari Mësimor", "Provimet", "Njoftimet", "Cilësimet", "Monitorimi i Sigurisë", "Profili Im", "Grupet Studentore"].includes(activePage) && <section className="page-heading"><div><span className="eyebrow">{t(isAdmin ? "ADMINISTRIMI" : isDirector ? "ANALIZA E DEPARTAMENTIT" : "PËRSHËNDETJE")}</span><h1>{t(activePage)}</h1><p>{t(isAdmin ? t("Menaxhimi i regjistrimeve akademike të studentëve.") : isDirector ? t("Treguesit e performancës akademike për departamentin tënd.") : isProfessor ? t("Lëndët e caktuara dhe vlerësimi i studentëve.") : activePage==="Notat e Mia"?t("Të gjitha lëndët e regjistruara dhe rezultatet e tyre."):activePage==="Profili Im"?t("Të dhënat personale dhe programi yt i studimit."):activePage==="Analiza Akademike"?t("Analizë e notave, krediteve dhe ecurisë sipas semestrave."):activePage==="Caktimet"?t("Menaxhimi i caktimeve pedagog–lëndë–semesër."):activePage==="Orari Mësimor"?t("Orari javor i leksioneve, seminareve dhe laboratorëve."):activePage==="Provimet"?t("Kalendari i provimeve dhe afatet e vlerësimit."):activePage==="Njoftimet"?t("Njoftimet akademike për lëndët dhe periudhën tënde."):"")}</p></div><button className="refresh-button" onClick={()=>loadDashboard(token)} disabled={loadingData}><RefreshCw size={14}/>{loadingData?t("Duke rifreskuar"):t("Rifresko të dhënat")}</button></section>}
      {dataError && <div className="data-error" role="alert">{dataError} <button onClick={()=>loadDashboard(token)}>{t("Provo përsëri")}</button></div>}
      {["Caktimet", "Orari Mësimor", "Provimet"].includes(activePage) && <AcademicPlanning
        token={token}
        language={language}
        role={isAdmin ? "Administrator" : isProfessor ? "Professor" : isDirector ? "AcademicDirector" : "Student"}
        view={activePage}
      />}
      {(isAdmin || isDirector) && activePage === "Grupet Studentore" && <StudentGroups token={token} language={language} />}
      {isAdmin && activePage === "Përdoruesit" && <section className="panel users-admin-panel">
        <header className="users-page-heading">
          <div className="users-heading-copy">
            <span className="eyebrow">{t("ADMINISTRIMI I LLOGARIVE")}</span>
            <h2>{t("Menaxhimi i përdoruesve")}</h2>
            <p>{t("Krijo llogari, importo studentë dhe administro statusin e përdoruesve të APAS.")}</p>
          </div>
          <button className="primary-action users-create-button" onClick={()=>{setEditingUser(null);setUserForm({full_name:"",email:"",password:"",role_name:"Student",program_id:"",department_id:"",student_number:"",enrollment_year:"2026"});setEnrollmentError("");setUserModalOpen(true);}}><CircleUserRound size={15}/>{t("+ Përdorues i ri")}</button>
        </header>

        <div className="users-overview-grid">
          <article className="users-overview-card">
            <span className="users-overview-icon"><Users size={17}/></span>
            <div><strong>{adminUsers.length}</strong><span>{t("Përdorues gjithsej")}</span></div>
          </article>
          <article className="users-overview-card">
            <span className="users-overview-icon is-active"><CheckCircle2 size={17}/></span>
            <div><strong>{adminUsers.filter(item=>item.is_active).length}</strong><span>{t("Llogari aktive")}</span></div>
          </article>
          <article className="users-overview-card">
            <span className="users-overview-icon is-pending"><Clock3 size={17}/></span>
            <div><strong>{adminUsers.filter(item=>!item.is_active).length}</strong><span>{t("Në pritje të aktivizimit")}</span></div>
          </article>
          <article className="users-overview-card">
            <span className="users-overview-icon is-student"><GraduationCap size={17}/></span>
            <div><strong>{adminStudents.length}</strong><span>{t("Profile studentore")}</span></div>
          </article>
        </div>

        {enrollmentMessage && <div className="success-message users-feedback" role="status">{enrollmentMessage}</div>}
        {enrollmentError && <div className="form-error users-feedback" role="alert">{enrollmentError}</div>}

        <div className="users-import-grid">
          <section className="users-import-card">
            <div className="users-import-card-heading">
              <span className="users-import-icon"><Users size={19}/></span>
              <div className="users-import-title">
                <span className="eyebrow">{t("IMPORTIM MASIV")}</span>
                <h3>{t("Importo studentë nga CSV")}</h3>
                <p>{t("Krijo profile studentore nga disa programe në një import të vetëm.")}</p>
              </div>
              <span className="users-csv-badge">CSV · 500 {t("rreshta")}</span>
            </div>
            <div className="users-import-content">
              <div className="users-import-schema">
                <span>{t("Kolonat e kërkuara")}</span>
                <code>full_name · email · student_number · program_id · enrollment_year</code>
              </div>
              <p className="users-import-help">{t("Shkarko katalogun e programeve për të gjetur program_id, emrin, nivelin, kohëzgjatjen dhe departamentin e çdo programi.")}</p>
              <a
                href={"data:text/csv;charset=utf-8," + encodeURIComponent([
                  "program_id,program_name,degree_level,duration_years,department_name",
                  ...adminPrograms.map(program => [program.id, program.name, program.degree_level, program.duration_years ?? "", program.department_name]
                    .map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"')
                    .join(","))
                ].join("\n"))}
                download="apas-study-program-catalog.csv"
                className="secondary-action users-template-link"
              ><Download size={14}/>{t("Shkarko katalogun e programeve")}</a>
              <div className="users-import-controls">
                <label className="users-file-picker">
                  <input type="file" accept=".csv,text/csv" aria-label={t("Zgjidh skedarin CSV të studentëve")} onChange={event=>{setStudentImportFile(event.target.files?.[0] || null);setStudentImportResult(null);}} disabled={enrollmentBusy}/>
                  <span className="users-file-picker-button">{t("Zgjidh skedarin")}</span>
                  <span className="users-file-name">{studentImportFile?.name || t("Nuk është zgjedhur skedar")}</span>
                </label>
                <button type="button" className="primary-action users-import-button" onClick={importStudentsCsv} disabled={enrollmentBusy || !studentImportFile}>{enrollmentBusy ? t("Duke importuar...") : t("Importo CSV")}</button>
              </div>
              <p className="users-import-footnote">{t("Maksimumi 500 studentë për skedar dhe 2 MB. Llogaritë krijohen në pritje të aktivizimit individual.")}</p>
            </div>
          </section>

          <section className="users-import-card">
            <div className="users-import-card-heading">
              <span className="users-import-icon is-history"><CalendarDays size={19}/></span>
              <div className="users-import-title">
                <span className="eyebrow">{t("HISTORIKU AKADEMIK")}</span>
                <h3>{t("Importo historikun vjetor akademik")}</h3>
                <p>{t("Regjistro ecurinë e studentëve sipas viteve akademike dhe programeve.")}</p>
              </div>
              <span className="users-csv-badge">CSV · 5,000 {t("rreshta")}</span>
            </div>
            <div className="users-import-content">
              <div className="users-import-schema">
                <span>{t("Kolonat e kërkuara")}</span>
                <code>student_number · academic_year · program_id · study_year · status</code>
              </div>
              <p className="users-import-help">{t("Statuset e lejuara: ACTIVE, REPEATING, INTERRUPTED, GRADUATED dhe WITHDRAWN. Vitet që mungojnë krijohen automatikisht si jo-aktuale.")}</p>
              <a
                href={"data:text/csv;charset=utf-8," + encodeURIComponent("student_number,academic_year,program_id,study_year,status\n")}
                download="apas-academic-history-template.csv"
                className="secondary-action users-template-link"
              ><Download size={14}/>{t("Shkarko modelin CSV")}</a>
              <div className="users-import-controls">
                <label className="users-file-picker">
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    aria-label={t("Zgjidh CSV për historikun akademik")}
                    onChange={event=>{setAcademicHistoryFile(event.target.files?.[0] || null);setAcademicHistoryImportResult(null);}}
                    disabled={enrollmentBusy}
                  />
                  <span className="users-file-picker-button">{t("Zgjidh skedarin")}</span>
                  <span className="users-file-name">{academicHistoryFile?.name || t("Nuk është zgjedhur skedar")}</span>
                </label>
                <button type="button" className="primary-action users-import-button" onClick={importAcademicHistoryCsv} disabled={enrollmentBusy || !academicHistoryFile}>{enrollmentBusy ? t("Duke importuar...") : t("Importo historikun")}</button>
              </div>
              <p className="users-import-footnote">{t("Maksimumi 5,000 rreshta dhe 2 MB për skedar. Çdo student duhet të ekzistojë paraprakisht në APAS.")}</p>
            </div>
          </section>
        </div>

        {studentImportResult && <div className="success-message users-import-result" role="status">
          <strong>{studentImportResult.imported} {t("studentë u importuan.")}</strong>
          {Array.isArray(studentImportResult.accounts) && studentImportResult.accounts.some(account=>account.activation_url) && <ul>{studentImportResult.accounts.filter(account=>account.activation_url).map(account=><li key={account.id}>{account.full_name}: <a href={account.activation_url} target="_blank" rel="noreferrer">{t("Hap linkun e aktivizimit")}</a></li>)}</ul>}
        </div>}
        {academicHistoryImportResult && <div className="success-message users-import-result" role="status">
          <strong>{academicHistoryImportResult.imported} {t("rreshta historikë u importuan.")}</strong>
          {academicHistoryImportResult.academic_years_created ? " " + t("U krijuan") + " " + academicHistoryImportResult.academic_years_created + " " + t("vite akademike dhe semestrat përkatës.") : ""}
        </div>}

        <section className="users-directory-section">
          <div className="users-directory-heading">
            <div>
              <span className="eyebrow">{t("DIREKTORIA E PËRDORUESVE")}</span>
              <h3>{t("Llogaritë e regjistruara")}</h3>
              <p>{t("Kërko, filtro dhe menaxho llogaritë sipas rolit, statusit dhe programit.")}</p>
            </div>
            <span className="users-directory-count">{adminFilteredUsers.length} / {adminUsers.length} {t("përdorues")}</span>
          </div>
          <div className="users-directory-filters admin-enrollment-filters">
            <input value={userAdminSearch} onChange={event=>setUserAdminSearch(event.target.value)} placeholder={t("Kërko emër, email, numër studenti...")} aria-label={t("Kërko përdorues")}/>
            <select value={userRoleFilter} onChange={event=>setUserRoleFilter(event.target.value)} aria-label={t("Filtro sipas rolit")}>
              <option value="all">{t("Të gjitha rolet")}</option><option value="Student">{t("Studentë")}</option><option value="Professor">{t("Pedagogë")}</option><option value="AcademicDirector">{t("Drejtues akademikë")}</option><option value="Administrator">{t("Administratorë")}</option>
            </select>
            <select value={userStatusFilter} onChange={event=>setUserStatusFilter(event.target.value)} aria-label={t("Filtro sipas statusit të llogarisë")}>
              <option value="all">{t("Të gjitha statuset")}</option><option value="active">{t("Aktive")}</option><option value="pending">{t("Në pritje të aktivizimit")}</option>
            </select>
            <select value={userProgramFilter} onChange={event=>setUserProgramFilter(event.target.value)} aria-label={t("Filtro sipas programit")}>
              <option value="all">{t("Të gjitha programet")}</option>{adminPrograms.map(item=><option key={item.id} value={String(item.id)}>{item.name}</option>)}
            </select>
            <select value={userYearFilter} onChange={event=>setUserYearFilter(event.target.value)} aria-label={t("Filtro sipas vitit të regjistrimit")}>
              <option value="all">{t("Të gjitha vitet e regjistrimit")}</option>{[...new Set(adminStudents.map(item=>item.enrollment_year).filter(value=>value != null))].sort((a,b)=>b-a).map(value=><option key={value} value={String(value)}>{value}</option>)}
            </select>
            <select value={userDepartmentFilter} onChange={event=>setUserDepartmentFilter(event.target.value)} aria-label={t("Filtro sipas departamentit")}>
              <option value="all">{t("Të gjitha departamentet")}</option>{adminDepartments.map(item=><option key={item.id} value={String(item.id)}>{item.name}</option>)}
            </select>
            <button type="button" className="secondary-action users-clear-filters" onClick={()=>{setUserAdminSearch("");setUserRoleFilter("all");setUserStatusFilter("all");setUserProgramFilter("all");setUserYearFilter("all");setUserDepartmentFilter("all");}}>{t("Pastro filtrat")}</button>
          </div>
          <div className="table-scroll users-table-wrap">
            <table className="admin-enrollment-table users-directory-table">
              <thead><tr><th>{t("Emri")}</th><th>Email</th><th>{t("Roli")}</th><th>{t("Programi / Departamenti")}</th><th>{t("Viti / Numri")}</th><th>{t("Statusi")}</th><th>{t("Veprime")}</th></tr></thead>
              <tbody>
                {adminFilteredUsers.map(item=><tr key={item.id}>
                  <td><b>{item.full_name}</b><small>ID: {item.id}</small></td>
                  <td>{item.email}</td>
                  <td><span className="users-role-pill">{t(item.role)}</span></td>
                  <td>{item.profile_label}</td>
                  <td>{item.role==="Student" ? <>{item.enrollment_year || "—"}<small>{item.student_number || t("Numri mungon")}</small></> : "—"}</td>
                  <td><span className={"status-pill "+(item.is_active?"passed":"failed")}>{item.is_active?t("Aktiv"):t("Joaktiv / në pritje")}</span></td>
                  <td><div className="row-actions"><ActionIconButton variant="edit" label={t("Ndrysho përdoruesin")} onClick={()=>openEditUser(item)} disabled={enrollmentBusy} />{!item.is_active && <button type="button" className="secondary-action" onClick={()=>resendActivationInvite(item)} disabled={enrollmentBusy}>{t("Ridërgo ftesën")}</button>}{item.is_active && <ActionIconButton variant="deactivate" label={t("Çaktivizo përdoruesin")} onClick={()=>toggleUserStatus(item)} disabled={enrollmentBusy || item.id===user?.id} />}</div></td>
                </tr>)}
                {!adminFilteredUsers.length && <tr><td colSpan="7" className="empty-cell">{adminUsers.length ? t("Nuk u gjet asnjë përdorues për filtrat e zgjedhur.") : t("Nuk ka përdorues për t’u shfaqur.")}</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="admin-table-note users-directory-footnote">{t("Llogaria jote nuk mund të çaktivizohet nga ky panel. Çaktivizimi nuk fshin të dhënat akademike të përdoruesit. Llogaritë në pritje aktivizohen vetëm përmes linkut individual.")}</p>
        </section>
      </section>}
      {userModalOpen && <div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!enrollmentBusy)setUserModalOpen(false);}}>
        <section className="enrollment-modal" role="dialog" aria-modal="true" aria-labelledby="user-modal-title">
          <div className="modal-heading"><div><span className="eyebrow">{t("ADMINISTRIMI")}</span><h2 id="user-modal-title">{editingUser ? t("Ndrysho përdoruesin") : t("Krijo përdorues të ri")}</h2></div><button className="modal-close" onClick={()=>setUserModalOpen(false)} disabled={enrollmentBusy} aria-label="Mbyll">×</button></div>
          <form onSubmit={saveUser}>
            <label>{t("Emri i plotë")}<input required minLength="2" maxLength="120" value={userForm.full_name} onChange={e=>setUserForm(v=>({...v,full_name:e.target.value}))} placeholder={t("Emër Mbiemër")}/></label>
            <label>Email<input required type="email" value={userForm.email} onChange={e=>setUserForm(v=>({...v,email:e.target.value}))} placeholder="email@universiteti.edu.al"/></label>
            
            <label>{t("Roli")}<select disabled={!!editingUser} value={userForm.role_name} onChange={e=>setUserForm(v=>({...v,role_name:e.target.value}))}><option value="Student">Student</option><option value="Professor">Professor</option><option value="AcademicDirector">{t("Drejtor Akademik")}</option><option value="Administrator">Administrator</option></select></label>
            {userForm.role_name==="Student" && <>
              <label>{t("Programi i studimit")}<select required value={userForm.program_id} onChange={e=>setUserForm(v=>({...v,program_id:e.target.value}))}><option value="">{t("Zgjidh programin")}</option>{adminPrograms.map(p=><option key={p.id} value={p.id}>{p.name} · {p.degree_level}</option>)}</select></label>
              <label>{t("Numri i studentit")}<input required maxLength="30" value={userForm.student_number} onChange={e=>setUserForm(v=>({...v,student_number:e.target.value}))} placeholder="p.sh. 2026-001"/></label>
              <label>{t("Viti i regjistrimit")}<input required type="number" min="1900" max="2100" value={userForm.enrollment_year} onChange={e=>setUserForm(v=>({...v,enrollment_year:e.target.value}))}/></label>
            </>}
            {(userForm.role_name==="Professor" || userForm.role_name==="AcademicDirector") && <label>{t("Departamenti")}<select required value={userForm.department_id} onChange={e=>setUserForm(v=>({...v,department_id:e.target.value}))}><option value="">{t("Zgjidh departamentin")}</option>{adminDepartments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
            <p className="modal-hint">Llogaria krijohet joaktive. Përdoruesi vendos vetë fjalëkalimin përmes linkut individual të aktivizimit.</p>
            {enrollmentError && <div className="form-error" role="alert">{enrollmentError}</div>}
            <div className="modal-actions"><button type="button" className="secondary-action" onClick={()=>setUserModalOpen(false)} disabled={enrollmentBusy}>{t("Anulo")}</button><button type="submit" className="primary-action" disabled={enrollmentBusy}>{enrollmentBusy?"Duke ruajtur...":editingUser?t("Ruaj ndryshimet"):t("Krijo përdoruesin")}</button></div>
          </form>
        </section>
      </div>}
      {isAdmin && activePage === "Regjistrimet" && <section className="panel admin-enrollments-panel registrations-admin-panel">
        <header className="registrations-page-heading">
          <div className="registrations-heading-copy">
            <span className="eyebrow">{t("ADMINISTRIMI AKADEMIK")}</span>
            <h2>{t("Regjistrimet e studentëve")}</h2>
            <p>{t("Menaxho regjistrimet, shqyrto të dhënat dhe importo historikun akademik.")}</p>
          </div>
          <div className="registrations-heading-actions">
            <div className="registrations-total">
              <strong>{adminFilteredEnrollments.length}</strong>
              <span>{t("Regjistrime të shfaqura")}</span>
            </div>
            <button className="primary-action" onClick={() => { setEnrollmentForm({student_id:"",course_id:"",semester_id:""}); setEnrollmentError(""); setEnrollmentModal({mode:"create"}); }}>{t("+ Regjistrim i ri")}</button>
          </div>
        </header>
        {enrollmentMessage && <div className="success-message" role="status">{enrollmentMessage}</div>}
        {enrollmentError && <div className="form-error" role="alert">{enrollmentError}</div>}

        <section className="registrations-import-card">
          <div className="registrations-import-heading">
            <div className="registrations-import-icon"><FileText size={20}/></div>
            <div className="registrations-import-title">
              <span className="eyebrow">{t("IMPORTIM MASIV")}</span>
              <h3>{t("Importo regjistrimet historike nga CSV")}</h3>
              <p>student_number · course_code · academic_year · semester_number</p>
            </div>
            <span className="registrations-csv-badge">CSV · 500 {t("rreshta")}</span>
          </div>
          <div className="registrations-import-body">
            <p className="registrations-import-note">{t("Kërkohet historiku vjetor për studentin dhe vitin përkatës. Importohen vetëm regjistrimet në lëndë; notat historike trajtohen veçmas.")}</p>
            <div className="registrations-import-controls">
              <a
                href={"data:text/csv;charset=utf-8," + encodeURIComponent("student_number,course_code,academic_year,semester_number\n")}
                download="apas-historical-enrollments-template.csv"
                className="secondary-action registrations-template-link"
              ><Download size={14}/>{t("Shkarko modelin CSV")}</a>
              <label className="registrations-file-picker">
                <input
                  type="file"
                  accept=".csv,text/csv"
                  aria-label={t("Zgjidh CSV për regjistrimet historike")}
                  onChange={event=>{setHistoricalEnrollmentFile(event.target.files?.[0] || null);setHistoricalEnrollmentImportResult(null);}}
                  disabled={enrollmentBusy}
                />
                <span className="registrations-file-picker-button">{t("Zgjidh skedarin")}</span>
                <span className="registrations-file-name">{historicalEnrollmentFile?.name || t("Nuk është zgjedhur skedar")}</span>
              </label>
              <button
                type="button"
                className="primary-action registrations-import-button"
                onClick={importHistoricalEnrollmentsCsv}
                disabled={enrollmentBusy || !historicalEnrollmentFile}
              >{enrollmentBusy ? t("Duke importuar...") : t("Importo regjistrimet")}</button>
            </div>
          </div>
        </section>
        {historicalEnrollmentImportResult && <div className="success-message" role="status">
          {historicalEnrollmentImportResult.imported} {t("regjistrime historike u importuan.")}
        </div>}

        <div className="registrations-list-heading">
          <div>
            <h3>{t("Regjistrimet e regjistruara")}</h3>
            <p>{t("Shqyrto, kërko dhe filtro regjistrimet sipas programit dhe semestrit.")}</p>
          </div>
          <span className="registrations-result-count">{adminFilteredEnrollments.length} {t("rezultate")}</span>
        </div>
        <div className="admin-enrollment-filters registrations-filters">
          <input value={adminSearch} onChange={e=>setAdminSearch(e.target.value)} placeholder={t("Kërko student, numër ose lëndë...")} aria-label={t("Kërko regjistrime")}/>
          <select value={adminProgram} onChange={e=>setAdminProgram(e.target.value)} aria-label="Filtro sipas programit"><option value="all">{t("Të gjitha programet")}</option>{[...new Map(adminEnrollments.map(x=>[x.program_id,x.program_name])).entries()].map(([id,name])=><option key={id} value={String(id)}>{name}</option>)}</select>
          <select value={adminSemester} onChange={e=>setAdminSemester(e.target.value)} aria-label="Filtro sipas semestrit"><option value="all">{t("Të gjithë semestrat")}</option>{[...new Map(adminEnrollments.map(x=>[x.semester_id, "Semestri "+x.semester_number+" · "+x.academic_year])).entries()].map(([id,name])=><option key={id} value={String(id)}>{name}</option>)}</select>
        </div>
        <div className="table-scroll registrations-table-wrap"><table className="admin-enrollment-table registrations-table"><thead><tr><th>{t("Studenti")}</th><th>{t("Programi")}</th><th>{t("Kodi")}</th><th>{t("Lënda")}</th><th>{t("ECTS")}</th><th>{t("Semestri")}</th><th>{t("Nota")}</th><th>{t("Veprime")}</th></tr></thead><tbody>
          {adminFilteredEnrollments.map(item=><tr key={item.id}><td><b>{item.student_name}</b><small>{item.student_number}</small></td><td>{item.program_name}</td><td><span className="registrations-course-code">{item.course_code}</span></td><td>{item.course_name}</td><td>{item.credits}</td><td>{item.semester_number}</td><td>{item.grade ?? "—"}</td><td><div className="row-actions"><ActionIconButton variant="edit" label={t(item.grade != null ? "Regjistrimi me notë nuk mund të ndryshohet" : "Ndrysho regjistrimin")} onClick={()=>{setEnrollmentForm({student_id:String(item.student_id),course_id:String(item.course_id),semester_id:String(item.semester_id)});setEnrollmentError("");setEnrollmentModal({mode:"edit",id:item.id});}} disabled={enrollmentBusy || item.grade != null} /><ActionIconButton variant="delete" label={t(item.grade != null ? "Regjistrimi me notë nuk mund të fshihet" : "Fshi regjistrimin")} onClick={()=>{setDeleteEnrollment(item);setEnrollmentError("");}} disabled={enrollmentBusy || item.grade != null} /></div></td></tr>)}
          {!adminFilteredEnrollments.length && <tr><td colSpan="8" className="empty-cell">{t("Nuk u gjetën regjistrime.")}</td></tr>}
        </tbody></table></div>
        <p className="admin-table-note registrations-footnote">{t("Regjistrimet me notë të regjistruar nuk mund të ndryshohen ose fshihen. Kurse dhe semestra kontrollohen nga Backend-i.")}</p>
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

        {securityEventsError && <div className="form-error security-feedback" role="alert">{securityEventsError}</div>}

        <div className="security-monitoring-metrics">
          <Metric icon={ShieldCheck} label={t("Ngjarje të fundit")} value={securityEvents.length} detail={t("Regjistrat e fundit të auditimit")} tone="navy"/>
          <Metric icon={CheckCircle2} label={t("Hyrje të suksesshme")} value={securitySuccessfulLogins} detail={t("Autentifikime të përfunduara")} tone="green"/>
          <Metric icon={Activity} label={t("Ngjarje të pasuksesshme")} value={securityFailedEvents} detail={t("Kërkojnë shqyrtim")} tone="orange"/>
          <Metric icon={LockKeyhole} label={t("Sesione të revokuara")} value={securityRevocations} detail={t("Revokime të regjistruara")} tone="purple"/>
        </div>

        <section className="panel admin-enrollments-panel security-monitoring-panel">
          <div className="admin-enrollment-heading security-monitoring-panel-heading">
            <div>
              <h2>{t("Regjistri i ngjarjeve")}</h2>
              <p>{t("Shfaqen deri në 100 ngjarjet më të fundit. Të dhënat janë të kufizuara për Administratorin.")}</p>
            </div>
            <span className="security-event-count">{visibleSecurityEvents.length} / {securityEvents.length}</span>
          </div>

          <div className="admin-enrollment-filters security-monitoring-filters">
            <input
              type="search"
              value={securitySearch}
              onChange={event => setSecuritySearch(event.target.value)}
              placeholder={t("Kërko përdorues, IP, ngjarje ose pajisje...")}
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
            {(securitySearch || securityEventFilter !== "all" || securityResultFilter !== "all") && <button
              type="button"
              className="secondary-action security-clear-filters"
              onClick={() => {
                setSecuritySearch("");
                setSecurityEventFilter("all");
                setSecurityResultFilter("all");
              }}
            >{t("Pastro filtrat")}</button>}
          </div>

          <div className="table-scroll security-event-table-wrap">
            <table className="admin-enrollment-table security-event-table">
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
                    <td><span className="security-event-date">{new Date(item.created_at).toLocaleString(language === "en" ? "en-GB" : "sq-AL", { dateStyle: "medium", timeStyle: "short" })}</span></td>
                    <td><code className={"security-event-type" + (item.success ? "" : " is-failed")}>{item.event_type}</code></td>
                    <td><strong>{item.user_name || item.user_email || (item.user_id ? "User #" + item.user_id : "—")}</strong><small>{item.user_email && item.user_name ? item.user_email : item.user_id ? "ID: " + item.user_id : t("Pa përdorues të lidhur")}</small></td>
                    <td><span className={item.success ? "security-event-result success" : "security-event-result failed"}>{item.success ? t("Sukses") : t("Dështoi")}</span></td>
                    <td><span className="security-event-ip">{item.ip_address || "—"}</span></td>
                    <td><span className="security-event-agent" title={item.user_agent || ""}>{item.user_agent || "—"}</span></td>
                    <td><span className="security-event-details" title={detailText}>{detailText || "—"}</span></td>
                  </tr>;
                })}
                {!visibleSecurityEvents.length && <tr><td colSpan="7" className="empty-cell">{securityEventsBusy ? t("Po ngarkohen regjistrat...") : t("Nuk u gjetën ngjarje sipas filtrave.")}</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="security-monitoring-note">{t("Shënim: regjistrat përmbajnë metadata të hyrjeve dhe veprimeve. Fjalëkalimet, kodet MFA dhe token-et nuk shfaqen këtu.")}</p>
        </section>
      </section>}
      {activePage === "Cilësimet" && <section className="panel admin-enrollments-panel account-settings-page settings-admin-panel">
        <div className="admin-enrollment-heading settings-toolbar">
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
              <div><h4>{accountProfile?.full_name || fullName}</h4><p>{accountProfile?.role_name || user?.role || t("Përdorues")}</p><span className={"settings-status" + (user?.is_active === false ? " is-inactive" : "")}><i/> {user?.is_active === false ? t("Llogari joaktive") : t("Llogari aktive")}</span></div>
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
            <div className="settings-security-info">
              <div><strong>{t("Sesioni aktual")}</strong><span><i/> {t("I identifikuar")}</span></div>
              <p>{t("Dalja nga llogaria mbyll sesionin aktual dhe heq kredencialin e ruajtur për këtë sesion të shfletuesit.")}</p>
            </div>
            <div className="settings-session-heading">
              <strong>{t("Sesione aktive")}</strong>
              <button type="button" className="settings-session-refresh-button" onClick={() => refreshSessions()} disabled={sessionsBusy} title={t("Rifresko listën e sesioneve")} aria-label={t("Rifresko sesionet aktive")}>
                <RefreshCw size={14} className={sessionsBusy ? "spin" : ""}/>{sessionsBusy ? t("Duke ngarkuar...") : t("Rifresko")}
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
                {!item.is_current && <button type="button" className="settings-session-revoke-button" onClick={() => revokeSession(item.session_id)} disabled={revokingSessionId === item.session_id} title={t("Mbyll këtë sesion")} aria-label={t("Revoko sesionin tjetër")}>
                  <XCircle size={14}/>{revokingSessionId === item.session_id ? t("Duke revokuar...") : t("Revoko")}
                </button>}
              </div>)}
              {!sessionsBusy && sessions.length === 0 && <p className="admin-table-note">{t("Nuk ka sesione aktive për t’u shfaqur.")}</p>}
            </div>
            <button type="button" className="settings-logout-button" onClick={logout}><LogOut size={15}/> {t("Dil nga APAS")}</button>
          </article>
        </div>
      </section>}
      {activePage === "Njoftimet" && <section className="panel admin-enrollments-panel announcements-page announcements-admin-panel">
        <div className="admin-enrollment-heading announcements-toolbar">
          <div className="announcements-heading-copy">
            <span className="eyebrow">{t("QENDRA E KOMUNIKIMIT AKADEMIK")}</span>
            <h2>{t("Njoftimet akademike")}</h2>
            <p>{isStudent
              ? t("Ndiq njoftimet dhe informacionet e rëndësishme për studimet e tua.")
              : isProfessor
                ? t("Komuniko me studentët e regjistruar në lëndët që të janë caktuar.")
                : t("Publiko dhe menaxho komunikimet akademike për studentët dhe stafin.")}</p>
          </div>
          <div className="announcements-heading-actions">
            {(isProfessor || isAdmin || isDirector) && <button type="button" className="primary-action announcements-create-button" onClick={() => {
              setAnnouncementError("");
              setAnnouncementMessage("");
              setAnnouncementModalOpen(true);
            }}>
              <Plus size={15}/>{t("Krijo njoftim")}
            </button>}
            <button className="secondary-action announcements-refresh" onClick={loadAnnouncements} disabled={announcementBusy}>
              <RefreshCw size={15} className={announcementBusy ? "spin" : ""}/>
              {announcementBusy ? t("Duke rifreskuar...") : t("Përditëso njoftimet")}
            </button>
          </div>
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

        {(isProfessor || isAdmin || isDirector) && announcementModalOpen && <div className="modal-backdrop announcement-modal-backdrop" role="presentation" onClick={event => {
          if (event.target === event.currentTarget && !announcementBusy) setAnnouncementModalOpen(false);
        }}>
          <form className="enrollment-modal announcement-compose announcement-compose-modal" role="dialog" aria-modal="true" aria-labelledby="announcement-modal-title" onSubmit={publishAnnouncement}>
          <div className="announcement-compose-heading">
            <span className="announcement-compose-icon"><Bell size={19}/></span>
            <div>
              <span className="eyebrow">{t("KOMUNIKIM I RI")}</span>
              <h3 id="announcement-modal-title">{t("Krijo njoftim")}</h3>
              <p>{isProfessor
                ? t("Zgjidh lëndën dhe, kur nevojitet, një grup të caktuar studentor.")
                : t("Publiko njoftim të përgjithshëm, për një lëndë ose për një grup të caktuar.")}</p>
            </div>
            <button type="button" className="modal-close announcement-modal-close" aria-label={t("Mbyll")} onClick={() => {
              if (!announcementBusy) setAnnouncementModalOpen(false);
            }}>×</button>
          </div>
          {announcementError && <div className="form-error" role="alert">{announcementError}</div>}
          <div className="announcement-compose-fields">
            <label>{t("Titulli i njoftimit")}
              <input required minLength="4" maxLength="180" value={announcementForm.title} onChange={e=>setAnnouncementForm(v=>({...v,title:e.target.value}))} placeholder={t("p.sh. Njoftim për zhvillimin e leksionit")}/>
            </label>
            <label>{t("Përmbajtja")}
              <textarea required minLength="5" maxLength="4000" rows="4" value={announcementForm.body} onChange={e=>setAnnouncementForm(v=>({...v,body:e.target.value}))} placeholder={t("Shkruaj informacionin që dëshiron të komunikosh...")}/>
            </label>
            <div className="announcement-form-row">
              <label>{t("Audienca / Lënda")}
                <select required={isProfessor} value={announcementForm.course_id} onChange={e=>setAnnouncementForm(v=>({...v,course_id:e.target.value,group_id:""}))}>
                  {isProfessor
                    ? <option value="" disabled>{t("Zgjidh lëndën ku je caktuar")}</option>
                    : <option value="">{t("Njoftim i përgjithshëm")}</option>}
                  {announcementCourses.map(item=><option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
                </select>
              </label>
              <label>{t("Grupi studentor (opsional)")}
                <select value={announcementForm.group_id} disabled={!announcementForm.course_id} onChange={e=>setAnnouncementForm(v=>({...v,group_id:e.target.value}))}>
                  <option value="">{t("E gjithë lënda")}</option>
                  {announcementGroups.map(item=><option key={item.id} value={item.id}>
                    {item.name} · {item.academic_year} · {t("Viti")} {item.study_year}
                  </option>)}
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
            <div className="announcement-compose-buttons">
              <button type="button" className="secondary-action" onClick={() => setAnnouncementModalOpen(false)} disabled={announcementBusy}>{t("Anulo")}</button>
              <button className="primary-action" type="submit" disabled={announcementBusy || (isProfessor && !announcementCourses.length)}>
                <Bell size={15}/>{announcementBusy ? t("Duke publikuar...") : t("Publiko njoftimin")}
              </button>
            </div>
          </div>
          </form>
        </div>}

        {announcementMessage && <div className="success-message announcements-feedback" role="status">{announcementMessage}</div>}
        {announcementError && !announcementModalOpen && <div className="form-error announcements-feedback" role="alert">{announcementError}</div>}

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
              <span className="announcement-meta-course"><BookOpen size={14}/>{item.group_name ? (item.course_name || "")+" · "+t("Grupi")+" "+item.group_name : item.course_name || t("Njoftim i përgjithshëm")}</span>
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
            {profileAvatars.map(avatar=><button type="button" key={avatar.key} className={"avatar-choice "+(profileAvatarKey===avatar.key?"selected":"")} onClick={()=>saveStudentAvatar(avatar.key)} disabled={avatarBusy}>
              <span className="avatar-choice-image" style={{background:avatar.color}}>{avatar.emoji}</span><span>{avatar.label}</span>
            </button>)}
          </div>
          <div className="avatar-picker-footer"><button type="button" className="secondary-button" onClick={()=>saveStudentAvatar(null)} disabled={avatarBusy}>{t("Përdor inicialet")}</button><span>{avatarBusy?"Duke ruajtur...":"Përzgjedhja ruhet automatikisht."}</span></div>
        </section>
      </div>}
      {activePage === "Profili Im" && <section className="panel admin-enrollments-panel profile-management-panel">
        <header className="admin-enrollment-heading profile-management-heading">
          <div>
            <span className="eyebrow">{t("MENAXHIMI I PROFILIT")}</span>
            <h2>{t("Profili im")}</h2>
            <p>{isStudent
              ? t("Shiko të dhënat personale, identifikimin dhe historikun tënd akademik.")
              : t("Shiko informacionin e llogarisë dhe përkatësinë tënde në sistemin APAS.")}</p>
          </div>
          <button type="button" className="primary-action" onClick={() => setAvatarPickerOpen(true)}>
            <Star size={15}/>{t("Personalizo avatarin")}
          </button>
        </header>

        <article className="profile-management-hero">
          <div className="profile-management-cover"/>
          <div className="profile-management-identity">
            <div className="profile-management-avatar">
              {isStudent && profilePhotoPreview
                ? <img className="profile-management-avatar-image" src={profilePhotoPreview} alt={t("Parapamje e fotos së profilit")}/>
                : selectedProfileAvatar
                  ? <div className="profile-management-avatar-image profile-management-avatar-emoji" style={{background:selectedProfileAvatar.color}}>{selectedProfileAvatar.emoji}</div>
                  : <div className="profile-management-avatar-image profile-management-avatar-placeholder">{profileInitials}</div>}
              <button type="button" className="profile-avatar-action" title={t("Zgjidh avatar nga APAS")} aria-label={t("Personalizo avatarin")} onClick={() => setAvatarPickerOpen(true)}>
                <Star size={15}/>
              </button>
              {isStudent && <label className="profile-photo-action" title={t("Zgjidh foto për parapamje")}>
                <Camera size={16}/>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
                    setDataError("Zgjidh një foto JPG, PNG ose WEBP deri në 5 MB.");
                    event.target.value = "";
                    return;
                  }
                  const reader = new FileReader();
                  reader.onload = () => setProfilePhotoPreview(String(reader.result || ""));
                  reader.readAsDataURL(file);
                  setDataError("");
                }}/>
              </label>}
            </div>

            <div className="profile-management-name">
              <span className="eyebrow">{isStudent ? t("PROFILI STUDENTOR") : t("PROFILI I LLOGARISË")}</span>
              <h2>{profileName}</h2>
              <p>{isStudent
                ? <>{studentProfile?.program_name || t("Programi i studimit")} <span>·</span> {studentProfile?.degree_level || t("Student")}</>
                : profileRole}</p>
              <span className={"profile-management-status" + (user?.is_active === false ? " is-inactive" : "")}>
                <i/>{user?.is_active === false ? t("Llogari joaktive") : t("Llogari aktive")}
              </span>
            </div>
            <div className="profile-management-role">
              <ShieldCheck size={15}/>{profileRole}
            </div>
          </div>
          <p className="profile-management-note">{isStudent
            ? t("Avatarët e APAS ruhen në profil. Fotoja e ngarkuar këtu shërben si parapamje në këtë sesion.")
            : t("Personalizo avatarin nga galeria e APAS. Përzgjedhja ruhet në profilin tënd.")}</p>
        </article>

        <div className="profile-management-summary">
          <article className="profile-summary-card">
            <span className="profile-summary-icon"><Mail size={18}/></span>
            <div><span>{t("ADRESA E EMAIL-IT")}</span><strong>{profileEmail || "—"}</strong></div>
          </article>
          <article className="profile-summary-card">
            <span className="profile-summary-icon"><ShieldCheck size={18}/></span>
            <div><span>{t("ROLI NË SISTEM")}</span><strong>{profileRole}</strong></div>
          </article>
          <article className="profile-summary-card">
            <span className="profile-summary-icon"><GraduationCap size={18}/></span>
            <div>
              <span>{isStudent ? t("PROGRAMI I STUDIMIT") : t("DEPARTAMENTI")}</span>
              <strong>{isStudent ? studentProfile?.program_name || "—" : profileDepartment || (isAdmin ? t("Administrimi i sistemit APAS") : "—")}</strong>
            </div>
          </article>
        </div>

        <div className={"profile-management-content" + (isStudent ? " has-history" : "")}>
          <section className="profile-management-card">
            <div className="profile-management-card-heading">
              <span className="profile-management-card-icon"><CircleUserRound size={18}/></span>
              <div><span className="eyebrow">{t("TË DHËNAT E LLOGARISË")}</span><h3>{t("Informacion personal")}</h3></div>
            </div>
            <div className="profile-management-fields">
              <div><span>{t("Emri i plotë")}</span><strong>{profileName}</strong></div>
              <div><span>{t("Adresa e email-it")}</span><strong>{profileEmail || "—"}</strong></div>
              <div><span>{t("Roli në sistem")}</span><strong>{profileRole}</strong></div>
              {isStudent && <>
                <div><span>{t("Numri i studentit")}</span><strong>{studentProfile?.student_number || "—"}</strong></div>
                <div><span>{t("Viti i regjistrimit")}</span><strong>{studentProfile?.enrollment_year || "—"}</strong></div>
                <div><span>{t("Niveli i studimit")}</span><strong>{studentProfile?.degree_level || "—"}</strong></div>
                <div><span>{t("Fakulteti")}</span><strong>{studentProfile?.faculty_name || "—"}</strong></div>
                <div><span>{t("Departamenti")}</span><strong>{studentProfile?.department_name || "—"}</strong></div>
                <div className="profile-management-field-wide"><span>{t("Programi i studimit")}</span><strong>{studentProfile?.program_name || "—"}</strong></div>
              </>}
              {!isStudent && (profileRole === "Professor" || profileRole === "AcademicDirector") && <div><span>{t("Departamenti")}</span><strong>{accountProfile?.department_name || t("Nuk është caktuar")}</strong></div>}
              {!isStudent && isAdmin && <div><span>{t("Fusha e aksesit")}</span><strong>{t("Administrimi i sistemit APAS")}</strong></div>}
            </div>
          </section>

          {isStudent && <section className="profile-management-card profile-history-card">
            <div className="profile-management-card-heading">
              <span className="profile-management-card-icon"><CalendarDays size={18}/></span>
              <div>
                <span className="eyebrow">{t("ECURIA AKADEMIKE")}</span>
                <h3>{t("Historiku vjetor akademik")}</h3>
                <p>{studentAcademicHistory.length} {t("vite akademike të regjistruara")}</p>
              </div>
            </div>
            {studentAcademicHistoryError
              ? <div className="data-error" role="alert">{studentAcademicHistoryError}</div>
              : studentAcademicHistory.length
                ? <div className="table-scroll profile-history-table-wrap">
                    <table className="enrollment-table profile-history-table">
                      <thead><tr>
                        <th>{t("Viti akademik")}</th>
                        <th>{t("Programi i studimit")}</th>
                        <th>{t("Viti i studimit")}</th>
                        <th>{t("Grupi")}</th>
                        <th>{t("Statusi")}</th>
                      </tr></thead>
                      <tbody>
                        {studentAcademicHistory.map(item => {
                          const statusLabel = item.status === "ACTIVE" ? t("Aktiv")
                            : item.status === "REPEATING" ? t("Përsëritës")
                            : item.status === "INTERRUPTED" ? t("I ndërprerë")
                            : item.status === "GRADUATED" ? t("Diplomuar")
                            : item.status === "WITHDRAWN" ? t("Tërhequr")
                            : item.status;
                          const statusTone = item.status === "ACTIVE" || item.status === "GRADUATED"
                            ? "passed"
                            : item.status === "WITHDRAWN" ? "failed" : "pending";
                          return <tr key={item.id}>
                            <td><strong>{item.academic_year}</strong>{item.is_current ? <small> · {t("Viti aktual")}</small> : null}</td>
                            <td>{item.program_name || "—"}</td>
                            <td>{item.study_year}</td>
                            <td>{item.group_name || "—"}</td>
                            <td><span className={"status-pill " + statusTone}>{statusLabel}</span></td>
                          </tr>;
                        })}
                      </tbody>
                    </table>
                  </div>
                : <div className="profile-history-empty">{t("Historiku akademik nuk është regjistruar ende. Kur administrata të importojë të dhënat, ato do të shfaqen këtu.")}</div>}
          </section>}
        </div>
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
      <section className="bottom">
        <article className="panel program-progress-panel"><div className="panel-title"><Target/><div><h2>{t("Progresi drejt përfundimit")}</h2><p>{programProgress?.program_name || "Programi i studimit"} · {programProgress?.degree_level || ""}</p></div></div>
          <div className="progress"><div className="ring">{programProgress?.completion_percent ?? 0}<small>%</small></div><div><b>{programProgress?.earned_credits ?? 0} / {programProgress?.total_program_credits ?? 0} ECTS</b><p>{programProgress?.remaining_credits ?? 0} ECTS të mbetura për t'u përfunduar sipas katalogut aktual të programit.</p></div></div>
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
