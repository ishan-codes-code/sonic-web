export const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
export const ITUNES_ID_PATTERN = /^\d{1,15}$/;

export function isValidYoutubeId(id: string): boolean {
  return YOUTUBE_ID_PATTERN.test(id);
}

export function isValidItunesId(id: string): boolean {
  return ITUNES_ID_PATTERN.test(id);
}

export function isValidSource(source: string | undefined): source is "ytm" | "itunes" {
  return source === "ytm" || source === "itunes";
}

export function choosePreviewSource(
  source: "ytm" | "itunes" | undefined,
  songId: string,
  it: string | undefined,
  itunesFound?: boolean,
): "itunes" | "oembed" | "generic" {
  if (source === "itunes" && (isValidItunesId(songId) || (it !== undefined && isValidItunesId(it)))) {
    return "itunes";
  }
  if (source === "ytm" && it !== undefined && isValidItunesId(it)) {
    if (itunesFound === false && isValidYoutubeId(songId)) return "oembed";
    if (itunesFound !== false) return "itunes";
  }
  if (source === "ytm" && isValidYoutubeId(songId)) return "oembed";
  return "generic";
}

export function rewriteArtworkUrl(url: string): string {
  return url.replace(/100x100bb(?=[^/]*$)/, "600x600bb");
}

export function safeImage(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return undefined;
    const host = parsed.hostname.toLowerCase();
    const allowed = ["mzstatic.com", "ytimg.com", "googleusercontent.com", "ggpht.com"];
    if (!allowed.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export interface ItunesSongPreview {
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
}

export interface ItunesAlbumPreview {
  title: string;
  artist: string;
  trackCount: number;
  artworkUrl?: string;
}

export interface YoutubePreview {
  title: string;
  artist: string;
  artworkUrl?: string;
}

async function lookupItunes(id: string): Promise<Record<string, unknown> | undefined> {
  const response = await fetch(
    `https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&country=in`,
    {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(3000),
    },
  );
  if (!response.ok) return undefined;
  const data = await response.json() as { results?: unknown[] };
  const result = data.results?.[0];
  return result && typeof result === "object" ? result as Record<string, unknown> : undefined;
}

export async function fetchItunesSong(id: string): Promise<ItunesSongPreview | undefined> {
  if (!isValidItunesId(id)) return undefined;
  try {
    const result = await lookupItunes(id);
    if (
      result?.wrapperType !== "track" ||
      result?.kind !== "song" ||
      typeof result.trackName !== "string" ||
      typeof result.artistName !== "string"
    ) {
      return undefined;
    }
    const artwork =
      typeof result.artworkUrl100 === "string"
        ? rewriteArtworkUrl(result.artworkUrl100)
        : undefined;
    const safeArtwork = safeImage(artwork);
    if (safeArtwork && !safeArtwork.includes(".mzstatic.com")) {
      const host = new URL(safeArtwork).hostname.toLowerCase();
      if (host !== "mzstatic.com" && !host.endsWith(".mzstatic.com")) return undefined;
    }
    return {
      title: result.trackName,
      artist: result.artistName,
      ...(typeof result.collectionName === "string" ? { album: result.collectionName } : {}),
      ...(safeArtwork ? { artworkUrl: safeArtwork } : {}),
    };
  } catch {
    return undefined;
  }
}

export async function fetchItunesAlbum(id: string): Promise<ItunesAlbumPreview | undefined> {
  if (!isValidItunesId(id)) return undefined;
  try {
    const result = await lookupItunes(id);
    if (
      result?.wrapperType !== "collection" ||
      typeof result.collectionName !== "string" ||
      typeof result.artistName !== "string"
    ) {
      return undefined;
    }
    const artwork =
      typeof result.artworkUrl100 === "string"
        ? rewriteArtworkUrl(result.artworkUrl100)
        : undefined;
    const safeArtwork = safeImage(artwork);
    if (safeArtwork) {
      const host = new URL(safeArtwork).hostname.toLowerCase();
      if (host !== "mzstatic.com" && !host.endsWith(".mzstatic.com")) return undefined;
    }
    return {
      title: result.collectionName,
      artist: result.artistName,
      trackCount: typeof result.trackCount === "number" ? result.trackCount : 0,
      ...(safeArtwork ? { artworkUrl: safeArtwork } : {}),
    };
  } catch {
    return undefined;
  }
}

export async function fetchYoutubeOembed(id: string): Promise<YoutubePreview | undefined> {
  if (!isValidYoutubeId(id)) return undefined;
  try {
    const response = await fetch(
      `https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D${id}&format=json`,
      {
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!response.ok) return undefined;
    const result = await response.json();
    if (typeof result.title !== "string" || typeof result.author_name !== "string") {
      return undefined;
    }
    const artist = result.author_name.replace(/ - Topic$/, "");
    let artworkUrl: string | undefined;
    if (typeof result.thumbnail_url === "string") {
      try {
        const image = new URL(result.thumbnail_url);
        if (image.protocol === "https:" && image.hostname.toLowerCase() === "i.ytimg.com") {
          artworkUrl = image.toString();
        }
      } catch {}
    }
    return {
      title: result.title,
      artist,
      ...(artworkUrl ? { artworkUrl } : {}),
    };
  } catch {
    return undefined;
  }
}
