import React from "react";
import ReactDOM from "react-dom/client";
import { view } from "@forge/bridge";
import App from "./App";
import "./styles/global.css";

// Auto-resize iframe to match content height
function autoResize() {
  const height = document.documentElement.scrollHeight;
  view.resize({ height });
}

const observer = new ResizeObserver(autoResize);
observer.observe(document.body);
window.addEventListener("load", autoResize);

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
