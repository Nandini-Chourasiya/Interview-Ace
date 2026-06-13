/**
 * Verifies the new transport-independent GD chat:
 *   1. devb sends a message via REST  (POST /api/gd/rooms/{id}/messages)
 *   2. devc (STOMP subscriber) receives the broadcast       — fast path
 *   3. devc's room-detail fetch contains the message        — 5s poll path
 *
 * If both pass, GD chat cannot fail end-to-end: sending never depends on the
 * sender's socket, and delivery has two independent paths.
 */
import { Client } from "@stomp/stompjs";

const API = "http://localhost:8080";
const WS = "ws://localhost:8080/ws-native";

const login = async (email) => {
  const r = await fetch(`${API}/api/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "hunter22!" }),
  });
  const d = await r.json();
  return { token: d.accessToken, id: d.user.id, name: d.user.name };
};
const rest = (token) => async (method, path, body) => {
  const r = await fetch(`${API}${path}`, {
    method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null; try { json = await r.json(); } catch {}
  return { status: r.status, json };
};
const connectStomp = (token) => new Promise((resolve, reject) => {
  const c = new Client({
    brokerURL: WS, connectHeaders: { Authorization: `Bearer ${token}` },
    reconnectDelay: 0, debug: () => {},
    onConnect: () => resolve(c),
    onStompError: (f) => reject(new Error(f.headers?.message || "stomp error")),
  });
  c.activate();
  setTimeout(() => reject(new Error("connect timeout")), 8000);
});

const main = async () => {
  const devb = await login("devb@example.com");
  const devc = await login("devc@example.com");
  const b = rest(devb.token), c = rest(devc.token);

  const room = await b("POST", "/api/gd/rooms", { category: "Tech", topic: "REST chat test", maxMembers: 10, durationSec: 600 });
  const roomId = room.json.id;
  await c("POST", `/api/gd/rooms/${roomId}/join`);
  console.log(`room ${roomId}: devb host, devc joined`);

  // devc listens on the topic (simulates the other browser window)
  const sc = await connectStomp(devc.token);
  let gotBroadcast = false;
  sc.subscribe(`/topic/gd/${roomId}/messages`, (m) => {
    const d = JSON.parse(m.body);
    if (d.body === "rest-send-hello") { gotBroadcast = true; console.log(`PASS broadcast: devc received "${d.body}" from ${d.fromName}`); }
  });
  await new Promise((r) => setTimeout(r, 400));

  // devb sends via REST — NO socket involved on the sender side at all
  const sent = await b("POST", `/api/gd/rooms/${roomId}/messages`, { body: "rest-send-hello" });
  console.log(`REST send status: ${sent.status}, persisted id: ${sent.json?.id}`);

  await new Promise((r) => setTimeout(r, 2500));

  // Poll path: devc fetches room detail — message must be there
  const detail = await c("GET", `/api/gd/rooms/${roomId}`);
  const inDetail = (detail.json?.recentMessages || []).some((m) => m.body === "rest-send-hello");
  console.log(`${inDetail ? "PASS" : "FAIL"} poll path: message ${inDetail ? "present" : "MISSING"} in room detail`);

  await b("POST", `/api/gd/rooms/${roomId}/leave`);
  await c("POST", `/api/gd/rooms/${roomId}/leave`);
  sc.deactivate();

  console.log("");
  console.log(`RESULT  rest-send: ${sent.status === 200 ? "PASS" : "FAIL"}   broadcast: ${gotBroadcast ? "PASS" : "FAIL"}   poll-backfill: ${inDetail ? "PASS" : "FAIL"}`);
  process.exit(sent.status === 200 && gotBroadcast && inDetail ? 0 : 1);
};
main().catch((e) => { console.error("TEST ERROR:", e.message); process.exit(1); });
