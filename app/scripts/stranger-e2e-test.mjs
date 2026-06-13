/**
 * FULL stranger-match end-to-end test — simulates two browser windows through
 * the entire flow, over the EXACT transports the frontend now uses
 * (REST + native WebSocket /ws-native):
 *
 *   1. devb joins the queue (clicks "Find a partner")
 *   2. devb subscribes /user/queue/match-found over STOMP
 *   3. devc joins the same domain → server pairs them
 *   4. devb gets the match (push AND poll fallback both checked)
 *   5. Both load session detail → opponent names resolve (no "Connecting…")
 *   6. devb sends chat via REST → devc receives topic broadcast + history has it
 *   7. devc sends a WebRTC offer via STOMP → devb receives it on its signal queue
 */
import { Client } from "@stomp/stompjs";

const API = "http://localhost:8080";
const WS = "ws://localhost:8080/ws-native";
const results = [];
const check = (name, ok, detail = "") => { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

const login = async (email) => {
  const r = await fetch(`${API}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "hunter22!" }) });
  const d = await r.json();
  return { token: d.accessToken, id: d.user.id, name: d.user.name };
};
const rest = (t) => async (method, path, body) => {
  const r = await fetch(`${API}${path}`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` }, body: body ? JSON.stringify(body) : undefined });
  let json = null; try { json = await r.json(); } catch {}
  return { status: r.status, json };
};
const stomp = (t) => new Promise((res, rej) => {
  const c = new Client({ brokerURL: WS, connectHeaders: { Authorization: `Bearer ${t}` }, reconnectDelay: 0, debug: () => {}, onConnect: () => res(c), onStompError: (f) => rej(new Error(f.headers?.message)) });
  c.activate(); setTimeout(() => rej(new Error("connect timeout")), 8000);
});

const main = async () => {
  const devb = await login("devb@example.com");
  const devc = await login("devc@example.com");
  const b = rest(devb.token), c = rest(devc.token);
  await b("DELETE", "/api/stranger/queue"); await c("DELETE", "/api/stranger/queue");
  await new Promise((r) => setTimeout(r, 300));

  // 1+2: devb queues and listens for the match push
  const sb = await stomp(devb.token);
  let pushedMatch = null;
  sb.subscribe("/user/queue/match-found", (m) => { pushedMatch = JSON.parse(m.body); });
  const j1 = await b("POST", "/api/stranger/queue", { domain: "Frontend" });
  check("devb queued", j1.status === 200 && j1.json.queued === true);

  // 3: devc joins → instant match for devc
  const j2 = await c("POST", "/api/stranger/queue", { domain: "Frontend" });
  const sessionId = j2.json.sessionId;
  check("devc matched instantly", !!sessionId, `session ${sessionId}`);

  // 4: devb gets the match — push and poll fallback
  await new Promise((r) => setTimeout(r, 1500));
  check("devb received match PUSH", pushedMatch?.sessionId === sessionId, `opponent: ${pushedMatch?.opponentName}`);
  const st = await b("GET", "/api/stranger/status");
  check("devb POLL fallback returns match", st.json.sessionId === sessionId);

  // 5: both load the session — names resolve (the "Connecting…" fix)
  const db = await b("GET", `/api/sessions/${sessionId}`);
  const dc = await c("GET", `/api/sessions/${sessionId}`);
  check("devb sees opponent name", db.json.strangerOpponentName === devc.name || db.json.developerName === devc.name, `sees "${db.json.strangerOpponentName ?? db.json.developerName}"`);
  check("devc sees opponent name", dc.json.developerName === devb.name || dc.json.strangerOpponentName === devb.name, `sees "${dc.json.developerName ?? dc.json.strangerOpponentName}"`);

  // 6: chat — devb sends via REST; devc receives broadcast; history has it
  const sc = await stomp(devc.token);
  let gotChat = false;
  sc.subscribe(`/topic/sessions/${sessionId}`, (m) => { if (JSON.parse(m.body).body === "stranger-room-hello") gotChat = true; });
  await new Promise((r) => setTimeout(r, 400));
  const sent = await b("POST", `/api/sessions/${sessionId}/messages`, { body: "stranger-room-hello" });
  check("REST chat send accepted", sent.status === 200, `seq ${sent.json?.seq}`);
  await new Promise((r) => setTimeout(r, 1500));
  check("devc received chat broadcast", gotChat);
  const hist = await c("GET", `/api/sessions/${sessionId}/messages`);
  check("chat history (poll path) has it", (hist.json || []).some((e) => e.body === "stranger-room-hello"));

  // 7: WebRTC signaling — devc offers, devb receives on its signal queue
  let gotOffer = false;
  sb.subscribe(`/user/queue/sessions/${sessionId}/signal`, (m) => { if (JSON.parse(m.body).type === "offer") gotOffer = true; });
  await new Promise((r) => setTimeout(r, 400));
  sc.publish({ destination: `/app/sessions/${sessionId}/signal`, body: JSON.stringify({ type: "offer", toUserId: devb.id, payload: { sdp: "x" } }) });
  await new Promise((r) => setTimeout(r, 1500));
  check("devb received WebRTC offer", gotOffer);

  sb.deactivate(); sc.deactivate();
  await b("DELETE", "/api/stranger/queue"); await c("DELETE", "/api/stranger/queue");

  const failed = results.filter(([, ok]) => !ok);
  console.log("");
  console.log(failed.length === 0 ? `ALL ${results.length} CHECKS PASS` : `${failed.length}/${results.length} FAILED: ${failed.map(([n]) => n).join(", ")}`);
  process.exit(failed.length === 0 ? 0 : 1);
};
main().catch((e) => { console.error("TEST ERROR:", e.message); process.exit(1); });
