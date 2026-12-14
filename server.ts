import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '25mb' }));

const ENV_PATH = path.resolve(__dirname, '.env');

/** Normalize a key read from env/files. Returns '' when unset or still a placeholder. */
function cleanApiKey(raw: string | null | undefined): string {
  if (!raw) return '';
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  if (!value) return '';
  if (/^(my[_\s-]?gemini|your[_\s-]?|replace[_\s-]?|dummy|placeholder)/i.test(value)) return '';
  return value;
}

function getApiKey(): string {
  return cleanApiKey(process.env.GEMINI_API_KEY);
}

function maskApiKey(key: string): string {
  if (!key) return '';
  if (key.length <= 12) {
    return `${key.slice(0, 2)}${'•'.repeat(Math.max(4, key.length - 4))}${key.slice(-2)}`;
  }
  return `${key.slice(0, 6)}${'•'.repeat(10)}${key.slice(-4)}`;
}

let cachedClient: { apiKey: string; client: GoogleGenAI } | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  if (!cachedClient || cachedClient.apiKey !== apiKey) {
    cachedClient = {
      apiKey,
      client: new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return cachedClient.client;
}

function readEnvFile(): string[] {
  try {
    return fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/);
  } catch {
    return [];
  }
}

function findEnvValue(lines: string[], name: string): string | null {
  const pattern = new RegExp(`^\\s*${name}\\s*=\\s*(.*)$`, 'i');
  for (const line of lines) {
    const match = line.match(pattern);
    if (match) {
      let value = match[1].trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      return value;
    }
  }
  return null;
}

/** Set (or remove when value is null) a single key in .env while keeping every other line. */
function saveEnvValue(name: string, value: string | null): void {
  const lines = readEnvFile();
  const pattern = new RegExp(`^\\s*${name}\\s*=`, 'i');
  const output: string[] = [];
  let written = false;

  for (const line of lines) {
    if (pattern.test(line)) {
      if (!written && value !== null) {
        output.push(`${name}="${value}"`);
        written = true;
      }
      continue;
    }
    output.push(line);
  }

  if (value !== null && !written) {
    while (output.length > 0 && output[output.length - 1].trim() === '') {
      output.pop();
    }
    if (output.length > 0) output.push('');
    output.push('# Gemini API key - can also be changed from the TimeScript web UI');
    output.push(`${name}="${value}"`);
  }

  while (output.length > 0 && output[output.length - 1].trim() === '') {
    output.pop();
  }
  fs.writeFileSync(ENV_PATH, output.length > 0 ? `${output.join(os.EOL)}${os.EOL}` : '', 'utf8');
}

function detectKeySource(): 'env-file' | 'environment' | 'none' {
  if (cleanApiKey(findEnvValue(readEnvFile(), 'GEMINI_API_KEY'))) return 'env-file';
  if (getApiKey()) return 'environment';
  return 'none';
}

function isLocalRequest(req: express.Request): boolean {
  const address = req.socket.remoteAddress ?? '';
  return (
    address === '' ||
    address === '127.0.0.1' ||
    address === '::1' ||
    address === '::ffff:127.0.0.1'
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractReadableError(err: unknown): { status: number; message: string; isTransient: boolean } {
  const raw = err instanceof Error ? err.message : String(err ?? 'Failed to transcribe audio.');
  let status = 500;
  let message = raw;

  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error) {
      if (typeof parsed.error.code === 'number') status = parsed.error.code;
      if (typeof parsed.error.message === 'string') message = parsed.error.message;
    }
  } catch {
    // Not raw JSON
  }

  const lower = `${raw} ${message}`.toLowerCase();
  const isTransient =
    status === 503 ||
    status === 429 ||
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded');

  if (isTransient && status === 500) {
    status = 503;
  }

  return { status, message, isTransient };
}

