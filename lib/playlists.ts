import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { cache } from "react";
import { redis } from "./redis";

export interface PlaylistTrack {
  youtubeId: string;
  trackName: string;
  artists: string[];
  albumName?: string;
  duration: number;
  image?: string;
  externalId?: string;
}

export interface PlaylistContent {
  name: string;
  description: string;
  tracks: PlaylistTrack[];
  createdAt: string;
  updatedAt: string;
  revoked: boolean;
  secretHash: string;
}

export type StoredPlaylist =
  | PlaylistContent
  | { secretHash: string; revoked: true };

export class PlaylistError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export class SharingUnavailableError extends PlaylistError {
  constructor() {
    super(503, "sharing_unavailable");
  }
}

const BASE62 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const BODY_LIMIT_BYTES = 256 * 1024;

const writeLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(20, "1 h"),
  prefix: "@upstash/ratelimit:playlist-write",
});

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function checkWriteLimit(request: Request): Promise<boolean> {
  try {
    const result = await writeLimiter.limit(getClientIp(request));
    if (result.reason === "timeout") {
      throw new SharingUnavailableError();
    }
    return result.success;
  } catch (error) {
    if (error instanceof SharingUnavailableError) throw error;
    console.error("[Sonic] Playlist write rate limiter unavailable:", error);
    throw new SharingUnavailableError();
  }
}

export async function readRequestBodyWithLimit(request: Request): Promise<string> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > 256 * 1024) {
    if (request.body) {
      await request.body.cancel().catch(() => undefined);
    }
    throw new PlaylistError(400, "Request body exceeds 256 KB");
  }

  if (!request.body) return "";

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      bytes += value.byteLength;
      if (bytes > 256 * 1024) {
        await reader.cancel().catch(() => undefined);
        throw new PlaylistError(400, "Request body exceeds 256 KB");
      }

      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return text;
  } catch (error) {
    if (error instanceof PlaylistError) throw error;
    try {
      await reader.cancel();
    } catch {
      // Preserve the original read failure.
    }
    throw error;
  }
}

export function isValidPlaylistId(id: string): boolean {
  return /^[A-Za-z0-9]{10}$/.test(id);
}

async function redisOperation<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    console.error("[Sonic] Redis sharing service unavailable:", error);
    throw new SharingUnavailableError();
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(
  value: Record<string, unknown>,
  allowed: string[],
): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function trimString(
  value: unknown,
  field: string,
  maxLength: number,
  allowEmpty = false,
): string {
  if (typeof value !== "string") {
    throw new PlaylistError(400, `${field} must be a string`);
  }
  const trimmed = value.trim();
  if (!allowEmpty && trimmed.length === 0) {
    throw new PlaylistError(400, `${field} cannot be empty`);
  }
  if (trimmed.length > maxLength) {
    throw new PlaylistError(400, `${field} is too long`);
  }
  return trimmed;
}

function validateImage(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  const image = trimString(value, "track image", 2048);
  let url: URL;
  try {
    url = new URL(image);
  } catch {
    throw new PlaylistError(400, "track image must be an HTTPS URL");
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new PlaylistError(400, "track image must be an HTTPS URL");
  }
  return image;
}

export function validatePlaylistBody(bodyText: string): {
  name: string;
  description: string;
  tracks: PlaylistTrack[];
} {
  if (Buffer.byteLength(bodyText, "utf8") > BODY_LIMIT_BYTES) {
    throw new PlaylistError(400, "Request body exceeds 256 KB");
  }

  let body: unknown;
  try {
    body = JSON.parse(bodyText);
  } catch {
    throw new PlaylistError(400, "Invalid JSON");
  }

  if (!isPlainObject(body) || !hasOnlyKeys(body, ["name", "description", "tracks"])) {
    throw new PlaylistError(400, "Invalid playlist body");
  }

  const name = trimString(body.name, "name", 150);
  const description =
    body.description === undefined
      ? ""
      : trimString(body.description, "description", 255, true);
  if (!Array.isArray(body.tracks) || body.tracks.length < 1 || body.tracks.length > 500) {
    throw new PlaylistError(400, "tracks must contain between 1 and 500 entries");
  }

  const tracks = body.tracks.map((value, index) => {
    if (!isPlainObject(value)) {
      throw new PlaylistError(400, `Invalid track at index ${index}`);
    }
    if (!hasOnlyKeys(value, [
      "youtubeId",
      "trackName",
      "artists",
      "albumName",
      "duration",
      "image",
      "externalId",
    ])) {
      throw new PlaylistError(400, `Invalid track at index ${index}`);
    }

    const youtubeId = trimString(value.youtubeId, "youtubeId", 11);
    if (!/^[A-Za-z0-9_-]{11}$/.test(youtubeId)) {
      throw new PlaylistError(400, `Invalid youtubeId at index ${index}`);
    }
    const trackName = trimString(value.trackName, "trackName", 300);
    if (!Array.isArray(value.artists) || value.artists.length < 1 || value.artists.length > 50) {
      throw new PlaylistError(400, `Invalid artists at index ${index}`);
    }
    const artists = value.artists.map((artist) =>
      trimString(artist, "artist", 150),
    );
    const albumName =
      value.albumName === undefined
        ? undefined
        : trimString(value.albumName, "albumName", 300, true);
    if (
      typeof value.duration !== "number" ||
      !Number.isInteger(value.duration) ||
      value.duration < 0 ||
      value.duration > 24 * 60 * 60
    ) {
      throw new PlaylistError(400, `Invalid duration at index ${index}`);
    }
    const externalId =
      value.externalId === undefined
        ? undefined
        : trimString(value.externalId, "externalId", 255);
    const image = validateImage(value.image);

    return {
      youtubeId,
      trackName,
      artists,
      ...(albumName !== undefined ? { albumName } : {}),
      duration: value.duration,
      ...(image !== undefined ? { image } : {}),
      ...(externalId !== undefined ? { externalId } : {}),
    };
  });

  return { name, description, tracks };
}

