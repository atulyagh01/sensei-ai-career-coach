# Sensei - AI Career Coach

A minimal full-stack career coach app you can run with only Node.js and VS Code.

## Run it

```bash
npm start
```

Open:

```text
http://localhost:3000
```

## What it does

- Builds resume summaries and bullets from your profile.
- Generates mock interview questions.
- Gives career insights and next steps.
- Exposes REST API routes under `/api`.
- Saves local data to `data/db.json`.
- Simulates a cron job once per hour while the server is running.

## Optional Gemini setup

The app works without Gemini. If you want Gemini-generated interview coaching, set an API key before starting.

PowerShell:

```powershell
$env:GEMINI_API_KEY="your_api_key_here"
npm start
```

## API routes

- `GET /api/health`
- `POST /api/profile`
- `POST /api/resume`
- `POST /api/interview`
- `POST /api/insights`

## Upgrade path

If you later want the exact resume stack, this can be upgraded to Next.js, PostgreSQL, Gemini, REST APIs, cron jobs, and GitHub deployment. This version keeps the first build intentionally simple so you can run it immediately.
