const sessionList = document.getElementById("sessionList");
const sessionTemplate = document.getElementById("sessionTemplate");
const searchInput = document.getElementById("searchInput");
const exportAllBtn = document.getElementById("exportAllBtn");
const clearAllBtn = document.getElementById("clearAllBtn");

let sessions = [];

function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toCsv(session) {
  const rows = [["name", "handle", "role"]];
  session.attendees.forEach((a) => rows.push([a.name, a.handle, a.role]));
  return rows
    .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

function matchesSearch(session, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  if (session.title.toLowerCase().includes(q)) return true;
  return session.attendees.some(
    (a) => a.name.toLowerCase().includes(q) || a.handle.toLowerCase().includes(q)
  );
}

function render() {
  const query = searchInput.value.trim();
  sessionList.innerHTML = "";

  const visible = sessions.filter((s) => matchesSearch(s, query));

  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = sessions.length
      ? "No sessions match your search."
      : "No Spaces captured yet. Open a Space on x.com and use the extension popup to capture it.";
    sessionList.appendChild(empty);
    return;
  }

  visible.forEach((session) => {
    const node = sessionTemplate.content.cloneNode(true);
    const article = node.querySelector(".session");
    node.querySelector(".session-title").textContent = session.title;
    node.querySelector(".session-meta").textContent =
      `${session.status} • ${session.listenerCountText || "listener count unknown"} • ` +
      `${session.attendees.length} attendee${session.attendees.length === 1 ? "" : "s"} • ` +
      `captured ${new Date(session.capturedAt).toLocaleString()}`;

    const table = node.querySelector(".attendee-table");
    const tbody = table.querySelector("tbody");
    session.attendees
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((a) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td>${a.name}</td><td>@${a.handle}</td><td>${a.role}</td>`;
        tbody.appendChild(tr);
      });

    node.querySelector(".toggleBtn").addEventListener("click", (e) => {
      const isHidden = table.classList.toggle("hidden");
      e.target.textContent = isHidden ? "Show attendees" : "Hide attendees";
    });

    node.querySelector(".exportJsonBtn").addEventListener("click", () => {
      download(`${session.title}.json`, JSON.stringify(session, null, 2), "application/json");
    });

    node.querySelector(".exportCsvBtn").addEventListener("click", () => {
      download(`${session.title}-attendees.csv`, toCsv(session), "text/csv");
    });

    node.querySelector(".deleteBtn").addEventListener("click", async () => {
      const res = await chrome.runtime.sendMessage({ type: "DELETE_SESSION", id: session.id });
      sessions = res.sessions;
      render();
    });

    sessionList.appendChild(node);
  });
}

async function load() {
  const res = await chrome.runtime.sendMessage({ type: "GET_SESSIONS" });
  sessions = res.sessions;
  render();
}

searchInput.addEventListener("input", render);

exportAllBtn.addEventListener("click", () => {
  download("spaces-sessions.json", JSON.stringify(sessions, null, 2), "application/json");
});

clearAllBtn.addEventListener("click", async () => {
  if (!confirm("Delete all captured sessions? This cannot be undone.")) return;
  const res = await chrome.runtime.sendMessage({ type: "CLEAR_SESSIONS" });
  sessions = res.sessions;
  render();
});

load();
