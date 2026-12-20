'use client';

import { Disc3 } from 'lucide-react';
import { DeepLinkClient } from '@/app/components/DeepLinkClient';

interface SongDeepLinkClientProps {
  songId: string;
  isRemote?: boolean;
  source?: "ytm" | "itunes";
  it?: string;
}

export function SongDeepLinkClient({ songId, isRemote, source, it }: SongDeepLinkClientProps) {
  return (
    <DeepLinkClient
      id={songId}
      isRemote={isRemote}
      source={source}
      it={it}
      type="song"
      icon={<Disc3 className="w-12 h-12 text-amber-500" />}
      fallbackDescription="Sonic Music isn't currently installed on this device. Download it now to start streaming your favorite music."
    />
  );

}
