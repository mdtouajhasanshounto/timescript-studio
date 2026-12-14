# TimeScript

**26s Voice Time-Coded Transcript Studio** — turn any voice recording into a synchronized,
time-coded script with an English translation, then export it as SRT, VTT, LRC, or plain text.

Built with React 19, Vite, Express, and the Google Gemini API.

---

## Features

- Upload an audio clip (MP3, MPEG, WAV, M4A, OGG) and get a phrase-by-phrase transcript.
- Original-language text plus natural English translation for every segment.
- Interactive waveform player with segment looping and playback speed control.
- Editable timestamps, phrase/sentence views, and one-click subtitle export.
- Gemini API key can be added, replaced, or removed **from the web UI** — no file editing, no restart.
- Token usage dashboard (today / this year / projected).
- Windows launcher that checks the installation, pulls the latest version from GitHub, and
  installs missing dependencies automatically.

---

## Requirements

- **Node.js 20+** (includes npm)
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/app/apikey)

---

## Quick start (Windows)

1. Download or clone this repository.
2. Double-click **`start-timescript.bat`**.
3. The launcher will:
   - verify Node.js is installed,
   - pull the latest version from GitHub (only when there are no local edits),
   - run `npm install` when `node_modules` is missing or `package-lock.json` changed,
   - start the server and open `http://localhost:3000`.
4. In the web app, click **API Key**, paste your Gemini key, and press **Save key**
   (use **Test connection** to verify it).

That is the whole setup. The key is written to `.env` and is used immediately.

> Skip the GitHub update check with `start-timescript.bat --no-update`.

### Manual start

```bash
npm install
npm run dev
```

Then open <http://localhost:3000>.

### Production build

```bash
npm run build
set NODE_ENV=production
npm run dev
```

The server serves the built `dist/` folder in production mode.

---

## Gemini API key

The key can be managed entirely from the UI — click **API Key** in the header:

| Action | What happens |
| --- | --- |
| Add / replace key | Saved to `.env`, used by the next transcription immediately |
| Test connection | Sends a tiny request to Gemini and reports the model used |
| Remove key | Deletes it from `.env` and disables transcription |

You can still set it manually in `.env`:

```dotenv
GEMINI_API_KEY="your-key-here"
```

**Security notes**

- `.env` is git-ignored and never committed.
- The UI only shows a masked version of the key (for example `AQ.Ab8••••••••••GTwg`).
- Changing the key over the network is blocked; key updates are only allowed from the
  computer running the server (`localhost`).

---

## Auto-update details

`start-timescript.bat` keeps installations current without manual work:

- Uses `git fetch` / `git pull --ff-only` when the folder is a clean git clone.
- Skips the update when local files were modified, so your edits are never overwritten.
- Continues normally when GitHub is unreachable.
- Compares a SHA-256 hash of `package-lock.json` with the last installed hash and only runs
  `npm install` when dependencies actually changed.
- Detects a missing `node_modules` or missing core packages and reinstalls automatically.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Express + Vite dev server on port 3000 |
| `npm run build` | Build the production frontend into `dist/` |
| `npm run preview` | Preview the production build |
| `npm run lint` | Type-check the whole project |
| `npm run clean` | Remove build output |

---

## Project structure

```
.
├─ start-timescript.bat        Windows launcher: checks, updates, installs, starts
├─ server.ts                   Express API: /api/transcribe, /api/settings
├─ src/
│  ├─ App.tsx                  Main studio page
│  ├─ components/              Player, transcript list, export, upload, settings
│  └─ data/                    Default demo transcript
├─ public/                     Static assets (demo audio)
├─ .env.example                Documented environment template
└─ vite.config.ts
```

### API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/transcribe` | Transcribe an uploaded audio clip |
| `GET` | `/api/settings` | Read key status (masked, never the raw key) |
| `POST` | `/api/settings` | Save or replace the Gemini API key |
| `POST` | `/api/settings/test` | Verify a key with a tiny Gemini request |
| `DELETE` | `/api/settings` | Remove the saved key |

---

## License

Personal project by **SHANTO978**.
