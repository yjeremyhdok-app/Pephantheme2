import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const isEditableTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  Boolean(target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]'));

// Prevent Safari/iOS from showing the selection loupe or native callout on
// the app surface. Form controls are intentionally excluded so they remain
// selectable/editable while typing.
document.addEventListener("selectstart", (e) => {
  if (!isEditableTarget(e.target)) e.preventDefault();
});
document.addEventListener("contextmenu", (e) => {
  if (!isEditableTarget(e.target)) e.preventDefault();
});

// Safari exposes pinch and gesture zoom through these non-standard events.
// The viewport meta tag handles normal browser zoom; these guards cover the
// native gesture path used by iOS long-press/double-tap interactions.
for (const eventName of ["gesturestart", "gesturechange", "gestureend", "dblclick"]) {
  document.addEventListener(eventName, (e) => {
    if (!isEditableTarget(e.target)) e.preventDefault();
  }, { passive: false });
}

createRoot(document.getElementById("root")!).render(<App />);
