import type { Metadata } from "next";
import { APP_NAME, APP_URL, appImageMetadata } from "@/lib/constants";
import {
  fetchItunesSong,
  fetchYoutubeOembed,
  choosePreviewSource,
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

function songCanonical(songId: string, source?: "ytm" | "itunes", it?: string): string {
  const params = new URLSearchParams();
  if (source) params.set("source", source);
  if (it) params.set("it", it);
  const query = params.toString();
  return `${APP_URL}/song/${encodeURIComponent(songId)}${query ? `?${query}` : ""}`;
}

function genericMetadata(canonicalId: string, source?: "ytm" | "itunes", it?: string): Metadata {
  const appImage = appImageMetadata();
  return {
    title: `Open in ${APP_NAME}`,
    description: `Open this in the ${APP_NAME} app.`,
    robots: { index: false, follow: false },
    openGraph: {
      title: `Open in ${APP_NAME}`,
      description: `Open this in the ${APP_NAME} app.`,
      siteName: APP_NAME,
      images: [appImage],
    },
    twitter: { card: "summary", title: `Open in ${APP_NAME}`, description: `Open this in the ${APP_NAME} app.`, images: [appImage.url] },
    alternates: { canonical: songCanonical(canonicalId, source, it) },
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
    const preferredSource = choosePreviewSource(source, songId, validIt);
    if (preferredSource === "itunes") {
      const itunesId =
        source === "itunes" && isValidItunesId(songId) ? songId : validIt;
      const song = itunesId ? await fetchItunesSong(itunesId) : undefined;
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
            images: image ? [{ url: image, width: 600, height: 600, alt: song.title }] : [appImageMetadata()],
          },
          twitter: { card: "summary", title, description, images: [image || appImageMetadata().url] },
          alternates: { canonical: songCanonical(songId, source, validIt) },
        };
      }
      if (choosePreviewSource(source, songId, validIt, false) === "oembed" && isValidYoutubeId(songId)) {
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
              images: image ? [{ url: image, alt: video.title }] : [appImageMetadata()],
            },
            twitter: { card: "summary", title, description, images: [image || appImageMetadata().url] },
            alternates: { canonical: songCanonical(songId, source, validIt) },
          };
        }
      }
    } else if (preferredSource === "oembed" && isValidYoutubeId(songId)) {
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
            images: image ? [{ url: image, alt: video.title }] : [appImageMetadata()],
          },
          twitter: { card: "summary", title, description, images: [image || appImageMetadata().url] },
          alternates: { canonical: songCanonical(songId, source, validIt) },
        };
      }
    }
  } catch {}
  return genericMetadata(songId, source, validIt);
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
