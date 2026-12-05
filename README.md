# ULTRON — Personal Voice AI Assistant

Dark futuristic personal voice AI assistant built with Next.js (App Router, TypeScript), Tailwind CSS, Google Gemini (`gemini-2.5-flash`), ElevenLabs streaming TTS, Google OAuth (YouTube Data API v3 & Google Calendar API), Meeting Mode, Pre-Market Morning Brief with Google Search grounding, and installable PWA support.

## Local Setup

1. Copy `.env.example` to `.env.local` and fill in your private keys:
   - `GEMINI_API_KEY`
   - `ELEVENLABS_API_KEY`
   - `ELEVENLABS_VOICE_ID`
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `SESSION_SECRET` (32+ char random hex string)
2. Start the dev server:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:3000` in Chrome or Edge.

## Google OAuth Redirect URLs

In **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID**:
- Authorized JavaScript origins:
  - `http://localhost:3000`
  - `https://your-app.vercel.app`
- Authorized redirect URIs:
  - `http://localhost:3000/api/auth/google/callback`
  - `https://your-app.vercel.app/api/auth/google/callback`

Enable **YouTube Data API v3** and **Google Calendar API** in Google Cloud Console.

## Deploy on Vercel

1. Push the `ultron/` directory to GitHub (`.env.local` is ignored by `.gitignore`).
2. Import the repository in Vercel (set Root Directory to `ultron` if the repo root is the parent folder).
3. Add all variables from `.env.example` in **Vercel → Project Settings → Environment Variables**.
4. Deploy and add your live `https://your-app.vercel.app/api/auth/google/callback` URL to Google Cloud Console.
5. Open the deployed HTTPS URL on your phone (Chrome on Android or Safari on iOS) and tap **Install App / Add to Home Screen** to install as a PWA.
