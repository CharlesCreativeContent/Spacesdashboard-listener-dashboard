// Runs on x.com / twitter.com pages. Finds an open Space (live player or the
// listener modal) and extracts stream info + attendee list from the DOM.
//
// X renders no stable class names, so every selector here anchors on
// data-testid or aria-label substrings, which X keeps stable because their
// own internal tooling depends on them. Everything else is a text-content
// heuristic with graceful fallbacks.

(() => {
  const ROLE_LABELS = ["Host", "Co-host", "Speaker", "Listener"];

  function textOf(el) {
    return (el && el.textContent ? el.textContent.trim() : "");
  }

  // The compact Space bar, the full-screen player, and the "listeners" modal
  // all wrap themselves in a dialog/region that mentions the space somewhere.
  // We look for the smallest ancestor of a recognizable Spaces marker.
  function findSpaceContainer() {
    const markers = [
      '[data-testid="audioSpace"]',
      'div[aria-label*="Space" i][role="dialog"]',
      'div[role="dialog"]',
    ];

    for (const sel of markers) {
      const els = document.querySelectorAll(sel);
      for (const el of els) {
        const t = textOf(el);
        if (/listener|speaking|is talking|Start time|people are here/i.test(t)) {
          return el;
        }
      }
    }

    // Fallback: URL-based space player without a dialog wrapper.
    if (/\/i\/spaces\//.test(location.pathname)) {
      const heading = document.querySelector('div[data-testid="primaryColumn"]');
      if (heading) return heading;
    }

    return null;
  }

  function extractTitle(container) {
    if (!container) return null;

    // Heading-ish nodes are usually the largest text blocks near the top.
    const candidates = container.querySelectorAll('div[dir="auto"], h1, h2');
    for (const el of candidates) {
      const t = textOf(el);
      if (t && t.length > 3 && !ROLE_LABELS.includes(t) && !/^\d+$/.test(t)) {
        return t;
      }
    }

    // Tab title often looks like "🔴 My Space Title / X" while live.
    const m = document.title.match(/^(?:🔴\s*)?(.+?)\s*\/\s*X$/);
    if (m) return m[1];

    return document.title || null;
  }

  function extractListenerCountText(container) {
    const scope = container || document;
    const text = textOf(scope);
    const m = text.match(/[\d,]+\s+(?:people are here|listener[s]?|is listening|are listening)/i);
    return m ? m[0] : null;
  }

  function extractStatus(container) {
    const text = textOf(container || document);
    if (/\bended\b/i.test(text)) return "ended";
    if (/\blive\b/i.test(text) || document.title.includes("🔴")) return "live";
    return "unknown";
  }

  // X exposes every avatar via data-testid="UserAvatar-Container-<handle>",
  // which is the one identifier that survives their frequent DOM/class
  // reshuffles because their own automation relies on it too.
  function collectAttendeesFrom(container) {
    const scope = container || document;
    const nodes = scope.querySelectorAll('[data-testid^="UserAvatar-Container-"]');
    const seen = new Map();

    nodes.forEach((node) => {
      const testid = node.getAttribute("data-testid") || "";
      const handle = testid.replace("UserAvatar-Container-", "");
      if (!handle || seen.has(handle)) return;

      // Walk up a few levels to find the row that also holds the display
      // name and any role badge (Host / Co-host / Speaker) text.
      let row = node;
      for (let i = 0; i < 4 && row.parentElement; i++) row = row.parentElement;

      const rowText = textOf(row);
      let name = "";
      const nameEl = row.querySelector('div[dir="ltr"] span, div[dir="auto"] span');
      if (nameEl) name = textOf(nameEl);

      let role = "Listener";
      for (const label of ["Host", "Co-host", "Speaker"]) {
        if (new RegExp(`\\b${label}\\b`, "i").test(rowText)) {
          role = label;
          break;
        }
      }

      const img = node.querySelector("img");
      const avatarUrl = img ? img.src : "";

      seen.set(handle, {
        handle,
        name: name || handle,
        role,
        avatarUrl,
      });
    });

    return Array.from(seen.values());
  }

  function buildSessionId(title) {
    const m = location.pathname.match(/\/i\/spaces\/([A-Za-z0-9]+)/);
    if (m) return m[1];
    return `${title || "space"}-${Date.now()}`;
  }

  function captureOnce() {
    const container = findSpaceContainer();
    if (!container) {
      return { ok: false, reason: "No open Space found on this page." };
    }

    const title = extractTitle(container);
    const attendees = collectAttendeesFrom(container);

    const session = {
      id: buildSessionId(title),
      url: location.href,
      capturedAt: new Date().toISOString(),
      title: title || "Untitled Space",
      status: extractStatus(container),
      listenerCountText: extractListenerCountText(container),
      attendees,
    };

    return { ok: true, session };
  }

  // Long attendee lists render as a virtualized, scrollable panel — only the
  // rows currently in view exist in the DOM. We scroll it in steps and keep
  // merging newly-rendered rows until a couple of scrolls in a row turn up
  // nothing new, then stop (capped so a stuck panel can't loop forever).
  async function captureDeep() {
    const container = findSpaceContainer();
    if (!container) {
      return { ok: false, reason: "No open Space found on this page." };
    }

    const scrollable =
      Array.from(container.querySelectorAll("div")).find(
        (el) => el.scrollHeight > el.clientHeight + 40
      ) || container;

    const merged = new Map();
    let staleRounds = 0;
    const MAX_ROUNDS = 40;

    for (let round = 0; round < MAX_ROUNDS && staleRounds < 3; round++) {
      collectAttendeesFrom(container).forEach((a) => merged.set(a.handle, a));

      const before = merged.size;
      scrollable.scrollTop = scrollable.scrollTop + scrollable.clientHeight * 0.8;
      await new Promise((r) => setTimeout(r, 250));

      collectAttendeesFrom(container).forEach((a) => merged.set(a.handle, a));
      staleRounds = merged.size > before ? 0 : staleRounds + 1;
    }

    const title = extractTitle(container);
    const session = {
      id: buildSessionId(title),
      url: location.href,
      capturedAt: new Date().toISOString(),
      title: title || "Untitled Space",
      status: extractStatus(container),
      listenerCountText: extractListenerCountText(container),
      attendees: Array.from(merged.values()),
    };

    return { ok: true, session };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "CAPTURE_ONCE") {
      sendResponse(captureOnce());
      return false;
    }
    if (message?.type === "CAPTURE_DEEP") {
      captureDeep().then(sendResponse);
      return true; // async response
    }
    if (message?.type === "PING") {
      sendResponse({ ok: true, hasSpace: !!findSpaceContainer() });
      return false;
    }
  });
})();
