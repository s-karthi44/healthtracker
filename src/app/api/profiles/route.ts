import { NextResponse } from "next/server";
import {
  createProfilePg,
  deleteProfilePg,
  listProfilesPg,
  updateProfilePg,
} from "@/lib/fitnessOsPgRepo";

export async function GET() {
  try {
    return NextResponse.json({ profiles: await listProfilesPg() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load profiles" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const profile = await createProfilePg(body);
    return NextResponse.json({ profile }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create profile" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      id?: string;
      name?: string;
      avatar_emoji?: string;
      accent_color?: string;
      affirmation_quote?: string;
    };
    if (!body.id) return NextResponse.json({ error: "Profile id is required." }, { status: 400 });
    const profile = await updateProfilePg(body.id, body);
    return NextResponse.json({ profile });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update profile" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id query param is required." }, { status: 400 });
    await deleteProfilePg(id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete profile" },
      { status: 400 }
    );
  }
}
