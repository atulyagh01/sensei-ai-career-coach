const http = require("http");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const PUBLIC_DIR = path.join(__dirname, "public");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(
      DB_PATH,
      JSON.stringify({ profiles: [], resumes: [], interviews: [], insights: [] }, null, 2)
    );
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
}

function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body is too large."));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON body."));
      }
    });
  });
}

function makeResume(profile) {
  const skills = splitList(profile.skills);
  const projects = splitList(profile.projects);
  const experience = splitList(profile.experience);

  return {
    title: `${profile.name || "Your Name"} - ${profile.targetRole || "Target Role"}`,
    summary: `${profile.name || "This candidate"} is targeting ${
      profile.targetRole || "a technology role"
    } with strengths in ${skills.slice(0, 4).join(", ") || "problem solving and communication"}.`,
    bullets: [
      ...experience.map(item => `Delivered ${item} with measurable ownership and clear communication.`),
      ...projects.map(item => `Built ${item}, applying ${skills.slice(0, 3).join(", ") || "core technical skills"}.`),
      `Prepared for ${profile.targetRole || "the target role"} through focused practice and portfolio refinement.`
    ].slice(0, 6),
    skills
  };
}

function splitList(value) {
  return String(value || "")
    .split(/,|\n/)
    .map(item => item.trim())
    .filter(Boolean);
}

function buildInterview(profile) {
  const role = profile.targetRole || "Software Developer";
  const skills = splitList(profile.skills);
  return [
    `Tell me about yourself and why you are interested in a ${role} role.`,
    `Walk me through a project where you used ${skills[0] || "your strongest technical skill"}.`,
    "Describe a time you debugged a difficult problem. What did you try first?",
    `How would you explain ${skills[1] || "an API"} to a non-technical teammate?`,
    "What would you improve in one of your recent projects if you had another week?"
  ];
}

function buildInsights(profile) {
  const skills = splitList(profile.skills);
  const missing = ["REST APIs", "databases", "testing", "deployment"].filter(
    item => !skills.some(skill => skill.toLowerCase().includes(item.toLowerCase().split(" ")[0]))
  );

  return {
    headline: `You are closest to ${profile.targetRole || "entry-level developer"} roles.`,
    strengths: skills.slice(0, 5),
    focusAreas: missing.slice(0, 3),
    nextSteps: [
      "Polish one project README with setup steps, screenshots, and impact.",
      "Practice five behavioral answers using the STAR format.",
      "Add one deployed project link or demo video to your resume."
    ]
  };
}

async function askGemini(prompt) {
  if (!GEMINI_API_KEY) return null;

  const endpoint =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=" +
    encodeURIComponent(GEMINI_API_KEY);

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 700 }
    })
  });

  if (!response.ok) throw new Error(`Gemini request failed with ${response.status}`);
  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || null;
}

async function handleApi(req, res) {
  try {
    if (req.method === "GET" && req.url === "/api/health") {
      return sendJson(res, 200, { ok: true, geminiEnabled: Boolean(GEMINI_API_KEY) });
    }

    if (req.method === "POST" && req.url === "/api/profile") {
      const profile = await readBody(req);
      const db = readDb();
      const record = { id: randomUUID(), createdAt: new Date().toISOString(), ...profile };
      db.profiles.push(record);
      writeDb(db);
      return sendJson(res, 201, record);
    }

    if (req.method === "POST" && req.url === "/api/resume") {
      const profile = await readBody(req);
      const resume = { id: randomUUID(), createdAt: new Date().toISOString(), ...makeResume(profile) };
      const db = readDb();
      db.resumes.push(resume);
      writeDb(db);
      return sendJson(res, 201, resume);
    }

    if (req.method === "POST" && req.url === "/api/interview") {
      const profile = await readBody(req);
      let coaching = null;
      try {
        coaching = await askGemini(
          `Create concise mock interview coaching for a ${profile.targetRole}. Skills: ${profile.skills}.`
        );
      } catch (error) {
        coaching = `Gemini was configured but failed: ${error.message}`;
      }

      const session = {
        id: randomUUID(),
        createdAt: new Date().toISOString(),
        questions: buildInterview(profile),
        coaching
      };
      const db = readDb();
      db.interviews.push(session);
      writeDb(db);
      return sendJson(res, 201, session);
    }

    if (req.method === "POST" && req.url === "/api/insights") {
      const profile = await readBody(req);
      const insights = { id: randomUUID(), createdAt: new Date().toISOString(), ...buildInsights(profile) };
      const db = readDb();
      db.insights.push(insights);
      writeDb(db);
      return sendJson(res, 201, insights);
    }

    return sendJson(res, 404, { error: "API route not found." });
  } catch (error) {
    return sendJson(res, 400, { error: error.message });
  }
}

function serveStatic(req, res) {
  const cleanUrl = decodeURIComponent(req.url.split("?")[0]);
  const requestedPath = cleanUrl === "/" ? "/index.html" : cleanUrl;
  const filePath = path.normalize(path.join(PUBLIC_DIR, requestedPath));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": mimeTypes[path.extname(filePath)] || "text/plain" });
    res.end(content);
  });
}

ensureDb();

setInterval(() => {
  const db = readDb();
  db.lastCronRun = {
    at: new Date().toISOString(),
    message: "Weekly career check-in generated by the local cron simulation."
  };
  writeDb(db);
}, 60 * 60 * 1000);

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/")) {
    handleApi(req, res);
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`Sensei is running at http://localhost:${PORT}`);
});
