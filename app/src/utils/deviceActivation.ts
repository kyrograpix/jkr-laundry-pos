export const TRIAL_DAYS = 30;
const DEVICE_ID_KEY = "JKR_POS_v4_device_id";
const TRIAL_START_KEY = "JKR_POS_v4_trial_start";
const ACTIVATION_KEY = "JKR_POS_v4_lifetime_key";

// Palitan mo ang secret seed na ito ng sarili mong sikretong phrase bago mag-release
// at i-match sa $secretSeed sa iyong admin key generator script.
const MASTER_SECRET = "JKR-LAUNDRY-V2-2026-KEYGEN-SECRET";

export interface ActivationStatus {
  deviceId: string;
  isActivated: boolean;
  isTrialActive: boolean;
  trialDaysLeft: number;
  trialEndsAt: string;
  activatedKey?: string;
}

function normalizeDeviceId(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!cleaned) return "JKR-0000-0000-0000";
  const parts: string[] = [];
  for (let i = 0; i < Math.min(cleaned.length, 16); i += 4) {
    parts.push(cleaned.slice(i, i + 4));
  }
  return parts.join("-");
}

function formatKeyBlock(hexUpper: string): string {
  const clean = hexUpper.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 16).padEnd(16, "0");
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}`;
}

async function computeHmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const keyData = enc.encode(secret);
  const msgData = enc.encode(message);

  if (typeof crypto !== "undefined" && crypto.subtle) {
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyData,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, msgData);
    return Array.from(new Uint8Array(sig))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  }

  // Fallback hash kung sakaling hindi available ang WebCrypto
  let h1 = 0x811c9dc5;
  const combined = `${secret}|${message}`;
  for (let i = 0; i < combined.length; i++) {
    h1 ^= combined.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).toUpperCase().padStart(16, "0");
}

export async function generateExpectedLifetimeKey(deviceId: string): Promise<string> {
  const normId = normalizeDeviceId(deviceId);
  const hex = await computeHmacHex(MASTER_SECRET, `LIFETIME:${normId}`);
  return formatKeyBlock(hex);
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.trim().length >= 8) {
      return normalizeDeviceId(existing);
    }

    const seedParts = [
      navigator.userAgent || "",
      navigator.language || "",
      String(screen?.width || 0),
      String(screen?.height || 0),
      String(new Date().getTimezoneOffset()),
      String(Date.now()),
      String(Math.random()),
    ];

    let hash = 2166136261;
    const rawSeed = seedParts.join("|");
    for (let i = 0; i < rawSeed.length; i++) {
      hash ^= rawSeed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const randHex = Array.from({ length: 8 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join("");
    const combinedHex = `${(hash >>> 0).toString(16).padStart(8, "0")}${randHex}`.toUpperCase();
    const formatted = `JKR-${combinedHex.slice(0, 4)}-${combinedHex.slice(4, 8)}-${combinedHex.slice(8, 12)}`;
    localStorage.setItem(DEVICE_ID_KEY, formatted);
    return formatted;
  } catch {
    return "JKR-LOCAL-DEV-0001";
  }
}

function getOrCreateTrialStartMs(): number {
  try {
    const raw = localStorage.getItem(TRIAL_START_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
    const now = Date.now();
    localStorage.setItem(TRIAL_START_KEY, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

export async function checkActivationStatus(): Promise<ActivationStatus> {
  const deviceId = getOrCreateDeviceId();
  const trialStartMs = getOrCreateTrialStartMs();
  const trialDurationMs = TRIAL_DAYS * 24 * 60 * 60 * 1000;
  const trialEndMs = trialStartMs + trialDurationMs;
  const nowMs = Date.now();

  const remainingMs = Math.max(0, trialEndMs - nowMs);
  const trialDaysLeft = remainingMs > 0 ? Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000))) : 0;
  const isTrialActive = remainingMs > 0;

  let isActivated = false;
  let savedKey = "";
  try {
    savedKey = (localStorage.getItem(ACTIVATION_KEY) || "").trim().toUpperCase();
    if (savedKey) {
      const expected = await generateExpectedLifetimeKey(deviceId);
      if (savedKey === expected) {
        isActivated = true;
      }
    }
  } catch {
    isActivated = false;
  }

  return {
    deviceId,
    isActivated,
    isTrialActive,
    trialDaysLeft,
    trialEndsAt: new Date(trialEndMs).toLocaleDateString("en-PH", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }),
    activatedKey: isActivated ? savedKey : undefined,
  };
}

export async function activateLifetimeLicense(inputKey: string): Promise<{ ok: boolean; message: string; status?: ActivationStatus }> {
  const deviceId = getOrCreateDeviceId();
  const normalizedInput = inputKey.trim().toUpperCase().replace(/[^A-F0-9]/g, "");
  if (normalizedInput.length !== 16) {
    return { ok: false, message: "Pakilagay ang kumpletong 16-character Lifetime Activation Code." };
  }
  const formattedInput = formatKeyBlock(normalizedInput);
  const expectedKey = await generateExpectedLifetimeKey(deviceId);

  if (formattedInput !== expectedKey) {
    return { ok: false, message: "Hindi tugma ang Activation Code para sa Device ID na ito." };
  }

  try {
    localStorage.setItem(ACTIVATION_KEY, formattedInput);
  } catch {
    return { ok: false, message: "Hindi ma-save ang activation key sa storage ng browser." };
  }

  const nextStatus = await checkActivationStatus();
  return {
    ok: true,
    message: "Na-activate na ang Lifetime License para sa device na ito!",
    status: nextStatus,
  };
}