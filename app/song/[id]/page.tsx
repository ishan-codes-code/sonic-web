import type { Metadata } from "next";
import { APP_NAME, APP_URL } from "@/lib/constants";
import {
  fetchItunesSong,
  fetchYoutubeOembed,
  isValidItunesId,
  isValidSource,
  isValidYoutubeId,
  safeImage,
} from "@/lib/preview";
import { SongDeepLinkClient } from "./song-deep-link-client";

interface RouteProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ source?: string | string[]; it?: string | string[] } & { isRemote?: string | string[] }>;
}

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function genericMetadata(canonicalId: string): Metadata {
  return {
    title: `Open in ${APP_NAME}`,
    description: `Open this in the ${APP_NAME} app.`,
    robots: { index: false, follow: false },
    openGraph: {
      title: `Open in ${APP_NAME}`,
      description: `Open this in the ${APP_NAME} app.`,
      siteName: APP_NAME,
    },
    twitter: { card: "summary", title: `Open in ${APP_NAME}`, description: `Open this in the ${APP_NAME} app.` },
    alternates: { canonical: `${APP_URL}/song/${encodeURIComponent(canonicalId)}` },
  };
}

export async function generateMetadata({ params, searchParams }: RouteProps): Promise<Metadata> {
  const { id } = await params;
  const query = await searchParams;
  const songId = decodeURIComponent(id);
  const sourceValue = single(query.source);
  const source = isValidSource(sourceValue) ? sourceValue : undefined;
  const it = single(query.it);
  const validIt = it && isValidItunesId(it) ? it : undefined;

  try {
    const itunesId = source === "itunes" && isValidItunesId(songId) ? songId : validIt;
    if (itunesId) {
      const song = await fetchItunesSong(itunesId);
      if (song) {
        const title = `${song.title} — ${song.artist}`;
        const description = [song.artist, song.album, "Song"].filter(Boolean).join(" · ");
        const image = safeImage(song.artworkUrl);
        return {
          title,
          description,
          openGraph: {
            title,
            description,
            type: "music.song",
            siteName: APP_NAME,
            ...(image ? { images: [{ url: image, width: 600, height: 600, alt: song.title }] } : {}),
          },
          twitter: { card: "summary", title, description, ...(image ? { images: [image] } : {}) },
          alternates: { canonical: `${APP_URL}/song/${encodeURIComponent(songId)}` },
        };
      }
    } else if (source === "ytm" && isValidYoutubeId(songId)) {
      const video = await fetchYoutubeOembed(songId);
      if (video) {
        const title = `${video.title} — ${video.artist}`;
        const description = `${video.artist} · Song`;
        const image = safeImage(video.artworkUrl);
        return {
          title,
          description,
          openGraph: {
            title,
            description,
            type: "music.song",
            siteName: APP_NAME,
            ...(image ? { images: [{ url: image, width: 600, height: 600, alt: video.title }] } : {}),
          },
          twitter: { card: "summary", title, description, ...(image ? { images: [image] } : {}) },
          alternates: { canonical: `${APP_URL}/song/${encodeURIComponent(songId)}` },
        };
      }
    }
  } catch {}
  return genericMetadata(songId);
}

export default async function SongPage({ params, searchParams }: RouteProps) {
  const { id } = await params;
  const query = await searchParams;
  const songId = decodeURIComponent(id);
  const sourceValue = single(query.source);
  const source = isValidSource(sourceValue) ? sourceValue : undefined;
  const itValue = single(query.it);
  const it = itValue && isValidItunesId(itValue) ? itValue : undefined;
  const isRemote = single(query.isRemote);
  const isRemoteBool = isRemote !== undefined && isRemote !== "false";

  return (
    <SongDeepLinkClient
      songId={songId}
      isRemote={isRemoteBool}
      source={source}
      it={it}
    />
  );
}
