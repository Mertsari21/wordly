// Permanent audio engine: /api/tts (unlimited en-US MP3) -> Cache API -> Dictionary MP3 -> Web Speech fallback.
export type SpeechMode = 'word' | 'sentence';

export interface SpeakOptions {
  mode?: SpeechMode;
}

const MAX_CLIENT_AUDIO_CACHE = 200;
const TTS_CACHE_NAME = 'wordly-tts-v2';
const LEGACY_COOLDOWN_KEY = 'wordly_tts_cooldown_until';
const SILENT_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const audioUrlCache = new Map<string, { url: string; isObjectUrl: boolean }>();
const dictionaryMissingCache = new Set<string>();

let activePlaybackId = 0;
let activeAbortController: AbortController | null = null;
let sharedAudioElement: HTMLAudioElement | null = null;
let audioGestureUnlocked = false;

type SpeechStateListener = (activeText: string | null) => void;
const listeners = new Set<SpeechStateListener>();
let currentActiveText: string | null = null;

if (typeof window !== 'undefined') {
  try {
    window.sessionStorage.removeItem(LEGACY_COOLDOWN_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

function notifyActiveText(text: string | null): void {
  currentActiveText = text;
  listeners.forEach((listener) => {
    try {
      listener(text);
    } catch {
      // Ignore listener errors
    }
  });
}

export function subscribeSpeechState(listener: SpeechStateListener): () => void {
  listeners.add(listener);
  listener(currentActiveText);
  return () => {
    listeners.delete(listener);
  };
}

function getSharedAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioElement) {
    sharedAudioElement = new Audio();
    sharedAudioElement.preload = 'auto';
  }
  return sharedAudioElement;
}

function unlockAudioGestureSync(): void {
  if (audioGestureUnlocked) return;
  const audio = getSharedAudioElement();
  if (!audio) return;
  audioGestureUnlocked = true;
  try {
    audio.src = SILENT_WAV_DATA_URL;
    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        audioGestureUnlocked = false;
      });
    }
  } catch {
    audioGestureUnlocked = false;
  }
}

export function stopSpeaking(): void {
  activePlaybackId += 1;

  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }

  if (sharedAudioElement) {
    try {
      sharedAudioElement.onended = null;
      sharedAudioElement.onerror = null;
      sharedAudioElement.pause();
      sharedAudioElement.currentTime = 0;
    } catch {
      // Ignore audio cleanup errors
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis cancel errors
    }
  }

  notifyActiveText(null);
}

function setCachedAudioUrl(key: string, url: string, isObjectUrl: boolean): void {
  if (audioUrlCache.has(key)) {
    const existing = audioUrlCache.get(key);
    if (existing && existing.isObjectUrl && existing.url !== url) {
      URL.revokeObjectURL(existing.url);
    }
    audioUrlCache.delete(key);
  } else if (audioUrlCache.size >= MAX_CLIENT_AUDIO_CACHE) {
    const oldestKey = audioUrlCache.keys().next().value;
    if (oldestKey) {
      const oldest = audioUrlCache.get(oldestKey);
      if (oldest?.isObjectUrl) {
        URL.revokeObjectURL(oldest.url);
      }
      audioUrlCache.delete(oldestKey);
    }
  }
  audioUrlCache.set(key, { url, isObjectUrl });
}

async function readPersistentTtsBlobUrl(cacheKey: string): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(TTS_CACHE_NAME);
    const match = await cache.match(`https://wordly.local/tts/${encodeURIComponent(cacheKey)}`);
    if (!match) return null;
    const blob = await match.blob();
    if (!blob || blob.size < 200) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

async function savePersistentTtsBlob(cacheKey: string, blob: Blob): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(TTS_CACHE_NAME);
    await cache.put(
      `https://wordly.local/tts/${encodeURIComponent(cacheKey)}`,
      new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/mpeg' } })
    );
  } catch {
    // Ignore Cache Storage errors
  }
}

function playAudioUrl(url: string, playbackId: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (playbackId !== activePlaybackId) {
      resolve(false);
      return;
    }

    const audio = getSharedAudioElement();
    if (!audio) {
      resolve(false);
      return;
    }

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      audio.onended = null;
      audio.onerror = null;
      if (playbackId === activePlaybackId) {
        notifyActiveText(null);
      }
      resolve(ok);
    };

    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);
    audio.src = url;
    audio.load();

    audio.play().catch(() => finish(false));
  });
}

