"use client";

import { useState } from "react";
import { ChatInput } from "./ChatInput";
import { MessageList } from "./MessageList";
import { AgentPlanView } from "./AgentPlanView";
import { ToolTraceView } from "./ToolTraceView";
import type { Message, PlanStep, ToolCall } from "@/lib/chat-types";

export function ChatShell() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [planSteps, setPlanSteps] = useState<PlanStep[]>([]);
  const [toolCalls, setToolCalls] = useState<ToolCall[]>([]);
  const [isSending, setIsSending] = useState(false);

  async function handleSend(text: string) {
    setIsSending(true);

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      createdAt: new Date()
    };

    setMessages((prev) => [...prev, userMessage]);

    try {
      const conversation = [...messages, userMessage].map((m) => ({
        role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
        content: m.content
      }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: conversation })
      });

      const payload = (await res.json().catch(() => null)) as any;

      if (!res.ok) {
        const errorText =
          payload?.message ??
          payload?.error ??
          `Request failed with status ${res.status}`;
        throw new Error(String(errorText));
      }

      setPlanSteps(Array.isArray(payload?.planSteps) ? payload.planSteps : []);
      setToolCalls(Array.isArray(payload?.toolCalls) ? payload.toolCalls : []);

      const assistantMessage: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: String(payload?.reply ?? ""),
        createdAt: new Date()
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      const assistantMessage: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content:
          error instanceof Error
            ? `I ran into an error: ${error.message}`
            : "I ran into an unexpected error while sending your message.",
        createdAt: new Date()
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-5xl flex-col gap-4 px-4 py-6 md:px-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-50">
            Travelix
          </h1>
          <p className="text-xs text-slate-400">
            Agentic AI for planning and optimizing your trips.
          </p>
        </div>
        <span className="rounded-full border border-slate-800 bg-slate-900/60 px-3 py-1 text-[11px] text-slate-300">
          Live Agent &middot; Stage 5
        </span>
      </header>

      <div className="grid flex-1 gap-4 md:grid-cols-[minmax(0,_2.2fr)_minmax(0,_1fr)]">
        <section className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/60 p-3 md:p-4">
          <div className="mb-3 text-xs font-medium uppercase tracking-wide text-slate-400">
            Conversation
          </div>
          <div className="flex-1 overflow-hidden">
            <MessageList messages={messages} isLoading={isSending} />
          </div>
          <div className="mt-3">
            <ChatInput onSend={handleSend} disabled={isSending} />
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <AgentPlanView steps={planSteps} />
          <ToolTraceView tools={toolCalls} />
        </section>
      </div>
    </div>
  );
}

