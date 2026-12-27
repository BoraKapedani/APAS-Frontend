import React, { useCallback, useEffect, useMemo, useState } from "react";
import { translate } from "../i18n";
import {
  Users, Plus, RefreshCw, Edit2, Archive, UserPlus, History, X, GraduationCap
} from "lucide-react";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";

async function request(path, token, options = {}) {
  let response;
  try {
    response = await fetch(API_BASE + path, {
      ...options,
      headers: {
        ...(options.headers || {}),
        ...(token ? { Authorization: "Bearer " + token } : {})
      }
    });
  } catch (error) {
    throw new Error(error?.message || "Nuk u arrit lidhja me APAS API.");
  }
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

function queryString(values) {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== "" && value != null) params.set(key, String(value));
  });
  return params.toString();
}

export default function StudentGroups({ token, language = "sq" }) {
  const t = value => translate(value, language);
  const [options, setOptions] = useState({ academic_years: [], programs: [] });
  const [filters, setFilters] = useState({ academic_year_id: "", program_id: "", study_year: "1" });
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [members, setMembers] = useState([]);
  const [eligibleStudents, setEligibleStudents] = useState([]);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [groupForm, setGroupForm] = useState({ name: "", capacity: "" });
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [search, setSearch] = useState("");
  const [eligibleSearch, setEligibleSearch] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [historyRows, setHistoryRows] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [loadingEligible, setLoadingEligible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selectedGroup = groups.find(item => item.id === selectedGroupId) || null;
  const selectedProgram = options.programs.find(item => String(item.id) === filters.program_id) || null;
  const programForGroup = group =>
    options.programs.find(item => String(item.id) === String(group?.program_id)) || null;
  const selectedGroupProgram = programForGroup(selectedGroup);
  const degreeLevelLabel = level => {
    const raw = String(level || "").trim();
    if (!raw) return "";
    const normalized = raw.toLocaleLowerCase("en").replace(/[_-]+/g, " ").replace(/\\s+/g, " ");
    const labels = {
      bachelor: "Bachelor",
      "bachelor degree": "Bachelor",
      "bachelor's degree": "Bachelor",
      "master professional": language === "en" ? "Professional Master" : "Master Profesional",
      "professional master": language === "en" ? "Professional Master" : "Master Profesional",
      "master profesional": language === "en" ? "Professional Master" : "Master Profesional",
      "master of science": language === "en" ? "Master of Science" : "Master Shkencor",
      "master scientific": language === "en" ? "Master of Science" : "Master Shkencor",
      "scientific master": language === "en" ? "Master of Science" : "Master Shkencor",
      "master shkencor": language === "en" ? "Master of Science" : "Master Shkencor"
    };
    return labels[normalized] || raw;
  };
  const programLabel = program => {
    const degreeLevel = degreeLevelLabel(program?.degree_level);
    const name = String(program?.name || "").trim();
    return [degreeLevel, name].filter(Boolean).join(" · ") || "—";
  };
  const maxStudyYear = Math.max(1, Number(selectedProgram?.duration_years) || 8);

  const loadOptions = useCallback(async () => {
    setLoadingOptions(true);
    setError("");
    try {
      const data = await request("/students/groups/options", token);
      setOptions({
        academic_years: Array.isArray(data.academic_years) ? data.academic_years : [],
        programs: Array.isArray(data.programs) ? data.programs : []
      });
      setFilters(current => ({
        academic_year_id: current.academic_year_id || String(data.academic_years.find(year => year.is_current)?.id || data.academic_years[0]?.id || ""),
        program_id: current.program_id || String(data.programs[0]?.id || ""),
        study_year: current.study_year || "1"
      }));
    } catch (err) {
      setError(err.message || t("Nuk u ngarkuan programet dhe vitet akademike."));
    } finally {
      setLoadingOptions(false);
    }
  }, [token, language]);

  const loadGroups = useCallback(async () => {
    if (!filters.academic_year_id || !filters.program_id || !filters.study_year) {
      setGroups([]);
      setSelectedGroupId(null);
      return;
    }
    setLoadingGroups(true);
    setError("");
    try {
      const data = await request("/students/groups?" + queryString(filters), token);
      const rows = Array.isArray(data) ? data : [];
      setGroups(rows);
      setSelectedGroupId(current => rows.some(item => item.id === current) ? current : (rows[0]?.id ?? null));
    } catch (err) {
      setGroups([]);
      setSelectedGroupId(null);
      setError(err.message || t("Grupet studentore nuk u ngarkuan."));
    } finally {
      setLoadingGroups(false);
    }
  }, [token, filters, language]);

  const loadMembers = useCallback(async groupId => {
    if (!groupId) {
      setMembers([]);
      return;
    }
    setLoadingMembers(true);
    try {
      const data = await request("/students/groups/" + groupId + "/students", token);
      setMembers(Array.isArray(data) ? data : []);
    } catch (err) {
      setMembers([]);
      setError(err.message || t("Lista e studentëve nuk u ngarkua."));
    } finally {
      setLoadingMembers(false);
    }
  }, [token, language]);

  useEffect(() => { loadOptions(); }, [loadOptions]);
  useEffect(() => {
    if (!loadingOptions) loadGroups();
  }, [loadingOptions, loadGroups]);
  useEffect(() => { loadMembers(selectedGroupId); }, [selectedGroupId, loadMembers]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter(item => !q || [item.name, item.program_name, item.academic_year].some(value => String(value || "").toLowerCase().includes(q)));
  }, [groups, search]);

  const filteredEligibleStudents = useMemo(() => {
    const q = eligibleSearch.trim().toLowerCase();
    return eligibleStudents.filter(item => !q || [item.full_name, item.student_number, item.email, item.group_name].some(value => String(value || "").toLowerCase().includes(q)));
  }, [eligibleStudents, eligibleSearch]);

  const totalAssigned = groups.reduce((sum, item) => sum + Number(item.student_count || 0), 0);
  const capacityRemaining = groups.reduce((sum, item) => sum + (item.capacity == null ? 0 : Math.max(0, Number(item.capacity) - Number(item.student_count || 0))), 0);

  async function refreshAll() {
    setMessage("");
    setError("");
    await loadGroups();
    if (selectedGroupId) await loadMembers(selectedGroupId);
  }

  function openCreateGroup() {
    setEditingGroup(null);
    setGroupForm({ name: "", capacity: "" });
    setError("");
    setShowGroupModal(true);
  }

  function openEditGroup(group) {
    setEditingGroup(group);
    setGroupForm({ name: group.name, capacity: group.capacity == null ? "" : String(group.capacity) });
    setError("");
    setShowGroupModal(true);
  }

  async function saveGroup(event) {
    event.preventDefault();
    if (!filters.academic_year_id || !filters.program_id) {
      setError(t("Zgjidh vitin akademik dhe programin."));
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const payload = editingGroup
        ? { name: groupForm.name.trim(), capacity: groupForm.capacity === "" ? null : Number(groupForm.capacity) }
        : {
            academic_year_id: Number(filters.academic_year_id),
            program_id: Number(filters.program_id),
            study_year: Number(filters.study_year),
            name: groupForm.name.trim(),
            capacity: groupForm.capacity === "" ? null : Number(groupForm.capacity)
          };
      const saved = await request(
        editingGroup ? "/students/groups/" + editingGroup.id : "/students/groups",
        token,
        {
          method: editingGroup ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }
      );
      setShowGroupModal(false);
      setMessage(editingGroup ? t("Grupi u përditësua.") : t("Grupi u krijua."));
      await loadGroups();
      setSelectedGroupId(saved.id);
    } catch (err) {
      setError(err.message || t("Grupi nuk u ruajt."));
    } finally {
      setBusy(false);
    }
  }

  async function archiveGroup(group) {
    if (Number(group.student_count || 0) > 0) return;
    if (!window.confirm(t("Të arkivohet ky grup bosh?"))) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/students/groups/" + group.id, token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: false })
      });
      setMessage(t("Grupi u arkivua."));
      await loadGroups();
      if (selectedGroupId === group.id) setSelectedGroupId(null);
    } catch (err) {
      setError(err.message || t("Grupi nuk u arkivua."));
    } finally {
      setBusy(false);
    }
  }

  async function openAssignStudents() {
    if (!selectedGroup || !selectedGroup.is_active) return;
    setShowAssignModal(true);
    setSelectedStudentIds([]);
    setEligibleSearch("");
    setError("");
    setLoadingEligible(true);
    try {
      const data = await request("/students/groups/eligible-students?" + queryString({
        academic_year_id: selectedGroup.academic_year_id,
        program_id: selectedGroup.program_id,
        study_year: selectedGroup.study_year
      }), token);
      setEligibleStudents(Array.isArray(data) ? data : []);
    } catch (err) {
      setEligibleStudents([]);
      setError(err.message || t("Studentët e disponueshëm nuk u ngarkuan."));
    } finally {
      setLoadingEligible(false);
    }
  }

  function toggleStudent(studentId) {
    setSelectedStudentIds(current => current.includes(studentId)
      ? current.filter(id => id !== studentId)
      : [...current, studentId]);
  }

  async function assignStudents(event) {
    event.preventDefault();
    if (!selectedGroup || !selectedStudentIds.length) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await request("/students/groups/" + selectedGroup.id + "/assignments", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_ids: selectedStudentIds,
          reason: t("Caktim ose transferim nga moduli Grupet Studentore")
        })
      });
      setShowAssignModal(false);
      setMessage(String(result.assigned || 0) + " " + t("studentë u caktuan ose transferuan."));
      await loadGroups();
      await loadMembers(selectedGroup.id);
    } catch (err) {
      setError(err.message || t("Caktimi i studentëve dështoi."));
    } finally {
      setBusy(false);
    }
  }

  async function removeStudent(student) {
    if (!selectedGroup) return;
    if (!window.confirm(t("Të hiqet studenti nga ky grup?"))) return;
    setBusy(true);
    setError("");
    try {
      await request("/students/groups/" + selectedGroup.id + "/students/" + student.student_id, token, { method: "DELETE" });
      setMessage(t("Studenti u hoq nga grupi."));
      await loadGroups();
      await loadMembers(selectedGroup.id);
    } catch (err) {
      setError(err.message || t("Studenti nuk u hoq nga grupi."));
    } finally {
      setBusy(false);
    }
  }

  async function toggleHistory() {
    if (!selectedGroup) return;
    if (showHistory) {
      setShowHistory(false);
      return;
    }
    setLoadingMembers(true);
    try {
      const data = await request("/students/groups/" + selectedGroup.id + "/history", token);
      setHistoryRows(Array.isArray(data) ? data : []);
      setShowHistory(true);
    } catch (err) {
      setError(err.message || t("Historiku i transferimeve nuk u ngarkua."));
    } finally {
      setLoadingMembers(false);
    }
  }

  return <section className="panel admin-enrollments-panel student-groups-panel">
    <header className="student-groups-heading">
      <div>
        <span className="eyebrow">{t("ORGANIZIMI AKADEMIK")}</span>
        <h2>{t("Grupet Studentore")}</h2>
        <p>{t("Organizo studentët sipas programit, vitit të studimit dhe vitit akademik.")}</p>
      </div>
      <div className="student-groups-actions">
        <button type="button" className="secondary-action" onClick={refreshAll} disabled={loadingGroups || loadingOptions}>
          <RefreshCw size={14} className={loadingGroups ? "is-spinning" : ""}/>{t("Rifresko")}
        </button>
        <button type="button" className="primary-action" onClick={openCreateGroup} disabled={loadingOptions || !options.programs.length || !options.academic_years.length}>
          <Plus size={15}/>{t("Krijo grup")}
        </button>
      </div>
    </header>

    <div className="student-groups-metrics">
      <article><span className="student-groups-metric-icon"><Users size={17}/></span><div><strong>{groups.length}</strong><small>{t("Grupe në këtë përzgjedhje")}</small></div></article>
      <article><span className="student-groups-metric-icon"><GraduationCap size={17}/></span><div><strong>{totalAssigned}</strong><small>{t("Studentë të caktuar")}</small></div></article>
      <article><span className="student-groups-metric-icon"><UserPlus size={17}/></span><div><strong>{capacityRemaining}</strong><small>{t("Vende të lira në grupet me kapacitet")}</small></div></article>
    </div>

    {message && <div className="success-message student-groups-feedback" role="status">{message}</div>}
    {error && <div className="form-error student-groups-feedback" role="alert">{error}</div>}

    <div className="admin-enrollment-filters student-groups-filters">
      <select value={filters.academic_year_id} onChange={event=>{setSelectedGroupId(null);setShowHistory(false);setFilters(current=>({...current,academic_year_id:event.target.value}));}} aria-label={t("Viti akademik")}>
        {options.academic_years.map(item=><option key={item.id} value={String(item.id)}>{item.label}{item.is_current ? " · "+t("Aktual") : ""}</option>)}
      </select>
      <select value={filters.program_id} onChange={event=>{setSelectedGroupId(null);setShowHistory(false);setFilters(current=>({...current,program_id:event.target.value}));}} aria-label={t("Programi i studimit")}>
        {options.programs.map(item=><option key={item.id} value={String(item.id)}>{programLabel(item)}</option>)}
      </select>
      <select value={filters.study_year} onChange={event=>{setSelectedGroupId(null);setShowHistory(false);setFilters(current=>({...current,study_year:event.target.value}));}} aria-label={t("Viti i studimit")}>
        {Array.from({length:maxStudyYear},(_,index)=>index+1).map(value=><option key={value} value={String(value)}>{t("Viti")+" "+value}</option>)}
      </select>
      <input value={search} onChange={event=>setSearch(event.target.value)} placeholder={t("Kërko grup...")} aria-label={t("Kërko grup")}/>
    </div>

    <div className="student-groups-workspace">
      <aside className="student-groups-directory">
        <div className="student-groups-section-heading">
          <div><h3>{t("Grupet")}</h3><small>{filteredGroups.length} {t("rezultate")}</small></div>
          <button type="button" className="student-groups-add-icon" onClick={openCreateGroup} aria-label={t("Krijo grup")}><Plus size={17}/></button>
        </div>
        {loadingGroups
          ? <div className="student-groups-empty">{t("Duke ngarkuar grupet...")}</div>
          : filteredGroups.length
            ? <div className="student-groups-list">
                {filteredGroups.map(group=>{
                  const groupProgram = programForGroup(group);
                  const degreeLabel = degreeLevelLabel(groupProgram?.degree_level);
                  return <button type="button" key={group.id} className={selectedGroupId===group.id ? "student-group-card active" : "student-group-card"} onClick={()=>{setSelectedGroupId(group.id);setShowHistory(false);}}>
                    <span className="student-group-card-icon"><Users size={17}/></span>
                    <span className="student-group-card-copy">
                      <strong>{group.name}</strong>
                      <span className="student-group-card-meta">
                        {degreeLabel && <span className="student-group-degree-badge">{degreeLabel}</span>}
                        <small>{(groupProgram?.name || group.program_name)+" · "+t("Viti")+" "+group.study_year+" · "+group.student_count+" "+t("studentë")}</small>
                      </span>
                    </span>
                    <span className={group.is_active ? "student-group-dot" : "student-group-dot is-archived"}/>
                  </button>;
                })}
              </div>
            : <div className="student-groups-empty">
                <Users size={25}/>
                <strong>{t("Nuk ka ende grupe")}</strong>
                <span>{t("Krijo grupin e parë për këtë degë dhe vit studimi.")}</span>
                <button type="button" className="primary-action" onClick={openCreateGroup}><Plus size={14}/>{t("Krijo grup")}</button>
              </div>}
      </aside>

      <section className="student-groups-detail">
        {selectedGroup ? <>
          <header className="student-groups-detail-heading">
            <div>
              <span className="eyebrow">{selectedGroup.academic_year+" · "+t("Viti")+" "+selectedGroup.study_year}</span>
              <h3>{selectedGroup.name}</h3>
              <div className="student-groups-program-line">
                {degreeLevelLabel(selectedGroupProgram?.degree_level) && <span className="student-group-degree-badge">{degreeLevelLabel(selectedGroupProgram?.degree_level)}</span>}
                <p>{selectedGroupProgram?.name || selectedGroup.program_name}</p>
              </div>
            </div>
            <div className="student-groups-detail-actions">
              <button type="button" className="secondary-action" onClick={()=>openEditGroup(selectedGroup)} disabled={loadingGroups}><Edit2 size={13}/>{t("Ndrysho")}</button>
              <button type="button" className="secondary-action" onClick={toggleHistory} disabled={loadingMembers||loadingGroups}><History size={13}/>{t("Historiku")}</button>
              {selectedGroup.is_active && <button type="button" className="primary-action" onClick={openAssignStudents} disabled={loadingGroups||busy}><UserPlus size={14}/>{t("Cakto studentë")}</button>}
              {!selectedGroup.is_active && <span className="student-group-archived-label">{t("Arkivuar")}</span>}
            </div>
          </header>
          <div className="student-groups-detail-summary">
            <div><span>{t("Studentë në grup")}</span><strong>{selectedGroup.student_count}</strong></div>
            <div><span>{t("Kapaciteti")}</span><strong>{selectedGroup.capacity ?? "—"}</strong></div>
            <div><span>{t("Statusi")}</span><strong>{selectedGroup.is_active ? t("Aktiv") : t("Arkivuar")}</strong></div>
          </div>
          {showHistory ? <div className="table-scroll student-groups-table-wrap">
            <table className="admin-enrollment-table student-groups-table">
              <thead><tr><th>{t("Studenti")}</th><th>{t("Nga grupi")}</th><th>{t("Në grupin")}</th><th>{t("Arsyeja")}</th><th>{t("Data")}</th></tr></thead>
              <tbody>{historyRows.map(row=><tr key={row.id}><td><b>{row.full_name}</b><small>{row.student_number}</small></td><td>{row.previous_group_name || "—"}</td><td>{row.new_group_name || "—"}</td><td>{row.reason || "—"}</td><td>{row.changed_at ? new Date(row.changed_at).toLocaleString(language==="en"?"en-GB":"sq-AL") : "—"}</td></tr>)}
                {!historyRows.length && <tr><td colSpan="5" className="empty-cell">{t("Nuk ka histori transferimesh për këtë grup.")}</td></tr>}
              </tbody>
            </table>
          </div> : <div className="table-scroll student-groups-table-wrap">
            <table className="admin-enrollment-table student-groups-table">
              <thead><tr><th>{t("Studenti")}</th><th>{t("Numri i studentit")}</th><th>Email</th><th>{t("Statusi")}</th><th>{t("Veprime")}</th></tr></thead>
              <tbody>{members.map(student=><tr key={student.student_id}><td><b>{student.full_name}</b></td><td>{student.student_number}</td><td>{student.email}</td><td><span className={"status-pill "+(student.status==="ACTIVE"?"passed":student.status==="REPEATING"?"pending":"")}>{student.status==="ACTIVE"?t("Aktiv"):student.status==="REPEATING"?t("Përsëritës"):t(student.status)}</span></td><td><button type="button" className="secondary-action student-group-remove" onClick={()=>removeStudent(student)} disabled={busy}>{t("Hiq")}</button></td></tr>)}
                {!loadingMembers && !members.length && <tr><td colSpan="5" className="empty-cell">{t("Ky grup nuk ka ende studentë.")}</td></tr>}
                {loadingMembers && <tr><td colSpan="5" className="empty-cell">{t("Duke ngarkuar studentët...")}</td></tr>}
              </tbody>
            </table>
          </div>}
          {selectedGroup.is_active && Number(selectedGroup.student_count||0)===0 && <div className="student-group-archive-row"><span>{t("Grupet bosh mund të arkivohen pa humbur historikun.")}</span><button type="button" className="secondary-action student-group-archive-button" onClick={()=>archiveGroup(selectedGroup)} disabled={busy}><Archive size={13}/>{t("Arkivo grupin")}</button></div>}
        </> : <div className="student-groups-empty student-groups-empty-detail"><Users size={28}/><strong>{t("Zgjidh një grup")}</strong><span>{t("Përzgjidh një grup nga lista ose krijo një të ri.")}</span></div>}
      </section>
    </div>

    {showGroupModal && <div className="modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!busy)setShowGroupModal(false);}}>
      <section className="enrollment-modal student-group-modal" role="dialog" aria-modal="true" aria-labelledby="student-group-modal-title">
        <div className="modal-heading"><div><span className="eyebrow">{t("ORGANIZIMI AKADEMIK")}</span><h2 id="student-group-modal-title">{editingGroup?t("Ndrysho grupin"):t("Krijo grup të ri")}</h2></div><button type="button" className="modal-close" aria-label={t("Mbyll")} onClick={()=>setShowGroupModal(false)} disabled={busy}><X size={17}/></button></div>
        <form onSubmit={saveGroup}>
          {!editingGroup && <div className="student-group-modal-context">
            <span>{options.academic_years.find(item=>String(item.id)===filters.academic_year_id)?.label || "—"}</span>
            {degreeLevelLabel(selectedProgram?.degree_level) && <span className="student-group-degree-badge">{degreeLevelLabel(selectedProgram?.degree_level)}</span>}
            <span>{selectedProgram?.name || "—"}</span>
            <span>{t("Viti")+" "+filters.study_year}</span>
          </div>}
          <label>{t("Emri i grupit")}<input required maxLength="40" value={groupForm.name} onChange={event=>setGroupForm(current=>({...current,name:event.target.value}))} placeholder="p.sh. Grupi A"/></label>
          <label>{t("Kapaciteti maksimal (opsional)")}<input type="number" min="1" step="1" value={groupForm.capacity} onChange={event=>setGroupForm(current=>({...current,capacity:event.target.value}))} placeholder={t("Pa kufi të përcaktuar")}/></label>
          <p className="modal-hint">{t("Studentët transferohen pa humbur historikun e caktimeve të mëparshme.")}</p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="modal-actions"><button type="button" className="secondary-action" onClick={()=>setShowGroupModal(false)} disabled={busy}>{t("Anulo")}</button><button type="submit" className="primary-action" disabled={busy}>{busy?t("Duke ruajtur..."):t("Ruaj grupin")}</button></div>
        </form>
      </section>
    </div>}

    {showAssignModal && selectedGroup && <div className="modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!busy)setShowAssignModal(false);}}>
      <section className="enrollment-modal student-group-assign-modal" role="dialog" aria-modal="true" aria-labelledby="student-group-assign-title">
        <div className="modal-heading"><div><span className="eyebrow">{selectedGroup.program_name}</span><h2 id="student-group-assign-title">{t("Cakto studentë në")+" "+selectedGroup.name}</h2><p>{t("Zgjedhja e studentëve që janë në grup tjetër do të regjistrohet si transferim.")}</p></div><button type="button" className="modal-close" aria-label={t("Mbyll")} onClick={()=>setShowAssignModal(false)} disabled={busy}><X size={17}/></button></div>
        <input className="student-group-assign-search" value={eligibleSearch} onChange={event=>setEligibleSearch(event.target.value)} placeholder={t("Kërko emër, numër studenti ose grup...")} aria-label={t("Kërko studentë")}/>
        <div className="student-group-eligible-list">
          {loadingEligible ? <div className="student-groups-empty">{t("Duke ngarkuar studentët...")}</div>
            : filteredEligibleStudents.map(student=><label key={student.student_id} className={student.group_id===selectedGroup.id?"student-group-eligible-row is-current":"student-group-eligible-row"}>
                <input type="checkbox" checked={selectedStudentIds.includes(student.student_id)} disabled={student.group_id===selectedGroup.id} onChange={()=>toggleStudent(student.student_id)}/>
                <span className="student-group-eligible-copy"><strong>{student.full_name}</strong><small>{student.student_number} · {student.email}</small></span>
                <span className="student-group-current-label">{student.group_id===selectedGroup.id?t("Në këtë grup"):student.group_name ? t("Grupi aktual")+": "+student.group_name : t("Pa grup")}</span>
              </label>)}
          {!loadingEligible && !filteredEligibleStudents.length && <div className="student-groups-empty">{t("Nuk u gjetën studentë aktivë për këtë vit dhe program. Kontrollo fillimisht historikun akademik.")}</div>}
        </div>
        <div className="student-group-assign-footer"><span>{selectedStudentIds.length} {t("studentë të përzgjedhur")}</span><div className="modal-actions"><button type="button" className="secondary-action" onClick={()=>setShowAssignModal(false)} disabled={busy}>{t("Anulo")}</button><button type="button" className="primary-action" onClick={assignStudents} disabled={busy||!selectedStudentIds.length}>{busy?t("Duke ruajtur..."):t("Cakto / Transfero")}</button></div></div>
      </section>
    </div>}
  </section>;
}
