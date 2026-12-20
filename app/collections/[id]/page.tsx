import type { Metadata } from "next";
import { APP_NAME, APP_URL, appImageMetadata } from "@/lib/constants";
import { fetchItunesAlbum, isValidItunesId, safeImage } from "@/lib/preview";
import { CollectionDeepLinkClient } from "./collection-deep-link-client";

interface RouteProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ isRemote?: string | string[] }>;
}

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function genericMetadata(collectionId: string, isRemote: boolean): Metadata {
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
    alternates: {
      canonical: `${APP_URL}/collections/${encodeURIComponent(collectionId)}${isRemote ? "?isRemote=true" : ""}`,
    },
  };
}

export async function generateMetadata({ params, searchParams }: RouteProps): Promise<Metadata> {
  const { id } = await params;
  const query = await searchParams;
  const collectionId = decodeURIComponent(id);
  const isRemoteValue = single(query.isRemote);
  const isRemote = isRemoteValue !== undefined && isRemoteValue !== "false";

  if (isRemote && isValidItunesId(collectionId)) {
    try {
      const album = await fetchItunesAlbum(collectionId);
      if (album) {
        const title = `${album.title} — ${album.artist}`;
        const description = `${album.artist} · Album · ${album.trackCount} songs`;
        const image = safeImage(album.artworkUrl);
        return {
          title,
          description,
          openGraph: {
            title,
            description,
            type: "music.album",
            siteName: APP_NAME,
            images: image ? [{ url: image, width: 600, height: 600, alt: album.title }] : [appImageMetadata()],
          },
          twitter: { card: "summary", title, description, images: [image || appImageMetadata().url] },
          alternates: { canonical: `${APP_URL}/collections/${encodeURIComponent(collectionId)}?isRemote=true` },
        };
      }
    } catch {}
  }
  return genericMetadata(collectionId, isRemote);
}

export default async function CollectionPage({ params, searchParams }: RouteProps) {
  const { id } = await params;
  const query = await searchParams;
  const collectionId = decodeURIComponent(id);
  const isRemote = single(query.isRemote);
  const isRemoteBool = isRemote !== undefined && isRemote !== "false";
  return <CollectionDeepLinkClient collectionId={collectionId} isRemote={isRemoteBool} />;
}
