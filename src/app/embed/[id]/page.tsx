"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import CharacterStage, {
  BotState,
  BotExpression,
} from "@/components/three/CharacterStage";
import { Send } from "lucide-react";

interface BotConfig {
  id: string;
  name: string;
  modelUrl: string | null;
  primaryColor: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function EmbedWidgetContent() {
  const params = useParams<{ id: string }>();
  const chatbotId = params.id;

  const [bot, setBot] = useState<BotConfig | null>(null);
  const [botState, setBotState] = useState<BotState>("idle");
  const [expression, setExpression] = useState<BotExpression>("neutral");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!chatbotId) return;
    fetch(`/api/chatbots/${chatbotId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.chatbot) setBot(data.chatbot);
      })
      .catch(() => {});
  }, [chatbotId]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || sending || !chatbotId) return;

    const text = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setSending(true);
    setBotState("thinking");

    try {
      const res = await fetch(`/api/chatbots/${chatbotId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, conversationId }),
      });
      const data = await res.json();
      if (res.ok) {
        setConversationId(data.conversationId);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.reply },
        ]);
        if (data.expression) setExpression(data.expression as BotExpression);
        setBotState("talking");
        setTimeout(() => setBotState("idle"), 1800);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.error ?? "Error" },
        ]);
        setBotState("idle");
      }
    } catch {
      setBotState("idle");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="h-screen w-screen bg-slate-950 text-slate-100 flex flex-col overflow-hidden">
      <div className="h-1/2 w-full">
        <CharacterStage
          modelUrl={bot?.modelUrl ?? null}
          botState={botState}
          expression={expression}
          primaryColor={bot?.primaryColor ?? "#6366f1"}
        />
      </div>

      <div className="h-1/2 flex flex-col border-t border-slate-800 bg-slate-900/80 p-3">
        <div className="text-xs font-semibold text-slate-300 pb-2 border-b border-slate-800">
          {bot?.name ?? "3D AI Assistant"}
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 py-2">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`rounded-xl px-3 py-2 text-xs max-w-[85%] ${
                m.role === "user"
                  ? "ml-auto bg-indigo-600 text-white"
                  : "bg-slate-800 text-slate-100"
              }`}
            >
              {m.content}
            </div>
          ))}
        </div>

        <form onSubmit={handleSend} className="flex items-center gap-2 pt-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask me anything..."
            className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending}
            className="rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 p-2 text-white"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}

export default function EmbedWidgetPage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen w-screen bg-slate-950 text-slate-400 flex items-center justify-center text-xs">
          Loading 3D Chatbot...
        </div>
      }
    >
      <EmbedWidgetContent />
    </Suspense>
  );
}