function parseTimestampLines(text: string, fileName: string) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const segments: Array<{
    startSec: number;
    endSec: number;
    text: string;
    englishTranslation: string;
  }> = [];

  const timeRegex = /^\[?(\d{1,2}):(\d{2})(?:\.(\d+))?(?:\s*[-–—>to]+\s*(\d{1,2}):(\d{2})(?:\.(\d+))?)?\]?\s*(.+)$/;

  for (const line of lines) {
    const match = line.match(timeRegex);
    if (match) {
      const startSec = Number(match[1]) * 60 + Number(match[2]) + (match[3] ? Number(`0.${match[3]}`) : 0);
      const endSec =
        match[4] && match[5]
          ? Number(match[4]) * 60 + Number(match[5]) + (match[6] ? Number(`0.${match[6]}`) : 0)
          : startSec + 2.5;
      segments.push({
        startSec: Number(startSec.toFixed(1)),
        endSec: Number(Math.max(startSec + 0.5, endSec).toFixed(1)),
        text: match[7].trim(),
        englishTranslation: '',
      });
    }
  }

  if (segments.length === 0 && lines.length > 0) {
    lines.forEach((line, idx) => {
      segments.push({
        startSec: idx * 3,
        endSec: (idx + 1) * 3,
        text: line,
        englishTranslation: '',
      });
    });
  }

  return {
    title: fileName.replace(/\.[^/.]+$/, '') || 'Transcribed Audio',
    language: 'Detected Audio',
    durationSec: segments.at(-1)?.endSec ?? 26,
    segments,
  };
}

async function transcribeWithStructuredModel(
  ai: GoogleGenAI,
  model: string,
  normalizedMime: string,
  audioBase64: string
) {
  const response = await ai.models.generateContent({
    model,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: normalizedMime,
            data: audioBase64,
          },
        },
        {
          text: 'Listen carefully to this audio recording and produce an accurate, phrase-by-phrase time-coded transcript. Preserve the original spoken language (for example Bengali, Arabic, English, etc.) verbatim in "text", provide a natural English translation in "englishTranslation", and give precise startSec and endSec timestamps in seconds (with 0.1s precision). Return valid JSON matching the schema.',
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'A short 3-6 word descriptive title for the recording.',
          },
          language: {
            type: Type.STRING,
            description: 'Primary spoken language name and code, e.g. Bengali (bn-BD).',
          },
          durationSec: {
            type: Type.NUMBER,
            description: 'Total spoken duration in seconds.',
          },
          segments: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                startSec: { type: Type.NUMBER },
                endSec: { type: Type.NUMBER },
                text: { type: Type.STRING },
                englishTranslation: { type: Type.STRING },
              },
              required: ['startSec', 'endSec', 'text', 'englishTranslation'],
            },
          },
        },
        required: ['title', 'language', 'durationSec', 'segments'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const usage = (response as any).usageMetadata ?? null;
  return { parsed: JSON.parse(rawText), usage };
}

app.get('/api/settings', (_req, res) => {
  const apiKey = getApiKey();
  res.json({
    hasKey: Boolean(apiKey),
    maskedKey: maskApiKey(apiKey),
    source: detectKeySource(),
    envFile: path.basename(ENV_PATH),
  });
});

