import {
  checkWriteLimit,
  createPlaylist,
  PlaylistError,
} from "@/lib/playlists";

export async function POST(request: Request): Promise<Response> {
  try {
    if (!(await checkWriteLimit(request))) {
      return Response.json({ error: "Rate limit exceeded" }, { status: 429 });
    }

    const contentLength = request.headers.get("content-length");
    if (contentLength && Number(contentLength) > 256 * 1024) {
      return Response.json(
        { error: "Request body exceeds 256 KB" },
        { status: 400 },
      );
    }

    const bodyText = await request.text();
    const playlist = await createPlaylist(bodyText);
    return Response.json(playlist);
  } catch (error) {
    if (error instanceof PlaylistError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[Sonic] Failed to create playlist:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
