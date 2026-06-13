/**
 * Two-client STOMP end-to-end test (no browser needed).
 *
 * Simulates exactly what two browser windows do in a GD room:
 *   devb subscribes to the room's chat topic + their signal queue,
 *   devc publishes a chat message + a WebRTC signal addressed to devb.
 *
 * PASS criteria:
 *   1. devb receives devc's chat broadcast   (topic delivery)
 *   2. devb receives devc's signal           (user-queue routing)
 *
 * Usage: node scripts/stomp-e2e-test.mjs
 */
import { Client } from "@stomp/stompjs";

const API = "http://localhost:8080";
const WS = "ws://localhost:8080/ws-native";

const login = async (email) => {
  const r = await fetch(`${API}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "hunter22!" }),
  });
  if (!r.ok) throw new Error(`login ${email}: ${r.status}`);
  const d = await r.json();
  return { token: d.accessToken, id: d.user.id, name: d.user.name };
};

const rest = (token) => async (method, path, body) => {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json };
};

const connectStomp = (token, label) => new Promise((resolve, reject) => {
  const c = new Client({
    brokerURL: WS,
    connectHeaders: { Authorization: `Bearer ${token}` },
    reconnectDelay: 0,
    debug: () => {},
    onConnect: () => resolve(c),
    onStompError: (f) => reject(new Error(`${label} STOMP error: ${f.headers?.message}`)),
    onWebSocketError: (e) => reject(new Error(`${label} WS error`)),
  });
  c.activate();
  setTimeout(() => reject(new Error(`${label} connect timeout`)), 8000);
});

const main = async () => {
  const devb = await login("devb@example.com");
  const devc = await login("devc@example.com");
  console.log(`logged in: devb=${devb.id} (${devb.name}), devc=${devc.id} (${devc.name})`);

  // devc creates a room (auto-joined as host); devb joins it
  const c = rest(devc.token), b = rest(devb.token);
  const room = await c("POST", "/api/gd/rooms", { category: "Tech", topic: "STOMP e2e test", maxMembers: 10, durationSec: 600 });
  const roomId = room.json.id;
  const joinB = await b("POST", `/api/gd/rooms/${roomId}/join`);
  console.log(`room ${roomId} created by devc (status ${room.status}); devb join: ${joinB.status}`);

  // Connect both STOMP clients
  const sb = await connectStomp(devb.token, "devb");
  const sc = await connectStomp(devc.token, "devc");
  console.log("both STOMP clients CONNECTED");

  let gotChat = false, gotSignal = false;
  sb.subscribe(`/topic/gd/${roomId}/messages`, (m) => {
    const d = JSON.parse(m.body);
    if (d.body === "node-e2e-hello") { gotChat = true; console.log(`PASS chat: devb received broadcast from ${d.fromName}`); }
  });
  sb.subscribe(`/user/queue/gd/${roomId}/signal`, (m) => {
    const d = JSON.parse(m.body);
    if (d.type === "offer") { gotSignal = true; console.log(`PASS signal: devb received offer from userId ${d.fromUserId}`); }
  });

  // Give subscriptions a beat, then devc publishes both
  await new Promise((r) => setTimeout(r, 500));
  sc.publish({ destination: `/app/gd/${roomId}/message`, body: JSON.stringify({ body: "node-e2e-hello" }) });
  sc.publish({ destination: `/app/gd/${roomId}/signal`, body: JSON.stringify({ type: "offer", toUserId: devb.id, payload: { sdp: "test" } }) });

  await new Promise((r) => setTimeout(r, 4000));

  // Cleanup
  await b("POST", `/api/gd/rooms/${roomId}/leave`);
  await c("POST", `/api/gd/rooms/${roomId}/leave`);
  sb.deactivate(); sc.deactivate();

  console.log("");
  console.log(`RESULT  chat-broadcast: ${gotChat ? "PASS" : "FAIL"}   signal-routing: ${gotSignal ? "PASS" : "FAIL"}`);
  process.exit(gotChat && gotSignal ? 0 : 1);
};

main().catch((e) => { console.error("TEST ERROR:", e.message); process.exit(1); });
