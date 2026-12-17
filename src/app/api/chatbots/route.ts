import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { encryptApiKey } from "@/lib/crypto";

// GET /api/chatbots?userId=...
export async function GET(req: NextRequest) {
  try {
    const userId = req.nextUrl.searchParams.get("userId") ?? "demo-user";
    const chatbots = await prisma.chatbot.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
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
        createdAt: true,
        updatedAt: true,
      },
    });
    return NextResponse.json({ chatbots });
  } catch (error) {
    console.error("GET /api/chatbots error:", error);
    return NextResponse.json(
      { error: "Database unavailable. Check DATABASE_URL in .env." },
      { status: 503 }
    );
  }
}

// POST /api/chatbots
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userId = "demo-user",
      name,
      description,
      systemPrompt,
      personality,
      llmProvider,
      llmModel,
      apiKey,
      modelUrl,
      primaryColor,
      voiceId,
    } = body;

    if (!name || typeof name !== "string") {
      return NextResponse.json(
        { error: "Chatbot name is required." },
        { status: 400 }
      );
    }

    // Ensure demo user exists if using demo-user
    await prisma.user.upsert({
      where: { id: userId },
      update: {},
      create: {
        id: userId,
        email: `${userId}@example.com`,
        name: "Studio Creator",
        passwordHash: "demo-hash",
      },
    });

    const encryptedApiKey =
      apiKey && typeof apiKey === "string" && apiKey.trim().length > 0
        ? encryptApiKey(apiKey.trim())
        : null;

    const chatbot = await prisma.chatbot.create({
      data: {
        userId,
        name: name.trim(),
        description: description ?? null,
        systemPrompt:
          systemPrompt ?? "You are a helpful 3D AI assistant.",
        personality: personality ?? "friendly",
        llmProvider: llmProvider ?? "openai",
        llmModel: llmModel ?? "gpt-4o-mini",
        encryptedApiKey,
        modelUrl: modelUrl ?? null,
        primaryColor: primaryColor ?? "#6366f1",
        voiceId: voiceId ?? null,
      },
    });

    return NextResponse.json({ chatbot }, { status: 201 });
  } catch (error) {
    console.error("POST /api/chatbots error:", error);
    return NextResponse.json(
      { error: "Failed to create chatbot." },
      { status: 500 }
    );
  }
}
