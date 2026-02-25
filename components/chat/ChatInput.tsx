"use client";

import { useState, FormEvent } from "react";

interface ChatInputProps {
  onSend: (text: string) => Promise<void> | void;
  disabled?: boolean;
}

export function ChatInput({ onSend, disabled }: ChatInputProps) {
  const [value, setValue] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    setValue("");
    await onSend(trimmed);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-end gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3"
    >
      <textarea
        className="h-12 max-h-32 flex-1 resize-none bg-transparent text-sm text-slate-50 placeholder:text-slate-500 focus:outline-none"
        placeholder="Ask Travelix to plan or optimize your next trip..."
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={disabled}
      />
      <button
        type="submit"
        disabled={disabled}
        className="inline-flex min-w-[4.5rem] items-center justify-center rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 shadow hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {disabled ? "Sending…" : "Send"}
      </button>
    </form>
  );
}

