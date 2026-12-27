import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
// The shared login cookie only works on voedgoem.app, so the old address forwards there.
if (window.location.hostname === "commontime.guidomors.workers.dev") {
  window.location.replace(`https://commontime.voedgoem.app${window.location.pathname}${window.location.search}${window.location.hash}`);
} else createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
