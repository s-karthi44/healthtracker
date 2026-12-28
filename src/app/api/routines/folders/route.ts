import { NextResponse } from "next/server";
import { createFolder, deleteFolder, renameFolder } from "@/lib/repositories";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { name?: string };
    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Folder name is required." }, { status: 400 });
    }
    const folder = createFolder(body.name);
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
    if (!body.id || !body.name?.trim()) {
      return NextResponse.json({ error: "id and name are required." }, { status: 400 });
    }
    const folder = renameFolder(body.id, body.name);
    if (!folder) {
      return NextResponse.json({ error: "Folder not found." }, { status: 404 });
    }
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
  if (!id) {
    return NextResponse.json({ error: "id query param is required." }, { status: 400 });
  }
  const ok = deleteFolder(id);
  if (!ok) {
    return NextResponse.json({ error: "Folder not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
