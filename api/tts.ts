import crypto from "node:crypto";
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import os from "node:os";
import path from "node:path";

const MAX_TTS_TEXT_LENGTH = 500;
const MAX_BODY_BYTES = 32 * 1024;
const MAX_CACHE_ITEMS = 250;
const DISK_CACHE_DIR = path.join(os.tmpdir(), "wordly-tts-cache-v2");

const ttsAudioCache = new Map<string, Buffer>();

try {
  fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
} catch {
  // Ignore temp cache folder creation failures
}

function getDiskCachePath(cacheKey: string): string {
  const hash = crypto.createHash("sha256").update(cacheKey).digest("hex");
  return path.join(DISK_CACHE_DIR, `${hash}.mp3`);
}

function setCachedAudio(key: string, buffer: Buffer, persistToDisk = true): void {
  if (ttsAudioCache.has(key)) {
    ttsAudioCache.delete(key);
  } else if (ttsAudioCache.size >= MAX_CACHE_ITEMS) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) {
      ttsAudioCache.delete(oldestKey);
    }
  }
  ttsAudioCache.set(key, buffer);

  if (persistToDisk) {
    try {
      fs.writeFileSync(getDiskCachePath(key), buffer);
    } catch {
      // Ignore disk cache write errors
    }
  }
}

function readCachedAudio(cacheKey: string): Buffer | null {
  const mem = ttsAudioCache.get(cacheKey);
  if (mem) {
    setCachedAudio(cacheKey, mem, false);
    return mem;
  }

  try {
    const filePath = getDiskCachePath(cacheKey);
    if (fs.existsSync(filePath)) {
      const buf = fs.readFileSync(filePath);
      if (buf.length > 200) {
        setCachedAudio(cacheKey, buf, false);
        return buf;
      }
    }
  } catch {
    // Ignore disk cache read errors
  }

  return null;
}

function splitTextForTts(text: string, maxLen = 180): string[] {
  if (text.length <= maxLen) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > maxLen) {
    let splitIdx = -1;
    const slice = remaining.slice(0, maxLen);

    for (const sep of [". ", "! ", "? ", "; ", ", ", " "]) {
      const idx = slice.lastIndexOf(sep);
      if (idx > Math.floor(maxLen * 0.4)) {
        splitIdx = idx + sep.length;
        break;
      }
    }

    if (splitIdx <= 0) {
      splitIdx = maxLen;
    }

    const part = remaining.slice(0, splitIdx).trim();
    if (part) chunks.push(part);
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

async function fetchGoogleChunkWithRetry(url: string): Promise<Buffer | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          Referer: "https://translate.google.com/",
        },
        signal: AbortSignal.timeout(6000),
      });

      if (!response.ok) {
        if (attempt === 0 && response.status >= 500) {
          await new Promise((r) => setTimeout(r, 200));
          continue;
        }
        return null;
      }

      const arr = await response.arrayBuffer();
      const buf = Buffer.from(arr);
      if (buf.length >= 200) {
        return buf;
      }
      return null;
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 200));
        continue;
      }
      return null;
    }
  }
  return null;
}

