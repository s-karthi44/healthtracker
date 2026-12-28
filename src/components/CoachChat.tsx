"use client";

import { useState } from "react";
import { Bot, Send, Sparkles } from "lucide-react";
import type { CoachInsight, CoachMessage, ReadinessSummary } from "@/lib/types";

const QUICK_PROMPTS = [
  "How is my recovery and readiness today?",
  "How is my sleep affecting my workouts?",
  "Summarize my weekly training volume and PRs.",
  "How are my hydration and daily habits looking?",
];

export function CoachChat({
  initialMessages,
  initialInsights,
  readiness,
  geminiConfigured,
}: {
  initialMessages: CoachMessage[];
  initialInsights: CoachInsight[];
  readiness: ReadinessSummary;
  geminiConfigured: boolean;
}) {
  const [messages, setMessages] = useState<CoachMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setInput("");
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      if (res.ok) {
        const data = await res.json();
        setMessages((prev) => [...prev, data.userMessage, data.assistantMessage]);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Bot className="h-6 w-6 text-emerald-400" /> Ask Coach
          </h1>
          <p className="text-sm text-slate-400">
            Grounded insights from your SQLite workouts, sleep logs &amp; vitals
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs text-slate-200">
            Readiness: <strong className="text-emerald-300">{readiness.score}/100 ({readiness.label})</strong>
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium border ${
              geminiConfigured
                ? "bg-cyan-500/15 border-cyan-500/30 text-cyan-300"
                : "bg-slate-800 border-slate-700 text-slate-300"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {geminiConfigured ? "Gemini AI Active" : "Local Coach Mode"}
          </span>
        </div>
      </div>

      {/* Proactive Insights */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {initialInsights.map((ins) => (
          <div key={ins.id} className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-1">
            <div className="text-sm font-semibold text-white">{ins.title}</div>
            <div className="text-xs text-slate-400 leading-relaxed">{ins.detail}</div>
          </div>
        ))}
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => sendMessage(q)}
            className="rounded-xl bg-slate-800/80 hover:bg-slate-700 px-3 py-1.5 text-xs text-slate-200 transition-colors"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-4">
        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
          {messages.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Ask a question about your recovery, sleep, PR progress, or training load.
            </p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl p-3.5 text-sm whitespace-pre-wrap ${
                  m.role === "user"
                    ? "ml-auto max-w-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-50"
                    : "mr-auto max-w-2xl bg-slate-900 border border-slate-800 text-slate-200"
                }`}
              >
                <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  {m.role === "user" ? "You" : `PulseLift Coach (${m.mode})`}
                </div>
                {m.content}
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex gap-2 pt-2 border-t border-slate-800"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about sleep, HRV, volume, or today's workout..."
            className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
          />
          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2.5 text-sm"
          >
            <Send className="h-4 w-4" />
            {sending ? "..." : "Ask"}
          </button>
        </form>
      </div>
    </div>
  );
}
