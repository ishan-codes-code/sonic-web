import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getPublicPlaylistCached,
  isValidPlaylistId,
  PlaylistError,
  SharingUnavailableError,
} from "@/lib/playlists";
import { safeImage } from "@/lib/preview";
import { appImageMetadata } from "@/lib/constants";
import { PlaylistDeepLinkClient } from "./playlist-deep-link-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface RouteProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { id } = await params;
  try {
    if (!isValidPlaylistId(id)) {
      const appImage = appImageMetadata();
      return {
        title: "Open in Sonic Music",
        robots: { index: false, follow: false },
        openGraph: { images: [appImage] },
        twitter: { images: [appImage.url] },
      };
    }
    const playlist = await getPublicPlaylistCached(id);
    const description = playlist.description || `Playlist · ${playlist.tracks.length} songs`;
    const artwork = playlist.tracks.map((track) => safeImage(track.image)).find(Boolean);
    const appImage = appImageMetadata();
    return {
      title: playlist.name,
      description,
      openGraph: {
        title: playlist.name,
        description,
        type: "music.playlist",
        siteName: "Sonic Music",
        images: artwork ? [{ url: artwork, alt: playlist.name }] : [appImage],
      },
      twitter: {
        card: "summary",
        title: playlist.name,
        description,
        images: [artwork || appImage.url],
      },
    };
  } catch (error) {
    if (error instanceof SharingUnavailableError) {
      return {
        title: "Sharing temporarily unavailable",
        robots: { index: false, follow: false },
        openGraph: { images: [appImageMetadata()] },
        twitter: { images: [appImageMetadata().url] },
      };
    }
    if (error instanceof PlaylistError && (error.status === 404 || error.status === 410)) {
      return {
        title: "Playlist unavailable",
        robots: { index: false, follow: false },
        openGraph: { images: [appImageMetadata()] },
        twitter: { images: [appImageMetadata().url] },
      };
    }
    const appImage = appImageMetadata();
    return { title: "Open in Sonic Music", robots: { index: false, follow: false }, openGraph: { images: [appImage] }, twitter: { images: [appImage.url] } };
  }
}

export default async function PlaylistPage({ params }: RouteProps) {
  const { id } = await params;
  if (!isValidPlaylistId(id)) notFound();
  let playlist;
  try {
    playlist = await getPublicPlaylistCached(id);
  } catch (error) {
    if (error instanceof SharingUnavailableError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-black via-neutral-950 to-black px-4">
          <h1
            className="text-2xl font-bold text-white"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            Sharing is temporarily unavailable, try again later
          </h1>
        </main>
      );
    }
    if (error instanceof PlaylistError && (error.status === 404 || error.status === 410)) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-black via-neutral-950 to-black px-4">
          <h1
            className="text-2xl font-bold text-white"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            This playlist is no longer shared
          </h1>
        </main>
      );
    }
    console.error("[Sonic Music] Failed to load shared playlist:", error);
    throw error;
  }
  return (
    <PlaylistDeepLinkClient
      playlistId={id}
      name={playlist.name}
      tracks={playlist.tracks.map((track) => ({
        trackName: track.trackName,
        artists: track.artists,
      }))}
    />
  );
}
