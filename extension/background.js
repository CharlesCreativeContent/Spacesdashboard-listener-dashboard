// Service worker: owns storage of captured sessions so the popup and
// dashboard both read/write through a single place.

const STORAGE_KEY = "spaceSessions";

async function getSessions() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return data[STORAGE_KEY] || [];
}

async function saveSession(session) {
  const sessions = await getSessions();
  const idx = sessions.findIndex((s) => s.id === session.id);
  if (idx >= 0) {
    // Merge attendees so a deep re-capture on the same space adds to, rather
    // than replaces, what an earlier quick capture already found.
    const existing = sessions[idx];
    const attendeeMap = new Map(existing.attendees.map((a) => [a.handle, a]));
    session.attendees.forEach((a) => attendeeMap.set(a.handle, a));
    sessions[idx] = { ...session, attendees: Array.from(attendeeMap.values()) };
  } else {
    sessions.unshift(session);
  }
  await chrome.storage.local.set({ [STORAGE_KEY]: sessions });
  return sessions;
}

async function deleteSession(id) {
  const sessions = (await getSessions()).filter((s) => s.id !== id);
  await chrome.storage.local.set({ [STORAGE_KEY]: sessions });
  return sessions;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "SAVE_SESSION") {
    saveSession(message.session).then((sessions) => sendResponse({ ok: true, sessions }));
    return true;
  }
  if (message?.type === "GET_SESSIONS") {
    getSessions().then((sessions) => sendResponse({ ok: true, sessions }));
    return true;
  }
  if (message?.type === "DELETE_SESSION") {
    deleteSession(message.id).then((sessions) => sendResponse({ ok: true, sessions }));
    return true;
  }
  if (message?.type === "CLEAR_SESSIONS") {
    chrome.storage.local.set({ [STORAGE_KEY]: [] }).then(() => sendResponse({ ok: true, sessions: [] }));
    return true;
  }
});
