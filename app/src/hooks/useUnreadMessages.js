import { useEffect, useRef, useState } from "react";

/**
 * Unread-message counter shared by every live chat panel — GD rooms, stranger
 * match and professional interviews (the latter two both render in LiveRoom).
 * ONE implementation, so the badge behaves identically everywhere.
 *
 * WHY IT COUNTS INSTEAD OF ACCUMULATING
 * Every room delivers the same message through TWO paths: a STOMP broadcast
 * (fast) and a REST history poll (guaranteed — it exists so a client whose
 * socket blinked still converges). An event-driven counter (`onMessage →
 * count++`) therefore double-counts every message that arrives on both paths,
 * and the two paths don't even agree on an id: for sessions the broadcast is a
 * ChatMessage (fromUserId/body/sentAt) while the history entry is a
 * SessionChatLog.Entry (seq/…), so a "have I seen this id?" set can't dedupe
 * them either.
 *
 * So we never count arrivals. We compare how many incoming messages the list
 * holds NOW against how many it held when the panel was last readable — a
 * watermark. Re-deliveries, poll rebuilds and optimistic-echo reconciliation
 * all leave the list's contents unchanged, so they cannot move the count.
 * Duplicate counting is structurally impossible rather than defended against.
 *
 * @param {object}   opts
 * @param {Array}    opts.messages   The room's full message list.
 * @param {boolean}  opts.isOpen     True while the user can actually SEE the
 *                                   chat (e.g. `panelOpen && tab === "chat"`).
 * @param {Function} opts.isIncoming (msg) => true for messages from someone
 *                                   else. Own sends must never badge.
 * @param {boolean} [opts.ready]     False while history is still loading. Keeps
 *                                   the watermark pinned to the list so joining
 *                                   a room with existing backlog doesn't badge
 *                                   messages that were sent before you arrived.
 * @returns {number} Unread count — 0 whenever the panel is open.
 */
export const useUnreadMessages = ({ messages, isOpen, isIncoming, ready = true }) => {
  const [unread, setUnread] = useState(0);
  const readCountRef = useRef(0);
  const wasReadyRef = useRef(false);

  // Cheap enough to recompute every render (rooms cap history at 100 messages),
  // and being a plain number it only retriggers the effect on a real change.
  let incoming = 0;
  if (Array.isArray(messages)) {
    for (const m of messages) if (isIncoming(m)) incoming += 1;
  }

  useEffect(() => {
    // The render where `ready` first flips true is the priming render: the
    // backlog that was already in the room when we walked in isn't "unread",
    // it just predates us. Handled here rather than by the caller because
    // React batches the history-loaded flag with the messages it loaded, so
    // both land in the same render and a caller can't sequence them.
    const justBecameReady = ready && !wasReadyRef.current;
    wasReadyRef.current = ready;

    // Panel open (or history still loading) → the watermark tracks the list, so
    // nothing can accumulate. This is also what clears the badge on open.
    if (isOpen || !ready || justBecameReady) {
      readCountRef.current = incoming;
      setUnread(0);
      return;
    }
    // The server trims each room's history to its last N messages, so a very
    // long session can shrink the list. Re-anchor instead of going negative.
    if (incoming < readCountRef.current) readCountRef.current = incoming;
    setUnread(incoming - readCountRef.current);
  }, [incoming, isOpen, ready]);

  // Gate on render as well as in the effect: opening the panel must hide the
  // badge in the SAME paint as the panel appearing, not one frame later.
  return isOpen || !ready ? 0 : unread;
};
