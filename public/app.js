const form = document.querySelector("#profileForm");
const statusEl = document.querySelector("#status");
const resumeOutput = document.querySelector("#resumeOutput");
const interviewOutput = document.querySelector("#interviewOutput");
const insightsOutput = document.querySelector("#insightsOutput");

async function api(path, payload) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Request failed" }));
    throw new Error(error.error);
  }

  return response.json();
}

function formToProfile() {
  return Object.fromEntries(new FormData(form).entries());
}

function renderList(items) {
  return `<ul>${items.map(item => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

function renderPills(items) {
  if (!items.length) return "";
  return `<div class="pill-row">${items
    .map(item => `<span class="pill">${escapeHtml(item)}</span>`)
    .join("")}</div>`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function checkHealth() {
  try {
    const response = await fetch("/api/health");
    const health = await response.json();
    statusEl.textContent = health.geminiEnabled ? "Server ready + Gemini enabled" : "Server ready";
  } catch {
    statusEl.textContent = "Server unavailable";
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const button = form.querySelector("button");
  const profile = formToProfile();

  button.disabled = true;
  button.textContent = "Generating...";

  try {
    const [resume, interview, insights] = await Promise.all([
      api("/api/resume", profile),
      api("/api/interview", profile),
      api("/api/insights", profile)
    ]);

    resumeOutput.className = "";
    resumeOutput.innerHTML = `
      <div class="resume-title">${escapeHtml(resume.title)}</div>
      <p>${escapeHtml(resume.summary)}</p>
      ${renderList(resume.bullets)}
      ${renderPills(resume.skills)}
    `;

    interviewOutput.className = "";
    interviewOutput.innerHTML = `
      ${renderList(interview.questions)}
      ${interview.coaching ? `<div class="note">${escapeHtml(interview.coaching)}</div>` : ""}
    `;

    insightsOutput.className = "";
    insightsOutput.innerHTML = `
      <p><strong>${escapeHtml(insights.headline)}</strong></p>
      ${renderPills(insights.strengths)}
      <p><strong>Focus areas</strong></p>
      ${renderList(insights.focusAreas)}
      <p><strong>Next steps</strong></p>
      ${renderList(insights.nextSteps)}
    `;
  } catch (error) {
    insightsOutput.className = "note";
    insightsOutput.textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = "Generate Career Kit";
  }
});

checkHealth();
