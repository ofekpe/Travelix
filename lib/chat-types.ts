export type Role = "user" | "assistant" | "system";

export interface Message {
  id: string;
  role: Role;
  content: string;
  createdAt: Date;
}

export interface PlanStep {
  id: string;
  label: string;
  status: "pending" | "in_progress" | "done";
  detail?: string;
}

export interface ToolCall {
  id: string;
  name: string;
  inputSummary: string;
  status: "pending" | "success" | "error";
  outputSummary?: string;
}