async function fetchGooglePronunciationMp3(
  text: string,
  mode: "word" | "sentence"
): Promise<Buffer | null> {
  const chunks = splitTextForTts(text, 180);
  const speed = mode === "word" ? "0.86" : "0.94";
  const buffers: Buffer[] = [];

  for (const chunk of chunks) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en-US&ttsspeed=${speed}&q=${encodeURIComponent(
      chunk
    )}`;

    const buf = await fetchGoogleChunkWithRetry(url);
    if (!buf) {
      return null;
    }
    buffers.push(buf);
  }

  return buffers.length > 0 ? Buffer.concat(buffers) : null;
}

interface DictionaryPhonetic {
  audio?: string;
}

interface DictionaryEntry {
  phonetics?: DictionaryPhonetic[];
}

function isAllowedDictionaryAudioUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "api.dictionaryapi.dev" ||
      host.endsWith(".dictionaryapi.dev") ||
      host === "ssl.gstatic.com" ||
      host === "media.merriam-webster.com"
    );
  } catch {
    return false;
  }
}

async function fetchDictionaryPronunciationMp3(word: string): Promise<Buffer | null> {
  if (!/^[a-zA-Z'-]+$/.test(word)) return null;

  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(
        word.toLowerCase()
      )}`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (!res.ok) return null;

    const entries = (await res.json()) as DictionaryEntry[];
    const audioUrls: string[] = [];
    for (const entry of entries) {
      for (const p of entry.phonetics ?? []) {
        const raw = p.audio?.trim();
        if (raw) {
          const candidate = raw.startsWith("//") ? `https:${raw}` : raw;
          if (isAllowedDictionaryAudioUrl(candidate)) {
            audioUrls.push(candidate);
          }
        }
      }
    }

    if (audioUrls.length === 0) return null;

    audioUrls.sort((a, b) => {
      const score = (u: string) =>
        u.toLowerCase().includes("-us.") ? 3 : u.toLowerCase().includes("-uk.") ? 2 : 1;
      return score(b) - score(a);
    });

    const mp3Res = await fetch(audioUrls[0], {
      signal: AbortSignal.timeout(4000),
    });
    if (!mp3Res.ok) return null;

    const buf = Buffer.from(await mp3Res.arrayBuffer());
    return buf.length > 200 ? buf : null;
  } catch {
    return null;
  }
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: Record<string, unknown>
): void {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

async function parseJsonBody(
  req: IncomingMessage & { body?: unknown }
): Promise<Record<string, unknown> | null> {
  if (req.body !== undefined) {
    if (typeof req.body === "object" && req.body !== null && !Array.isArray(req.body)) {
      return req.body as Record<string, unknown>;
    }
    if (typeof req.body === "string") {
      if (Buffer.byteLength(req.body, "utf8") > MAX_BODY_BYTES) return null;
      try {
        const parsed = JSON.parse(req.body);
        return typeof parsed === "object" && parsed !== null ? parsed : null;
      } catch {
        return null;
      }
    }
    return null;
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    req.on("data", (chunk: Buffer | string) => {
      if (settled) return;
      const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        resolve(null);
        return;
      }
      chunks.push(buf);
    });

    req.on("end", () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        if (!raw.trim()) {
          resolve({});
          return;
        }
        const parsed = JSON.parse(raw);
        resolve(typeof parsed === "object" && parsed !== null ? parsed : null);
      } catch {
        resolve(null);
      }
    });

    req.on("error", () => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    });
  });
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    sendJson(res, 405, { error: "Method not allowed.", code: "METHOD_NOT_ALLOWED" });
    return;
  }

  const body = await parseJsonBody(req);
  if (!body) {
    sendJson(res, 400, { error: "Invalid JSON payload.", code: "INVALID_PAYLOAD" });
    return;
  }

  const rawText = typeof body.text === "string" ? body.text : "";
  const normalizedText = rawText.replace(/\s+/g, " ").trim();

  if (!normalizedText) {
    sendJson(res, 400, { error: "Text is required.", code: "INVALID_TEXT" });
    return;
  }

  if (normalizedText.length > MAX_TTS_TEXT_LENGTH) {
    sendJson(res, 400, {
      error: `Text must be at most ${MAX_TTS_TEXT_LENGTH} characters.`,
      code: "TEXT_TOO_LONG",
    });
    return;
  }

  const mode: "word" | "sentence" =
    body.mode === "sentence" || normalizedText.includes(" ") ? "sentence" : "word";
  const cacheKey = `${mode}:${normalizedText.toLowerCase()}`;

  const cached = readCachedAudio(cacheKey);
  if (cached) {
    res.statusCode = 200;
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "private, max-age=604800");
    res.setHeader("X-TTS-Cache", "hit");
    res.end(cached);
    return;
  }

  try {
    let mp3Buffer = await fetchGooglePronunciationMp3(normalizedText, mode);

    if (!mp3Buffer && mode === "word") {
      mp3Buffer = await fetchDictionaryPronunciationMp3(normalizedText);
    }

    if (!mp3Buffer) {
      sendJson(res, 502, {
        error: "Pronunciation audio unavailable.",
        code: "TTS_UNAVAILABLE",
      });
      return;
    }

    setCachedAudio(cacheKey, mp3Buffer, true);
    res.statusCode = 200;
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "private, max-age=604800");
    res.setHeader("X-TTS-Cache", "miss");
    res.end(mp3Buffer);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Audio generation failed.";
    console.warn("[TTS] Audio fetch error:", message);
    sendJson(res, 502, {
      error: "Pronunciation audio unavailable.",
      code: "TTS_UPSTREAM_ERROR",
    });
  }
}