app.post('/api/settings', (req, res) => {
  if (!isLocalRequest(req)) {
    res.status(403).json({ error: 'The API key can only be changed from this computer.' });
    return;
  }

  const apiKey = cleanApiKey(typeof req.body?.apiKey === 'string' ? req.body.apiKey : '');
  if (!apiKey || apiKey.length < 20) {
    res.status(400).json({
      error: 'Paste a valid Gemini API key. It usually starts with "AIza" or "AQ." and is at least 20 characters long.',
    });
    return;
  }

  try {
    saveEnvValue('GEMINI_API_KEY', apiKey);
    process.env.GEMINI_API_KEY = apiKey;
    cachedClient = null;
    console.log('Gemini API key updated from the web UI.');
    res.json({
      ok: true,
      hasKey: true,
      maskedKey: maskApiKey(apiKey),
      source: 'env-file',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not save the API key.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/settings', (req, res) => {
  if (!isLocalRequest(req)) {
    res.status(403).json({ error: 'The API key can only be changed from this computer.' });
    return;
  }
  try {
    saveEnvValue('GEMINI_API_KEY', null);
    delete process.env.GEMINI_API_KEY;
    cachedClient = null;
    console.log('Gemini API key removed from the web UI.');
    res.json({ ok: true, hasKey: false, maskedKey: '', source: 'none' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not remove the API key.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/settings/test', async (req, res) => {
  if (!isLocalRequest(req)) {
    res.status(403).json({ error: 'The API key can only be tested from this computer.' });
    return;
  }

  const candidate =
    cleanApiKey(typeof req.body?.apiKey === 'string' ? req.body.apiKey : '') || getApiKey();
  if (!candidate) {
    res.status(400).json({ ok: false, error: 'No API key to test. Add a key first.' });
    return;
  }

  const client = new GoogleGenAI({
    apiKey: candidate,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const testModels = ['gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-3.1-flash-lite'];
  let lastError: unknown = null;

  for (const model of testModels) {
    try {
      const response = await client.models.generateContent({
        model,
        contents: 'Reply with the single word: OK',
        config: { maxOutputTokens: 16 },
      });
      const reply = (response.text ?? '').trim();
      res.json({ ok: true, model, reply: reply.slice(0, 40) });
      return;
    } catch (err) {
      lastError = err;
      const info = extractReadableError(err);
      if (info.status === 400 || info.status === 401 || info.status === 403) {
        break;
      }
    }
  }

  const info = extractReadableError(lastError);
  res.status(info.status === 500 ? 400 : info.status).json({
    ok: false,
    error: info.isTransient
      ? 'The model is temporarily busy. The key looks fine — please try again in a few seconds.'
      : info.message,
  });
});

app.post('/api/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType, fileName } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      fileName?: string;
    };

    if (!audioBase64 || !mimeType) {
      res.status(400).json({ error: 'Audio data and MIME type are required.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(400).json({
        error: 'Gemini API key is not configured. Open Settings and add your key to start transcribing.',
        needsApiKey: true,
      });
      return;
    }

    const normalizedMime =
      mimeType === 'audio/mpeg3' || mimeType === 'audio/x-mpeg-3' ? 'audio/mpeg' : mimeType;
    const safeName = fileName || 'Uploaded Audio';

    let lastError: unknown = null;
    const structuredModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];

    for (const model of structuredModels) {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const { parsed, usage } = await transcribeWithStructuredModel(ai, model, normalizedMime, audioBase64);
          res.json({
            fileName: safeName,
            ...parsed,
            usage: usage
              ? {
                  promptTokens: usage.promptTokenCount ?? 0,
                  candidatesTokens: usage.candidatesTokenCount ?? 0,
                  totalTokens: usage.totalTokenCount ?? 0,
                }
              : null,
            modelUsed: model,
          });
          return;
        } catch (err) {
          lastError = err;
          const info = extractReadableError(err);
          if (!info.isTransient) {
            break;
          }
          if (attempt < 2) {
            await sleep(800 * (attempt + 1));
          }
        }
      }
    }

    // Final fallback: use a plain-text timestamp format with a model that supports audio.
    const fallbackModels = ['gemini-3.5-flash', 'gemini-2.5-flash'];
    for (const model of fallbackModels) {
      try {
        const transcribeResp = await ai.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: normalizedMime,
                  data: audioBase64,
                },
              },
              {
                text: 'Transcribe this audio phrase by phrase with timestamps formatted exactly as [MM:SS - MM:SS] spoken text on each line.',
              },
            ],
          },
        });

        const parsedFallback = parseTimestampLines(transcribeResp.text ?? '', safeName);
        if (parsedFallback.segments.length > 0) {
          const usage = (transcribeResp as any).usageMetadata ?? null;
          res.json({
            fileName: safeName,
            ...parsedFallback,
            usage: usage
              ? {
                  promptTokens: usage.promptTokenCount ?? 0,
                  candidatesTokens: usage.candidatesTokenCount ?? 0,
                  totalTokens: usage.totalTokenCount ?? 0,
                }
              : null,
            modelUsed: model,
          });
          return;
        }
      } catch (fallbackErr) {
        lastError = fallbackErr;
      }
    }

    const finalInfo = extractReadableError(lastError);
    console.error('Transcription error:', finalInfo.message);
    res.status(finalInfo.status).json({
      error: finalInfo.isTransient
        ? 'The transcription model is temporarily busy due to high demand. Please click Try Again in a few seconds.'
        : finalInfo.message,
    });
  } catch (err: unknown) {
    const info = extractReadableError(err);
    console.error('Transcription error:', info.message);
    res.status(info.status).json({ error: info.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const publicPath = path.resolve(__dirname, 'public');
    if (fs.existsSync(publicPath)) {
      app.use(express.static(publicPath));
    }
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TimeScript server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
