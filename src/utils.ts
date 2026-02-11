export function nowIso(): string {
  return new Date().toISOString();
}

export function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = "";
  for (const b of arr) {
    out += String.fromCharCode(b);
  }
  return btoa(out);
}

export function randomToken(bytes = 32): string {
  const random = crypto.getRandomValues(new Uint8Array(bytes));
  return toBase64(random).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}

export function parseCookies(header: string | null): Record<string, string> {
  if (!header) {
    return {};
  }

  const cookies: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) {
      continue;
    }

    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

export function makeCookie(name: string, value: string, maxAgeSeconds: number): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAgeSeconds}`;
}

export function clearCookie(name: string): string {
  return `${name}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function normalizePackageInput(input: string): string {
  const cleaned = input.trim();
  if (!cleaned) {
    throw new Error("Package name cannot be empty");
  }

  if (cleaned.length > 214) {
    throw new Error(`Invalid package name: ${input}`);
  }

  if (cleaned.startsWith(".") || cleaned.startsWith("_")) {
    throw new Error(`Invalid package name: ${input}`);
  }

  const scopedPattern = /^@([a-z0-9~][a-z0-9._~-]*)\/([a-z0-9~][a-z0-9._~-]*)$/;
  const plainPattern = /^[a-z0-9~][a-z0-9._~-]*$/;
  if (!scopedPattern.test(cleaned) && !plainPattern.test(cleaned)) {
    throw new Error(`Invalid package name: ${input}`);
  }

  return cleaned;
}

export function stableSortObject(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableSortObject);
  }

  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      out[key] = stableSortObject(obj[key]);
    }
    return out;
  }

  return value;
}

export function stableStringify(value: unknown): string {
  return JSON.stringify(stableSortObject(value));
}

export function splitAndTrimCsv(input: string): string[] {
  return input
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

export function toInt(value: string | null, fallback: number): number {
  if (!value) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}
