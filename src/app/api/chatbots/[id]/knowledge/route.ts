import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { decryptApiKey } from "@/lib/crypto";
import { chunkText, generateOpenAIEmbedding } from "@/lib/rag";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const documents = await prisma.knowledgeDocument.findMany({
      where: { chatbotId: id },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { chunks: true } } },
    });
    return NextResponse.json({ documents });
  } catch (error) {
    console.error("GET /knowledge error:", error);
    return NextResponse.json(
      { error: "Failed to fetch knowledge documents." },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: chatbotId } = await context.params;
    const { title, content, sourceType = "text" } = await req.json();

    if (!title || !content) {
      return NextResponse.json(
        { error: "Both title and content are required." },
        { status: 400 }
      );
    }

    const chatbot = await prisma.chatbot.findUnique({
      where: { id: chatbotId },
      select: { id: true, llmProvider: true, encryptedApiKey: true },
    });

    if (!chatbot) {
      return NextResponse.json({ error: "Chatbot not found." }, { status: 404 });
    }

    const chunks = chunkText(content);
    const doc = await prisma.knowledgeDocument.create({
      data: {
        chatbotId,
        title,
        sourceType,
        status: "indexed",
      },
    });

    let openAiKey: string | null = null;
    if (chatbot.llmProvider === "openai" && chatbot.encryptedApiKey) {
      try {
        openAiKey = decryptApiKey(chatbot.encryptedApiKey);
      } catch {
        openAiKey = null;
      }
    }

    for (const chunkContent of chunks) {
      const created = await prisma.documentChunk.create({
        data: {
          documentId: doc.id,
          chatbotId,
          content: chunkContent,
        },
      });

      if (openAiKey) {
        const embedding = await generateOpenAIEmbedding(chunkContent, openAiKey);
        if (embedding) {
          const vectorLiteral = `[${embedding.join(",")}]`;
          await prisma.$executeRawUnsafe(
            `UPDATE "DocumentChunk" SET embedding = $1::vector WHERE id = $2`,
            vectorLiteral,
            created.id
          );
        }
      }
    }

    return NextResponse.json(
      { document: doc, chunksIndexed: chunks.length },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /knowledge error:", error);
    return NextResponse.json(
      { error: "Failed to index knowledge document." },
      { status: 500 }
    );
  }
}
