"use client";

import { ListMusic } from "lucide-react";
import { DeepLinkClient } from "@/app/components/DeepLinkClient";

interface PlaylistDeepLinkClientProps {
  playlistId: string;
  name: string;
  tracks: { trackName: string; artists: string[] }[];
}

export function PlaylistDeepLinkClient({
  playlistId,
  name,
  tracks,
}: PlaylistDeepLinkClientProps) {
  return (
    <DeepLinkClient
      id={playlistId}
      type="playlist"
      icon={<ListMusic className="w-12 h-12 text-amber-500" />}
      fallbackDescription="The Sonic Music app isn't currently installed on this device. Download it now to open this shared playlist."
      fallbackTitle={name}
      fallbackTracks={tracks}
    />
  );
}
