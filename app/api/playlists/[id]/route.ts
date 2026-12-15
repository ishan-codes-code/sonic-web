import {
  checkWriteLimit,
  getPublicPlaylist,
  isValidPlaylistId,
  PlaylistError,
  replacePlaylist,
  revokePlaylist,
} from "@/lib/playlists";

interface RouteProps {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: Request,
  { params }: RouteProps,
): Promise<Response> {
  try {
    const { id } = await params;
    if (!isValidPlaylistId(id)) {
      return Response.json({ error: "Playlist not found" }, { status: 404 });
    }
    const playlist = await getPublicPlaylist(id);
    return Response.json(playlist, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=30",
      },
    });
  } catch (error) {
    if (error instanceof PlaylistError) {
      const response = Response.json(
        { error: error.message },
        { status: error.status },
      );
      if (error.status === 410) {
        response.headers.set(
          "Cache-Control",
          "public, s-maxage=60, stale-while-revalidate=30",
        );
      }
      return response;
    }
    console.error("[Sonic] Failed to read playlist:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: RouteProps,
): Promise<Response> {
  try {
    const { id } = await params;
    if (!isValidPlaylistId(id)) {
      return Response.json({ error: "Playlist not found" }, { status: 404 });
    }
    if (!(await checkWriteLimit(request))) {
      return Response.json({ error: "Rate limit exceeded" }, { status: 429 });
    }
    const contentLength = request.headers.get("content-length");
    if (contentLength && Number(contentLength) > 256 * 1024) {
      return Response.json({ error: "Request body exceeds 256 KB" }, { status: 400 });
    }
    const bodyText = await request.text();
    const result = await replacePlaylist(id, request, bodyText);
    return Response.json({ updated: true, revived: result === "revived" });
  } catch (error) {
    if (error instanceof PlaylistError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[Sonic] Failed to update playlist:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: RouteProps,
): Promise<Response> {
  try {
    const { id } = await params;
    if (!isValidPlaylistId(id)) {
      return Response.json({ error: "Playlist not found" }, { status: 404 });
    }
    if (!(await checkWriteLimit(request))) {
      return Response.json({ error: "Rate limit exceeded" }, { status: 429 });
    }
    await revokePlaylist(id, request);
    return Response.json({ revoked: true });
  } catch (error) {
    if (error instanceof PlaylistError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[Sonic] Failed to revoke playlist:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
