import React, { useState } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/v1";

export default function AccountActivation() {
  const token = new URLSearchParams(window.location.search).get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [activated, setActivated] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!token) return setError("Linku i aktivizimit mungon ose nuk është i plotë.");
    if (password.length < 12) return setError("Fjalëkalimi duhet të ketë të paktën 12 karaktere.");
    if (password !== confirmPassword) return setError("Fjalëkalimet nuk përputhen.");

    setBusy(true);
    try {
      const response = await fetch(API_BASE + "/auth/activate-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, new_password: password })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail || "Aktivizimi i llogarisë dështoi.");
      setActivated(true);
      setMessage(data.message || "Llogaria u aktivizua me sukses. Tani mund të identifikohesh.");
      setPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(err.message || "Ndodhi një gabim gjatë aktivizimit.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24,background:"linear-gradient(135deg,#0b1728,#142b45)",fontFamily:"Inter,system-ui,sans-serif"}}>
      <section style={{width:"100%",maxWidth:460,background:"#fff",borderRadius:20,padding:32,boxShadow:"0 24px 70px #0005"}}>
        <div style={{fontSize:13,fontWeight:800,letterSpacing:2,color:"#3976b9"}}>APAS · ACCOUNT SECURITY</div>
        <h1 style={{fontSize:28,margin:"12px 0 8px",color:"#14243a"}}>{activated ? "Llogaria u aktivizua" : "Aktivizo llogarinë"}</h1>
        <p style={{color:"#64748b",lineHeight:1.6,marginBottom:24}}>
          {activated ? "Procesi përfundoi. Mund të hysh në APAS me email-in dhe fjalëkalimin e ri." : "Vendos një fjalëkalim personal për të përfunduar aktivizimin e llogarisë."}
        </p>
        {!activated && <form onSubmit={submit}>
          <label style={{display:"block",fontWeight:650,fontSize:14,marginBottom:8,color:"#26364a"}}>Fjalëkalimi i ri</label>
          <input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} required style={fieldStyle} placeholder="Të paktën 12 karaktere"/>
          <label style={{display:"block",fontWeight:650,fontSize:14,margin:"18px 0 8px",color:"#26364a"}}>Konfirmo fjalëkalimin</label>
          <input type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} minLength={12} required style={fieldStyle} placeholder="Shkruaje përsëri"/>
          {error && <p role="alert" style={{color:"#b42318",fontSize:14,marginTop:14}}>{error}</p>}
          <button disabled={busy} type="submit" style={buttonStyle}>{busy ? "Duke aktivizuar..." : "Aktivizo llogarinë"}</button>
        </form>}
        {activated && <div style={{padding:14,background:"#ecfdf3",borderRadius:10,color:"#067647"}}>{message}<a href="/" style={{display:"block",marginTop:16,color:"#175cd3",fontWeight:700}}>Kalo te hyrja në APAS</a></div>}
        {!activated && !error && !token && <p role="alert" style={{color:"#b42318"}}>Nuk u gjet token aktivizimi në link.</p>}
      </section>
    </main>
  );
}

const fieldStyle = {width:"100%",boxSizing:"border-box",padding:"13px 14px",border:"1px solid #cbd5e1",borderRadius:10,fontSize:15,outlineColor:"#3976b9"};
const buttonStyle = {width:"100%",marginTop:24,padding:14,border:0,borderRadius:10,background:"#245d91",color:"#fff",fontSize:15,fontWeight:750,cursor:"pointer"};
