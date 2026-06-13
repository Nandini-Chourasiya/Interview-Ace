import { Client } from "@stomp/stompjs";
import { API_URL, ensureAccessToken } from "./api";

// Native WebSocket endpoint. We deliberately do NOT use SockJS here:
// the /ws-native path is the exact transport our automated end-to-end tests
// exercise (scripts/stomp-e2e-test.mjs), so what we test is what ships.
// SockJS's transport-fallback chain was an untestable black box in the browser
// and its websocket transport was being blocked by our own CSP (no ws: scheme).
const WS_URL = `${API_URL.replace(/^http/, "ws")}/ws-native`;

// ─── Resilient singleton STOMP client ────────────────────────────────────────
//
// PREVIOUS BUG (root cause of "different participant lists" / "chat not syncing"):
// connectStomp() created a Promise that resolved on onConnect and rejected on
// onStompError. Two fatal failure modes:
//   1. If the WebSocket failed to OPEN (network hiccup, transient refusal),
//      NEITHER handler fired → the promise PENDED FOREVER → every
//      `await subscribe(...)` in the room page hung silently → that window
//      received zero realtime updates, with no error shown.
//   2. If a STOMP ERROR frame arrived once, the module-level connectPromise
//      stayed REJECTED forever → all future subscribe/publish calls threw,
//      even after stompjs auto-reconnected successfully underneath.
//
// NEW DESIGN:
//   • subscribe() registers the subscription in a map IMMEDIATELY and returns.
//     Whenever the client (re)connects, onConnect wires up everything in the
//     map. A slow or flaky connection can no longer strand a page.
//   • connectStomp() never poisons: it resolves when connected, or resolves
//     anyway after a timeout (subscriptions are queued either way).
//   • onWebSocketClose / onStompError just mark us disconnected; stompjs's
//     reconnectDelay keeps retrying with a fresh token via beforeConnect.
// ─────────────────────────────────────────────────────────────────────────────

let client = null;
const subscriptions = new Map(); // key -> { destination, callback, sub }
let connectWaiters = [];         // resolve callbacks waiting for next connect

function wire(entry) {
  try {
    entry.sub = client.subscribe(entry.destination, (msg) => entry.callback(parseBody(msg)));
  } catch {
    entry.sub = null; // will be re-wired on next onConnect
  }
}

function ensureClient() {
  if (client) return client;
  client = new Client({
    brokerURL: WS_URL,
    reconnectDelay: 3000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    // Re-read the token on every (re)connect so a refreshed token is always used.
    beforeConnect: async () => {
      const token = await ensureAccessToken();
      client.connectHeaders = { Authorization: `Bearer ${token || ""}` };
    },
    debug: () => {},
  });

  client.onConnect = () => {
    // (Re)wire every registered subscription — including ones added while
    // we were disconnected.
    for (const entry of subscriptions.values()) wire(entry);
    connectWaiters.splice(0).forEach((resolve) => resolve(client));
  };
  client.onWebSocketClose = () => {
    for (const entry of subscriptions.values()) entry.sub = null;
  };
  client.onStompError = () => {
    // Auth/protocol error on this attempt — stompjs will retry with a fresh
    // token (beforeConnect). Do NOT poison anything.
    for (const entry of subscriptions.values()) entry.sub = null;
  };

  client.activate();
  return client;
}

/**
 * Resolves once connected, or after timeoutMs regardless (subscriptions are
 * queued and will activate on connect, so callers can proceed either way).
 * Never rejects, never pends forever.
 */
export function connectStomp(timeoutMs = 12000) {
  ensureClient();
  if (client.connected) return Promise.resolve(client);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(client), timeoutMs);
    connectWaiters.push((c) => { clearTimeout(timer); resolve(c); });
  });
}

export function disconnectStomp() {
  if (client) {
    try { client.deactivate(); } catch {}
  }
  client = null;
  connectWaiters = [];
  subscriptions.clear();
}

/**
 * Register a subscription. Takes effect immediately if connected, otherwise
 * automatically when the connection (re)establishes. Returns an unsubscribe fn.
 */
export async function subscribe(destination, callback) {
  ensureClient();
  const key = `${destination}:${Math.random().toString(36).slice(2, 8)}`;
  const entry = { destination, callback, sub: null };
  subscriptions.set(key, entry);
  if (client.connected) wire(entry);
  return () => {
    try { entry.sub?.unsubscribe(); } catch {}
    subscriptions.delete(key);
  };
}

/** Publish to /app/<destination>. Waits (bounded) for the connection. */
export async function publish(destination, payload) {
  ensureClient();
  if (!client.connected) await connectStomp(8000);
  if (!client.connected) throw new Error("Realtime connection unavailable — retrying in background");
  client.publish({
    destination: destination.startsWith("/app") ? destination : `/app${destination.startsWith("/") ? "" : "/"}${destination}`,
    body: JSON.stringify(payload),
  });
}

function parseBody(msg) {
  try { return JSON.parse(msg.body); } catch { return msg.body; }
}
