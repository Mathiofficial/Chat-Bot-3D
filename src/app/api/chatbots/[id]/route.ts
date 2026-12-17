import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { encryptApiKey } from "@/lib/crypto";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const chatbot = await prisma.chatbot.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        description: true,
        systemPrompt: true,
        personality: true,
        llmProvider: true,
        llmModel: true,
        modelUrl: true,
        primaryColor: true,
        voiceId: true,
        isPublished: true,
        allowedDomains: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!chatbot) {
      return NextResponse.json({ error: "Chatbot not found." }, { status: 404 });
    }
    return NextResponse.json({ chatbot });
  } catch (error) {
    console.error("GET /api/chatbots/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch chatbot." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    const data: Record<string, unknown> = {};
    const fields = [
      "name",
      "description",
      "systemPrompt",
      "personality",
      "llmProvider",
      "llmModel",
      "modelUrl",
      "primaryColor",
      "voiceId",
      "isPublished",
      "allowedDomains",
    ];

    for (const field of fields) {
      if (body[field] !== undefined) {
        data[field] = body[field];
      }
    }

    if (
      typeof body.apiKey === "string" &&
      body.apiKey.trim().length > 0
    ) {
      data.encryptedApiKey = encryptApiKey(body.apiKey.trim());
    }

    const chatbot = await prisma.chatbot.update({
      where: { id },
      data,
    });

    return NextResponse.json({ chatbot });
  } catch (error) {
    console.error("PATCH /api/chatbots/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update chatbot." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.chatbot.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/chatbots/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete chatbot." },
      { status: 500 }
    );
  }
}
