import {
  checkWriteLimit,
  createPlaylist,
  PlaylistError,
  readRequestBodyWithLimit,
} from "@/lib/playlists";

export async function POST(request: Request): Promise<Response> {
  try {
    if (!(await checkWriteLimit(request))) {
      return Response.json(
        { error: "Rate limit exceeded" },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
    }

    const bodyText = await readRequestBodyWithLimit(request);
    const playlist = await createPlaylist(bodyText);
    return Response.json(playlist);
  } catch (error) {
    if (error instanceof PlaylistError) {
      return Response.json(
        { error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    console.error("[Sonic] Failed to create playlist:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
