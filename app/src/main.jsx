import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";

// NOTE: React.StrictMode is intentionally NOT used.
// StrictMode double-invokes effects in development (mount → cleanup → mount),
// which breaks real-time features that join/leave rooms and queues on mount:
// the cleanup's "leave" races the re-mount's "join", corrupting server-side
// presence (stranger-match queue, GD room participants, WebRTC signaling).
// Production never double-invokes, so removing StrictMode makes dev match prod.
createRoot(document.getElementById("root")).render(
  <BrowserRouter
    future={{
      v7_startTransition: true,
      v7_relativeSplatPath: true,
    }}
  >
    <App />
  </BrowserRouter>
);
