import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { decryptApiKey } from "@/lib/crypto";
import { generateOpenAIEmbedding } from "@/lib/rag";

async function callLLM(params: {
  provider: string;
  model: string;
  apiKey: string | null;
  systemPrompt: string;
  userMessage: string;
}): Promise<string> {
  const { provider, model, apiKey, systemPrompt, userMessage } = params;

  if (provider === "ollama") {
    const baseUrl = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Ollama error: ${res.status}`);
    const data = await res.json();
    return data.message?.content ?? "No response from Ollama.";
  }

  if (!apiKey) {
    throw new Error(`No API key configured for provider "${provider}".`);
  }

  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI error: ${res.status}`);
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? "";
  }

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic error: ${res.status}`);
    const data = await res.json();
    return data.content?.[0]?.text ?? "";
  }

  if (provider === "gemini") {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userMessage }] }],
        }),
      }
    );
    if (!res.ok) throw new Error(`Gemini error: ${res.status}`);
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  }

  throw new Error(`Unsupported LLM provider: ${provider}`);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: chatbotId } = await context.params;
    const { message, conversationId, visitorId } = await req.json();

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "Message is required." },
        { status: 400 }
      );
    }

    const chatbot = await prisma.chatbot.findUnique({
      where: { id: chatbotId },
    });

    if (!chatbot) {
      return NextResponse.json({ error: "Chatbot not found." }, { status: 404 });
    }

    let apiKey: string | null = null;
    if (chatbot.encryptedApiKey) {
      try {
        apiKey = decryptApiKey(chatbot.encryptedApiKey);
      } catch {
        apiKey = null;
      }
    }

    // Retrieve RAG context
    let contextSnippets: string[] = [];
    if (chatbot.llmProvider === "openai" && apiKey) {
      const queryEmbedding = await generateOpenAIEmbedding(message, apiKey);
      if (queryEmbedding) {
        const vectorLiteral = `[${queryEmbedding.join(",")}]`;
        const rows = await prisma.$queryRawUnsafe<{ content: string }[]>(
          `SELECT content FROM "DocumentChunk" WHERE "chatbotId" = $1 AND embedding IS NOT NULL ORDER BY embedding <=> $2::vector LIMIT 3`,
          chatbotId,
          vectorLiteral
        );
        contextSnippets = rows.map((r) => r.content);
      }
    }

    if (contextSnippets.length === 0) {
      const fallbackChunks = await prisma.documentChunk.findMany({
        where: { chatbotId },
        take: 3,
        orderBy: { createdAt: "desc" },
        select: { content: true },
      });
      contextSnippets = fallbackChunks.map((c) => c.content);
    }

    const fullSystemPrompt = [
      chatbot.systemPrompt,
      `Personality: ${chatbot.personality}.`,
      contextSnippets.length > 0
        ? `Use the following knowledge base context when relevant:\n\n${contextSnippets.join("\n---\n")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const reply = await callLLM({
      provider: chatbot.llmProvider,
      model: chatbot.llmModel,
      apiKey,
      systemPrompt: fullSystemPrompt,
      userMessage: message,
    });

    // Persist conversation & messages
    const convo = conversationId
      ? await prisma.conversation.findUnique({ where: { id: conversationId } })
      : null;

    const activeConvo =
      convo ??
      (await prisma.conversation.create({
        data: { chatbotId, visitorId: visitorId ?? null },
      }));

    await prisma.message.createMany({
      data: [
        { conversationId: activeConvo.id, role: "user", content: message },
        { conversationId: activeConvo.id, role: "assistant", content: reply },
      ],
    });

    return NextResponse.json({
      reply,
      conversationId: activeConvo.id,
      expression: "happy",
    });
  } catch (error) {
    console.error("POST /chat error:", error);
    const msg =
      error instanceof Error ? error.message : "Failed to generate reply.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