function generateId(): string {
  let id = "";
  while (id.length < 10) {
    for (const byte of randomBytes(10)) {
      if (byte < 248) id += BASE62[byte % 62];
      if (id.length === 10) break;
    }
  }
  return id;
}

function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

function secretMatches(secret: string, secretHash: string): boolean {
  try {
    const supplied = Buffer.from(hashSecret(secret), "hex");
    const stored = Buffer.from(secretHash, "hex");
    return stored.length === supplied.length && timingSafeEqual(supplied, stored);
  } catch {
    return false;
  }
}

function getBearerSecret(request: Request): string | null {
  const authorization = request.headers.get("authorization");
  if (!authorization) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  return match ? match[1].trim() : null;
}

function playlistKey(id: string): string {
  return `playlist:${id}`;
}

export async function createPlaylist(bodyText: string): Promise<{ id: string; secret: string }> {
  const content = validatePlaylistBody(bodyText);
  const secret = randomBytes(32).toString("base64url");
  const secretHash = hashSecret(secret);
  const now = new Date().toISOString();

  for (;;) {
    const id = generateId();
    const stored: PlaylistContent = {
      ...content,
      secretHash,
      createdAt: now,
      updatedAt: now,
      revoked: false,
    };
    const created = await redisOperation(() =>
      redis.set(playlistKey(id), JSON.stringify(stored), { nx: true }),
    );
    if (created) return { id, secret };
  }
}

export async function replacePlaylist(
  id: string,
  request: Request,
  bodyText: string,
): Promise<"revived" | "replaced"> {
  const raw = await redisOperation(() =>
    redis.get<string>(playlistKey(id)),
  );
  if (raw === null) throw new PlaylistError(404, "Playlist not found");

  const stored = typeof raw === "string" ? JSON.parse(raw) as StoredPlaylist : raw as StoredPlaylist;
  const secret = getBearerSecret(request);
  if (!secret || !secretMatches(secret, stored.secretHash)) {
    throw new PlaylistError(403, "Forbidden");
  }

  const content = validatePlaylistBody(bodyText);
  const now = new Date().toISOString();
  const createdAt =
    "createdAt" in stored && typeof stored.createdAt === "string"
      ? stored.createdAt
      : now;
  const revived = stored.revoked;
  const replacement: PlaylistContent = {
    ...content,
    secretHash: stored.secretHash,
    createdAt,
    updatedAt: now,
    revoked: false,
  };
  await redisOperation(() =>
    redis.set(playlistKey(id), JSON.stringify(replacement)),
  );
  return revived ? "revived" : "replaced";
}

export async function revokePlaylist(id: string, request: Request): Promise<void> {
  const raw = await redisOperation(() =>
    redis.get<string>(playlistKey(id)),
  );
  if (raw === null) throw new PlaylistError(404, "Playlist not found");

  const stored = typeof raw === "string" ? JSON.parse(raw) as StoredPlaylist : raw as StoredPlaylist;
  const secret = getBearerSecret(request);
  if (!secret || !secretMatches(secret, stored.secretHash)) {
    throw new PlaylistError(403, "Forbidden");
  }
  await redisOperation(() =>
    redis.set(
      playlistKey(id),
      JSON.stringify({ secretHash: stored.secretHash, revoked: true }),
    ),
  );
}

export async function getPublicPlaylist(id: string): Promise<{
  name: string;
  description: string;
  tracks: PlaylistTrack[];
  updatedAt: string;
}> {
  const raw = await redisOperation(() =>
    redis.get<string>(playlistKey(id)),
  );
  if (raw === null) throw new PlaylistError(404, "Playlist not found");

  const stored = typeof raw === "string" ? JSON.parse(raw) as StoredPlaylist : raw as StoredPlaylist;
  if (stored.revoked) throw new PlaylistError(410, "Playlist has been revoked");
  return {
    name: stored.name,
    description: stored.description,
    tracks: stored.tracks,
    updatedAt: stored.updatedAt,
  };
}

export const getPublicPlaylistCached = cache(getPublicPlaylist);
