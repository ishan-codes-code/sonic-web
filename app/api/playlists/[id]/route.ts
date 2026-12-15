import {
  checkWriteLimit,
  getPublicPlaylist,
  isValidPlaylistId,
  PlaylistError,
  readRequestBodyWithLimit,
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
      return Response.json(
        { error: "Playlist not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
    const playlist = await getPublicPlaylist(id);
    return Response.json(playlist, {
      headers: {
        "Cache-Control": "public, s-maxage=60",
      },
    });
  } catch (error) {
    if (error instanceof PlaylistError) {
      const response = Response.json(
        { error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
      return response;
    }
    console.error("[Sonic] Failed to read playlist:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function PUT(
  request: Request,
  { params }: RouteProps,
): Promise<Response> {
  try {
    const { id } = await params;
    if (!isValidPlaylistId(id)) {
      return Response.json(
        { error: "Playlist not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (!(await checkWriteLimit(request))) {
      return Response.json(
        { error: "Rate limit exceeded" },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
    }
    const bodyText = await readRequestBodyWithLimit(request);
    const result = await replacePlaylist(id, request, bodyText);
    return Response.json({ updated: true, revived: result === "revived" });
  } catch (error) {
    if (error instanceof PlaylistError) {
      return Response.json(
        { error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    console.error("[Sonic] Failed to update playlist:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: RouteProps,
): Promise<Response> {
  try {
    const { id } = await params;
    if (!isValidPlaylistId(id)) {
      return Response.json(
        { error: "Playlist not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (!(await checkWriteLimit(request))) {
      return Response.json(
        { error: "Rate limit exceeded" },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
    }
    await revokePlaylist(id, request);
    return Response.json({ revoked: true });
  } catch (error) {
    if (error instanceof PlaylistError) {
      return Response.json(
        { error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    console.error("[Sonic] Failed to revoke playlist:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
