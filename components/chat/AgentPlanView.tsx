import { PlanStep } from "@/lib/chat-types";

interface AgentPlanViewProps {
  steps: PlanStep[];
}

export function AgentPlanView({ steps }: AgentPlanViewProps) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        Agent Plan
      </h2>
      <div className="mt-2 space-y-2">
        {steps.length === 0 && (
          <p className="text-xs text-slate-500">
            When you ask a question, Travelix will outline its reasoning steps
            here.
          </p>
        )}
        {steps.map((step) => (
          <div key={step.id} className="flex items-start gap-2">
            <div
              className={`mt-1 h-2 w-2 rounded-full ${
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
    </div>
  );
}

