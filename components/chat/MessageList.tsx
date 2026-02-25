"use client";

import { useEffect, useRef } from "react";
import { Message } from "@/lib/chat-types";

interface MessageListProps {
  messages: Message[];
  isLoading?: boolean;
}

export function MessageList({ messages, isLoading }: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth"
    });
  }, [messages.length, isLoading]);

  if (messages.length === 0 && !isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-slate-400">
        Start by telling Travelix where you want to go and what kind of trip
        you&apos;re dreaming about.
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      className="flex h-full flex-col gap-3 overflow-y-auto pr-1 text-sm"
    >
      {messages.map((m) => (
        <div
          key={m.id}
          className={`flex ${
            m.role === "user" ? "justify-end" : "justify-start"
          }`}
        >
          <div
            className={`max-w-[80%] rounded-2xl px-3 py-2 shadow-sm ${
              m.role === "user"
                ? "bg-sky-500 text-slate-950"
                : "bg-slate-800 text-slate-50"
            }`}
          >
            {m.content}
          </div>
        </div>
      ))}
      {isLoading && (
        <div className="flex justify-start">
          <div className="flex max-w-[80%] items-center gap-2 rounded-2xl bg-slate-800 px-3 py-2 text-slate-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" />
            <span className="text-xs">Travelix is thinking…</span>
          </div>
        </div>
      )}
    </div>
  );
}

