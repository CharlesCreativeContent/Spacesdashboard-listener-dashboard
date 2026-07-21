const statusEl = document.getElementById("status");
const captureBtn = document.getElementById("captureBtn");
const captureDeepBtn = document.getElementById("captureDeepBtn");
const resultEl = document.getElementById("result");
const resultTitle = document.getElementById("resultTitle");
const resultMeta = document.getElementById("resultMeta");
const resultCount = document.getElementById("resultCount");
const openDashboardBtn = document.getElementById("openDashboardBtn");

function setStatus(text, kind) {
  statusEl.textContent = text;
  statusEl.className = `status ${kind || ""}`;
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function isSpacesHost(url) {
  try {
    const u = new URL(url);
    return u.hostname === "x.com" || u.hostname === "twitter.com";
  } catch {
    return false;
  }
}

function showSession(session) {
  resultEl.classList.remove("hidden");
  resultTitle.textContent = session.title;
  resultMeta.textContent = `${session.status} • ${session.listenerCountText || "listener count unknown"}`;
  resultCount.textContent = `${session.attendees.length} attendee${session.attendees.length === 1 ? "" : "s"} captured`;
}

async function init() {
  const tab = await getActiveTab();
  if (!tab || !isSpacesHost(tab.url)) {
    setStatus("Open x.com/twitter.com to capture a Space.", "error");
    return;
  }

  try {
    const ping = await chrome.tabs.sendMessage(tab.id, { type: "PING" });
    if (ping?.hasSpace) {
      setStatus("Space detected on this page.", "ready");
      captureBtn.disabled = false;
      captureDeepBtn.disabled = false;
    } else {
      setStatus("No open Space found. Open a Space, then reopen this popup.", "error");
    }
  } catch {
    setStatus("Reload the page for the extension to attach, then try again.", "error");
  }
}

async function runCapture(type, button) {
  const tab = await getActiveTab();
  if (!tab) return;

  const originalLabel = button.textContent;
  button.disabled = true;
  button.textContent = "Capturing…";

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type });
    if (!response?.ok) {
      setStatus(response?.reason || "Could not capture this Space.", "error");
      return;
    }
    await chrome.runtime.sendMessage({ type: "SAVE_SESSION", session: response.session });
    showSession(response.session);
    setStatus("Captured and saved.", "ready");
  } finally {
    button.disabled = false;
    button.textContent = originalLabel;
  }
}

captureBtn.addEventListener("click", () => runCapture("CAPTURE_ONCE", captureBtn));
captureDeepBtn.addEventListener("click", () => runCapture("CAPTURE_DEEP", captureDeepBtn));
openDashboardBtn.addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
});

init();
