import { NextResponse } from "next/server";
import { createFolder, deleteFolder, renameFolder } from "@/lib/repositories";
import { getPgPool, isPgEnabled } from "@/lib/pg";
import { createRoutineFolderPg } from "@/lib/pgPulseRepo";
import { resolveProfileIdFromRequest } from "@/lib/profileContext";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { name?: string };
    if (!body.name?.trim()) return NextResponse.json({ error: "Folder name is required." }, { status: 400 });
    const folder = isPgEnabled()
      ? await createRoutineFolderPg(resolveProfileIdFromRequest(req), body.name)
      : createFolder(body.name);
    return NextResponse.json({ folder }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create folder" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as { id?: string; name?: string };
    if (!body.id || !body.name?.trim()) return NextResponse.json({ error: "id and name are required." }, { status: 400 });
    if (isPgEnabled()) {
      const res = await getPgPool().query(
        "UPDATE routine_folders SET name = $1 WHERE id = $2 AND profile_id = $3 RETURNING *",
        [body.name.trim(), body.id, resolveProfileIdFromRequest(req)]
      );
      if (!res.rows[0]) return NextResponse.json({ error: "Folder not found." }, { status: 404 });
      return NextResponse.json({ folder: res.rows[0] });
    }
    const folder = renameFolder(body.id, body.name);
    if (!folder) return NextResponse.json({ error: "Folder not found." }, { status: 404 });
    return NextResponse.json({ folder });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to rename folder" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id query param is required." }, { status: 400 });
  if (isPgEnabled()) {
    const res = await getPgPool().query("DELETE FROM routine_folders WHERE id = $1 AND profile_id = $2", [
      id,
      resolveProfileIdFromRequest(req),
    ]);
    if ((res.rowCount ?? 0) === 0) return NextResponse.json({ error: "Folder not found." }, { status: 404 });
    return NextResponse.json({ deleted: true });
  }
  const ok = deleteFolder(id);
  if (!ok) return NextResponse.json({ error: "Folder not found." }, { status: 404 });
  return NextResponse.json({ deleted: true });
}
