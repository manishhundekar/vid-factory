import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  CharacterProfile,
  CharacterProfileSchema,
  DEFAULT_CHARACTERS,
} from "@/lib/creativeCatalog";
import { readLocalJson, writeLocalJson } from "@/lib/localRender";
import { getJsonFromR2, isR2Configured, putJsonToR2 } from "@/lib/r2";

export const dynamic = "force-dynamic";

const CHARACTERS_KEY = "config/characters.json";
const CharacterListSchema = z.array(CharacterProfileSchema).max(30);

export async function GET() {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  if (!isR2Configured()) {
    const localSaved = await readLocalJson<CharacterProfile[]>(CHARACTERS_KEY);
    const parsed = localSaved ? CharacterListSchema.safeParse(localSaved) : null;
    const characters =
      parsed && parsed.success && parsed.data.length > 0
        ? parsed.data
        : DEFAULT_CHARACTERS;
    return NextResponse.json(
      {
        characters,
        persistedInR2: false,
        persistedLocally: Boolean(parsed && parsed.success),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const saved = await getJsonFromR2<CharacterProfile[]>(CHARACTERS_KEY);
  const parsed = saved ? CharacterListSchema.safeParse(saved) : null;
  const characters =
    parsed && parsed.success && parsed.data.length > 0
      ? parsed.data
      : DEFAULT_CHARACTERS;

  return NextResponse.json(
    {
      characters,
      persistedInR2: Boolean(parsed && parsed.success),
      persistedLocally: false,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function PUT(req: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const characters = CharacterListSchema.parse(body.characters ?? body);

    if (!isR2Configured()) {
      await writeLocalJson(CHARACTERS_KEY, characters);
      return NextResponse.json({
        characters,
        persistedInR2: false,
        persistedLocally: true,
      });
    }

    await putJsonToR2(CHARACTERS_KEY, characters);
    return NextResponse.json({
      characters,
      persistedInR2: true,
      persistedLocally: false,
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Invalid character payload";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
