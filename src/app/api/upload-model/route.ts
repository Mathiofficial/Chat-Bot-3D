import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
    }

    const ext = path.extname(file.name).toLowerCase();
    if (ext !== ".glb" && ext !== ".gltf") {
      return NextResponse.json(
        {
          error:
            "Only .glb or .gltf files are supported in Three.js. Please export your .blend file as .glb from Blender.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File exceeds 50 MB limit." },
        { status: 400 }
      );
    }

    const safeBase = path
      .basename(file.name, ext)
      .replace(/[^a-zA-Z0-9_-]/g, "_");
    const filename = `${safeBase}-${Date.now()}${ext}`;

    const modelsDir = path.join(process.cwd(), "public", "models");
    await mkdir(modelsDir, { recursive: true });

    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(path.join(modelsDir, filename), buffer);

    return NextResponse.json({
      url: `/models/${filename}`,
      filename,
    });
  } catch (error) {
    console.error("POST /api/upload-model error:", error);
    return NextResponse.json(
      { error: "Failed to upload 3D model." },
      { status: 500 }
    );
  }
}
