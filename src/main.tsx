import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource/libre-franklin/400.css";
import "@fontsource/libre-franklin/700.css";
import "./styles.css";
import { wornPrint } from "./worn.js";
// The shared login cookie only works on voedgoem.app, so the old address forwards there.
if (window.location.hostname === "commontime.guidomors.workers.dev") {
  window.location.replace(`https://commontime.voedgoem.app${window.location.pathname}${window.location.search}${window.location.hash}`);
} else {
  wornPrint();
  createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
}