async function fetchServerTtsUrl(
  text: string,
  mode: SpeechMode,
  cacheKey: string,
  signal: AbortSignal
): Promise<string | null> {
  const timeoutController = new AbortController();
  const onAbort = () => timeoutController.abort();
  signal.addEventListener('abort', onAbort, { once: true });
  const timeoutId = window.setTimeout(() => timeoutController.abort(), 6000);

  try {
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, mode }),
      signal: timeoutController.signal,
    });

    if (!response.ok) {
      return null;
    }

    const blob = await response.blob();
    if (!blob || blob.size < 200) return null;

    void savePersistentTtsBlob(cacheKey, blob);
    return URL.createObjectURL(blob);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
    signal.removeEventListener('abort', onAbort);
  }
}

interface DictionaryPhonetic {
  audio?: string;
}

interface DictionaryEntry {
  phonetics?: DictionaryPhonetic[];
}

function normalizeAudioUrl(raw: string): string {
  if (raw.startsWith('//')) return `https:${raw}`;
  return raw;
}

function scoreDictionaryAudioUrl(url: string): number {
  const lower = url.toLowerCase();
  if (lower.includes('-us.')) return 100;
  if (lower.includes('-uk.')) return 80;
  if (lower.includes('-au.')) return 60;
  return 40;
}

