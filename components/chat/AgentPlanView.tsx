"use client";

import { useState } from "react";
import { PlanStep } from "@/lib/chat-types";

interface AgentPlanViewProps {
  steps: PlanStep[];
}

export function AgentPlanView({ steps }: AgentPlanViewProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 p-3 text-left"
        aria-expanded={open}
      >
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Agent Plan
          </h2>
          {steps.length > 0 && (
            <span className="rounded-full bg-slate-700 px-2 text-[10px] font-semibold text-slate-300">
              {steps.length} step{steps.length !== 1 ? "s" : ""}
            </span>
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
          {steps.length === 0 && (
            <p className="text-xs text-slate-500">
              When you ask a question, Travelix will outline its reasoning steps
              here.
            </p>
          )}
          {steps.map((step) => (
            <div key={step.id} className="flex items-start gap-2">
              <div
                className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                  step.status === "done"
                    ? "bg-emerald-400"
                    : step.status === "in_progress"
                    ? "bg-sky-400"
                    : "bg-slate-600"
                }`}
              />
              <div>
                <p className="text-xs font-medium text-slate-200">
                  {step.label}
                </p>
                {step.detail && (
                  <p className="text-[11px] text-slate-400">{step.detail}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
