"use client";

import { useState } from "react";
import { ToolCall } from "@/lib/chat-types";

interface ToolTraceViewProps {
  tools: ToolCall[];
}

export function ToolTraceView({ tools }: ToolTraceViewProps) {
  const [open, setOpen] = useState(false);

  const successCount = tools.filter((t) => t.status === "success").length;
  const errorCount = tools.filter((t) => t.status === "error").length;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 p-3 text-left"
        aria-expanded={open}
      >
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Tool Calls
          </h2>
          {tools.length > 0 && (
            <div className="flex items-center gap-1">
              {successCount > 0 && (
                <span className="rounded-full bg-emerald-500/10 px-2 text-[10px] font-semibold text-emerald-300">
                  {successCount} ok
                </span>
              )}
              {errorCount > 0 && (
                <span className="rounded-full bg-rose-500/10 px-2 text-[10px] font-semibold text-rose-300">
                  {errorCount} err
                </span>
              )}
            </div>
          )}
        </div>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`shrink-0 text-slate-500 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div className="border-t border-slate-800 px-3 pb-3 pt-2 space-y-2">
          {tools.length === 0 && (
            <p className="text-xs text-slate-500">
              As the agent works, you&apos;ll see calls to weather and flight
              tools here.
            </p>
          )}
          {tools.map((tool) => {
            const isWeather = tool.name.toLowerCase().includes("weather");
            const isFlights = tool.name.toLowerCase().includes("flight");
            return (
              <div key={tool.id} className="rounded-md bg-slate-950/40 p-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isWeather && (
                      <span className="text-slate-400" aria-hidden>
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>
                      </span>
                    )}
                    {isFlights && (
                      <span className="text-slate-400" aria-hidden>
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>
                      </span>
                    )}
                    <p className="text-xs font-medium text-slate-200">
                      {tool.name}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 text-[10px] font-semibold ${
                      tool.status === "success"
                        ? "bg-emerald-500/10 text-emerald-300"
                        : tool.status === "error"
                        ? "bg-rose-500/10 text-rose-300"
                        : "bg-slate-500/10 text-slate-300"
                    }`}
                  >
                    {tool.status}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {tool.inputSummary}
                </p>
                {tool.outputSummary && (
                  <p className="mt-1 text-[11px] text-slate-300">
                    {tool.outputSummary}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
