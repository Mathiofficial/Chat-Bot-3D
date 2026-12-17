"use client";

import React, { useState } from "react";
import CharacterStage, {
  BotState,
  BotExpression,
} from "@/components/three/CharacterStage";
import {
  Bot,
  Sparkles,
  MessageSquare,
  Brain,
  Palette,
  Upload,
  Save,
  Sliders,
  Smile,
  BookOpen,
  Send,
  Volume2,
  VolumeX,
  Code2,
} from "lucide-react";

const COLORS = [
  { name: "Indigo", value: "#6366f1" },
  { name: "Emerald", value: "#10b981" },
  { name: "Rose", value: "#f43f5e" },
  { name: "Amber", value: "#f59e0b" },
  { name: "Cyan", value: "#06b6d4" },
];

const EXPRESSIONS: BotExpression[] = [
  "neutral",
  "happy",
  "excited",
  "sad",
  "crying",
  "angry",
  "confused",
  "sleepy",
  "surprised",
  "asleep",
];

const LLM_PROVIDERS = [
  { id: "openai", label: "OpenAI", defaultModel: "gpt-4o-mini" },
  { id: "anthropic", label: "Anthropic", defaultModel: "claude-3-5-sonnet-latest" },
  { id: "gemini", label: "Google Gemini", defaultModel: "gemini-2.5-flash" },
  { id: "ollama", label: "Ollama (Local)", defaultModel: "llama3.2" },
];

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<
    "3d" | "identity" | "train" | "playground" | "deploy"
  >("3d");
  const [botState, setBotState] = useState<BotState>("idle");
  const [expression, setExpression] = useState<BotExpression>("neutral");
  const [primaryColor, setPrimaryColor] = useState<string>("#6366f1");
  const [modelUrl, setModelUrl] = useState<string>("");

  // Saved chatbot ID (from POST /api/chatbots)
  const [chatbotId, setChatbotId] = useState<string | null>(null);

  // Chatbot configuration state
  const [name, setName] = useState("Robot07");
  const [personality, setPersonality] = useState("friendly");
  const [systemPrompt, setSystemPrompt] = useState(
    "You are Robot07, a helpful and expressive 3D AI assistant."
  );
  const [llmProvider, setLlmProvider] = useState("openai");
  const [llmModel, setLlmModel] = useState("gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");

  // Training state
  const [docTitle, setDocTitle] = useState("");
  const [docContent, setDocContent] = useState("");
  const [indexing, setIndexing] = useState(false);

  // Playground state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  function speakText(text: string) {
    if (!voiceEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
      setBotState("talking");
      setTimeout(() => setBotState("idle"), 1800);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.onstart = () => setBotState("talking");
    utterance.onend = () => setBotState("idle");
    utterance.onerror = () => setBotState("idle");
    window.speechSynthesis.speak(utterance);
  }

  async function handleModelUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatusMsg(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload-model", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error ?? "Upload failed.");
      } else {
        setModelUrl(data.url);
        setStatusMsg(`Loaded 3D model: ${data.filename}`);
      }
    } catch {
      setStatusMsg("Network error while uploading model.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveBot() {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/chatbots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          personality,
          systemPrompt,
          llmProvider,
          llmModel,
          apiKey,
          modelUrl: modelUrl || null,
          primaryColor,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error ?? "Could not save chatbot.");
      } else {
        setChatbotId(data.chatbot.id);
        setStatusMsg(`Saved "${data.chatbot.name}" (ID: ${data.chatbot.id})`);
      }
    } catch {
      setStatusMsg("Failed to reach /api/chatbots.");
    } finally {
      setSaving(false);
    }
  }

  async function handleIndexDocument() {
    if (!chatbotId) {
      setStatusMsg("Please save your chatbot first before training.");
      return;
    }
    if (!docTitle.trim() || !docContent.trim()) {
      setStatusMsg("Please enter both a document title and content.");
      return;
    }
    setIndexing(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}/knowledge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: docTitle.trim(),
          content: docContent.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error ?? "Failed to index document.");
      } else {
        setStatusMsg(`Indexed "${docTitle}" (${data.chunksIndexed} chunks).`);
        setDocTitle("");
        setDocContent("");
      }
    } catch {
      setStatusMsg("Network error while indexing document.");
    } finally {
      setIndexing(false);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim() || sending) return;
    if (!chatbotId) {
      setStatusMsg("Save your chatbot first to test it in the Playground.");
      return;
    }

    const userText = chatInput.trim();
    setChatInput("");
    setMessages((prev) => [...prev, { role: "user", content: userText }]);
    setSending(true);
    setBotState("thinking");

    try {
      const res = await fetch(`/api/chatbots/${chatbotId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userText,
          conversationId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: `Error: ${data.error ?? "Failed"}` },
        ]);
        setBotState("idle");
        setExpression("confused");
      } else {
        setConversationId(data.conversationId);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.reply },
        ]);
        if (data.expression) {
          setExpression(data.expression as BotExpression);
        }
        speakText(data.reply);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Network error reaching chat API." },
      ]);
      setBotState("idle");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Header */}
      <header className="border-b border-slate-800/80 bg-slate-900/50 backdrop-blur px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              3D AI Chatbot Studio
            </h1>
            <p className="text-xs text-slate-400">
              {chatbotId
                ? `Active Bot ID: ${chatbotId}`
                : "Phase 5: Interactive Playground & Voice"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setVoiceEnabled((v) => !v)}
            title="Toggle Voice Output"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-slate-300 hover:border-slate-700"
          >
            {voiceEnabled ? (
              <Volume2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-500" />
            )}
            Voice
          </button>

          <button
            onClick={handleSaveBot}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white transition"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Chatbot"}
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 max-w-7xl w-full mx-auto">
        {/* 3D Viewport */}
        <section className="lg:col-span-7 h-[520px] lg:h-[660px] relative">
          <CharacterStage
            modelUrl={modelUrl || null}
            botState={botState}
            expression={expression}
            primaryColor={primaryColor}
          />
          <div className="absolute bottom-4 left-4 rounded-lg bg-slate-900/80 backdrop-blur px-3 py-1.5 text-xs text-slate-300 border border-slate-800">
            State: <span className="text-emerald-400 font-medium">{botState}</span>{" "}
            · Expression:{" "}
            <span className="text-indigo-300 font-medium capitalize">
              {expression}
            </span>
          </div>
        </section>

        {/* Builder Panel */}
        <aside className="lg:col-span-5 flex flex-col gap-4">
          {/* Tabs */}
          <div className="grid grid-cols-5 gap-1 rounded-xl bg-slate-900/70 p-1.5 border border-slate-800">
            {(
              [
                { id: "3d", label: "3D", icon: Smile },
                { id: "identity", label: "AI", icon: Sliders },
                { id: "train", label: "Train", icon: BookOpen },
                { id: "playground", label: "Chat", icon: MessageSquare },
                { id: "deploy", label: "Deploy", icon: Code2 },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                  activeTab === id
                    ? "bg-indigo-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          {statusMsg && (
            <div className="rounded-xl bg-slate-900 border border-indigo-500/40 px-4 py-2.5 text-xs text-indigo-200">
              {statusMsg}
            </div>
          )}

          {activeTab === "3d" && (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-5">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-2">
                  <Upload className="h-4 w-4 text-indigo-400" />
                  Custom 3D Model (.glb / .gltf)
                </h2>
                <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-950/60 px-4 py-3 text-xs text-slate-300 hover:border-indigo-500 cursor-pointer transition">
                  <Upload className="h-4 w-4 text-indigo-400" />
                  {uploading ? "Uploading..." : "Upload Blender .glb"}
                  <input
                    type="file"
                    accept=".glb,.gltf"
                    onChange={handleModelUpload}
                    className="hidden"
                  />
                </label>
                {modelUrl && (
                  <button
                    onClick={() => setModelUrl("")}
                    className="mt-2 text-[11px] text-slate-400 hover:text-rose-400"
                  >
                    Reset to built-in 3D bot
                  </button>
                )}
              </div>

              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-400" />
                  Animation State
                </h2>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "idle", label: "Idle", icon: Bot },
                      { id: "talking", label: "Talking", icon: MessageSquare },
                      { id: "thinking", label: "Thinking", icon: Brain },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      onClick={() => setBotState(id)}
                      className={`flex flex-col items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium border transition ${
                        botState === id
                          ? "bg-indigo-600/20 border-indigo-500 text-indigo-300"
                          : "bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Expressions (Robot07 Pack)
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {EXPRESSIONS.map((exp) => (
                    <button
                      key={exp}
                      onClick={() => setExpression(exp)}
                      className={`rounded-lg px-2 py-1.5 text-[11px] font-medium capitalize border transition ${
                        expression === exp
                          ? "bg-indigo-600/25 border-indigo-500 text-indigo-200"
                          : "bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      {exp}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-2">
                  <Palette className="h-4 w-4 text-indigo-400" />
                  Accent Color
                </h2>
                <div className="flex items-center gap-2.5">
                  {COLORS.map((c) => (
                    <button
                      key={c.value}
                      onClick={() => setPrimaryColor(c.value)}
                      title={c.name}
                      className={`h-7 w-7 rounded-full border-2 transition ${
                        primaryColor === c.value
                          ? "border-white scale-110"
                          : "border-transparent opacity-75 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "identity" && (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Chatbot Name
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Personality
                </label>
                <select
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="friendly">Friendly & Helpful</option>
                  <option value="professional">Professional & Concise</option>
                  <option value="playful">Playful & Expressive</option>
                  <option value="technical">Technical Expert</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  System Prompt
                </label>
                <textarea
                  rows={3}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    LLM Provider
                  </label>
                  <select
                    value={llmProvider}
                    onChange={(e) => {
                      const next = e.target.value;
                      setLlmProvider(next);
                      const found = LLM_PROVIDERS.find((p) => p.id === next);
                      if (found) setLlmModel(found.defaultModel);
                    }}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                  >
                    {LLM_PROVIDERS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Model
                  </label>
                  <input
                    value={llmModel}
                    onChange={(e) => setLlmModel(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Your LLM API Key (Encrypted at rest)
                </label>
                <input
                  type="password"
                  placeholder="sk-... (optional for Ollama)"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {activeTab === "train" && (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
              <p className="text-xs text-slate-400">
                Add knowledge base text for your chatbot. It will be chunked and
                indexed for RAG retrieval.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Document Title
                </label>
                <input
                  placeholder="e.g., Product FAQ"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Training Content
                </label>
                <textarea
                  rows={6}
                  placeholder="Paste documentation, FAQs, or custom instructions..."
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                onClick={handleIndexDocument}
                disabled={indexing}
                className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 py-2.5 text-xs font-semibold text-white transition"
              >
                {indexing ? "Indexing..." : "Index Knowledge Document"}
              </button>
            </div>
          )}

          {activeTab === "playground" && (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-4 flex flex-col h-[520px]">
              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {messages.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center mt-12">
                    Say hello to {name}! Save your bot first if you haven&apos;t
                    already.
                  </p>
                ) : (
                  messages.map((m, i) => (
                    <div
                      key={i}
                      className={`rounded-xl px-3.5 py-2.5 text-xs max-w-[85%] ${
                        m.role === "user"
                          ? "ml-auto bg-indigo-600 text-white"
                          : "bg-slate-800 text-slate-100"
                      }`}
                    >
                      {m.content}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleSendMessage}
                className="mt-3 flex items-center gap-2 border-t border-slate-800 pt-3"
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Message ${name}...`}
                  className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 p-2 text-white transition"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}

          {activeTab === "deploy" && (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-5 space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Code2 className="h-4 w-4 text-indigo-400" />
                Embed on Your Website
              </h2>
              {chatbotId ? (
                <>
                  <p className="text-xs text-slate-400">
                    Paste this iframe snippet into any HTML page to embed{" "}
                    <span className="text-slate-200 font-medium">{name}</span>:
                  </p>
                  <pre className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-[11px] text-indigo-300 overflow-x-auto">
{`<iframe
  src="${typeof window !== "undefined" ? window.location.origin : "https://your-domain.com"}/embed/${chatbotId}"
  width="380"
  height="560"
  style="border:none;border-radius:16px;position:fixed;bottom:20px;right:20px;z-index:9999;"
></iframe>`}
                  </pre>
                </>
              ) : (
                <p className="text-xs text-slate-400">
                  Save your chatbot first to generate its unique embed code.
                </p>
              )}
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