async function fetchDictionaryAudioUrl(
  word: string,
  signal: AbortSignal
): Promise<string | null> {
  const lower = word.toLowerCase();
  if (dictionaryMissingCache.has(lower)) return null;

  const timeoutController = new AbortController();
  const onAbort = () => timeoutController.abort();
  signal.addEventListener('abort', onAbort, { once: true });
  const timeoutId = window.setTimeout(() => timeoutController.abort(), 3000);

  try {
    const response = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(lower)}`,
      { signal: timeoutController.signal }
    );
    if (!response.ok) {
      if (response.status === 404) {
        dictionaryMissingCache.add(lower);
      }
      return null;
    }

    const entries = (await response.json()) as DictionaryEntry[];
    const candidates: string[] = [];
    for (const entry of entries) {
      for (const phonetic of entry.phonetics ?? []) {
        const audio = phonetic.audio?.trim();
        if (audio) {
          candidates.push(normalizeAudioUrl(audio));
        }
      }
    }

    if (candidates.length === 0) {
      dictionaryMissingCache.add(lower);
      return null;
    }

    candidates.sort((a, b) => scoreDictionaryAudioUrl(b) - scoreDictionaryAudioUrl(a));
    return candidates[0];
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
    signal.removeEventListener('abort', onAbort);
  }
}

const AVOIDED_VOICE_KEYWORDS = [
  'espeak',
  'compact',
  'albert',
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cellos',
  'deranged',
  'fred',
  'good news',
  'hysterical',
  'junior',
  'kathy',
  'organ',
  'princess',
  'ralph',
  'trinoids',
  'whisper',
  'zarvox',
  'eloquence',
];

const PREFERRED_VOICE_KEYWORDS = [
  'natural',
  'neural',
  'online',
  'google us english',
  'google uk english',
  'samantha',
  'ava',
  'allison',
  'daniel',
  'serena',
  'karen',
  'moira',
  'tessa',
  'siri',
  'enhanced',
  'premium',
  'jenny',
  'aria',
  'guy',
  'ryan',
];

function scoreEnglishVoice(voice: SpeechSynthesisVoice): number {
  const lang = voice.lang.toLowerCase();
  if (!lang.startsWith('en')) return -1000;

  const name = voice.name.toLowerCase();
  let score = 0;

  if (lang === 'en-us' || lang === 'en_us') score += 40;
  else if (lang === 'en-gb' || lang === 'en_gb') score += 30;
  else score += 15;

  if (!voice.localService) score += 20;

  for (const good of PREFERRED_VOICE_KEYWORDS) {
    if (name.includes(good)) score += 35;
  }

  for (const bad of AVOIDED_VOICE_KEYWORDS) {
    if (name.includes(bad)) score -= 120;
  }

  if (voice.default) score += 5;

  return score;
}

function waitForVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve([]);
  }

  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) {
    return Promise.resolve(existing);
  }

  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', done);
      resolve(window.speechSynthesis.getVoices());
    };

    window.speechSynthesis.addEventListener?.('voiceschanged', done, { once: true });
    window.setTimeout(done, 350);
  });
}

async function speakWithSpeechSynthesis(
  text: string,
  mode: SpeechMode,
  playbackId: number
): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (playbackId === activePlaybackId) notifyActiveText(null);
    return;
  }

  const voices = await waitForVoices();
  if (playbackId !== activePlaybackId) return;

  try {
    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = mode === 'word' ? 0.84 : 0.92;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    const englishVoices = voices
      .filter((v) => v.lang.toLowerCase().startsWith('en'))
      .sort((a, b) => scoreEnglishVoice(b) - scoreEnglishVoice(a));

    if (englishVoices.length > 0) {
      utterance.voice = englishVoices[0];
      utterance.lang = englishVoices[0].lang;
    } else {
      utterance.lang = 'en-US';
    }

    utterance.onend = () => {
      if (playbackId === activePlaybackId) {
        notifyActiveText(null);
      }
    };
    utterance.onerror = () => {
      if (playbackId === activePlaybackId) {
        notifyActiveText(null);
      }
    };

    window.speechSynthesis.speak(utterance);
  } catch {
    if (playbackId === activePlaybackId) {
      notifyActiveText(null);
    }
  }
}

export async function speakEnglish(
  text: string,
  options?: SpeakOptions
): Promise<void> {
  if (typeof window === 'undefined') return;

  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return;

  stopSpeaking();
  const playbackId = activePlaybackId;
  const controller = new AbortController();
  activeAbortController = controller;

  const isSingleEnglishWord = /^[a-zA-Z'-]+$/.test(normalized);
  const mode: SpeechMode =
    options?.mode ?? (isSingleEnglishWord ? 'word' : 'sentence');
  const cacheKey = `${mode}:${normalized.toLowerCase()}`;

  notifyActiveText(normalized);

  // 1. Instant replay from in-memory cache
  const cached = audioUrlCache.get(cacheKey);
  if (cached) {
    audioGestureUnlocked = true;
    const played = await playAudioUrl(cached.url, playbackId);
    if (played || playbackId !== activePlaybackId) return;
    audioUrlCache.delete(cacheKey);
  } else {
    unlockAudioGestureSync();
  }

  // 2. Persistent Cache API lookup (instant & works offline)
  const persistentUrl = await readPersistentTtsBlobUrl(cacheKey);
  if (playbackId !== activePlaybackId) {
    if (persistentUrl) URL.revokeObjectURL(persistentUrl);
    return;
  }
  if (persistentUrl) {
    setCachedAudioUrl(cacheKey, persistentUrl, true);
    const played = await playAudioUrl(persistentUrl, playbackId);
    if (played || playbackId !== activePlaybackId) return;
  }

  const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;

  if (isOnline) {
    // 3. Primary: Server-side crystal-clear English TTS (no daily quota caps)
    const serverUrl = await fetchServerTtsUrl(
      normalized,
      mode,
      cacheKey,
      controller.signal
    );
    if (playbackId !== activePlaybackId) {
      if (serverUrl) URL.revokeObjectURL(serverUrl);
      return;
    }

    if (serverUrl) {
      setCachedAudioUrl(cacheKey, serverUrl, true);
      const played = await playAudioUrl(serverUrl, playbackId);
      if (played || playbackId !== activePlaybackId) return;
    }

    // 4. Backup for single English words: studio dictionary MP3
    if (isSingleEnglishWord) {
      const dictUrl = await fetchDictionaryAudioUrl(normalized, controller.signal);
      if (playbackId !== activePlaybackId) return;

      if (dictUrl) {
        setCachedAudioUrl(cacheKey, dictUrl, false);
        const played = await playAudioUrl(dictUrl, playbackId);
        if (played || playbackId !== activePlaybackId) return;
      }
    }
  }

  // 5. Offline final fallback: best available English Web Speech voice
  await speakWithSpeechSynthesis(normalized, mode, playbackId);
}
