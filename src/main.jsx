import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import AccountActivation from "./AccountActivation.jsx";
import "./styles.css";

const isActivationPage = window.location.pathname.replace(/\\/+$/, "") === "/activate-account";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {isActivationPage ? <AccountActivation /> : <App />}
  </React.StrictMode>
);
