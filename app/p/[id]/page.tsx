import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getPublicPlaylistCached,
  isValidPlaylistId,
  PlaylistError,
  SharingUnavailableError,
} from "@/lib/playlists";
import { PlaylistDeepLinkClient } from "./playlist-deep-link-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface RouteProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: RouteProps): Promise<Metadata> {
  const { id } = await params;
  if (!isValidPlaylistId(id)) notFound();
  try {
    const playlist = await getPublicPlaylistCached(id);
    return {
      title: `${playlist.name} on Sonic`,
      description: playlist.description || `Shared playlist on Sonic with ${playlist.tracks.length} tracks.`,
      openGraph: {
        title: `${playlist.name} on Sonic`,
        description: playlist.description || `Shared playlist on Sonic with ${playlist.tracks.length} tracks.`,
        type: "music.playlist",
        siteName: "Sonic",
      },
      twitter: {
        card: "summary",
        title: `${playlist.name} on Sonic`,
        description: playlist.description || `Shared playlist on Sonic with ${playlist.tracks.length} tracks.`,
      },
    };
  } catch (error) {
    if (error instanceof SharingUnavailableError) {
      return {
        title: "Sharing temporarily unavailable",
        robots: { index: false, follow: false },
      };
    }
    if (error instanceof PlaylistError && (error.status === 404 || error.status === 410)) {
      return {
        title: "Playlist unavailable",
        robots: { index: false, follow: false },
      };
    }
    throw error;
  }
}

export default async function PlaylistPage({ params }: RouteProps) {
  const { id } = await params;
  if (!isValidPlaylistId(id)) notFound();
  try {
    const playlist = await getPublicPlaylistCached(id);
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
    console.error("[Sonic] Failed to load shared playlist:", error);
    throw error;
  }
}
