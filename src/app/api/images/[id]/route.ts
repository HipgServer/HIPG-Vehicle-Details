import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { ImageRecord } from "@/models/ImageRecord";
import { getImageStream } from "@/lib/google-drive";
import { getAdminSession } from "@/lib/auth";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectDB();
    const { id } = await context.params;
    const image = await ImageRecord.findById(id).lean();
    if (!image) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    const { buffer } = await getImageStream(
      image.googleDriveFileId,
      image.storageProvider || "GOOGLE_DRIVE"
    );

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": image.mimeType || "image/jpeg",
        "Content-Disposition": `inline; filename="${image.fileName}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    console.error("GET /api/images/[id] error:", err);
    return NextResponse.json({ error: "Failed to retrieve image" }, { status: 500 });
  }
}

