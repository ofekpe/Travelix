import { NextRequest, NextResponse } from "next/server";
import { runTravelAgent } from "@/lib/agent/travelAgent";

interface ClientMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatRequestBody {
  messages?: ClientMessage[];
}

export async function POST(req: NextRequest) {
  let body: ChatRequestBody = {};

  try {
    body = (await req.json()) as ChatRequestBody;
  } catch {
    // ignore, we'll validate below
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) {
    return NextResponse.json(
      {
        error: "EMPTY_CONVERSATION",
        message: "Request body must include a non-empty `messages` array."
      },
      { status: 400 }
    );
  }

  const agentMessages = messages.map((m) => ({
    role: m.role,
    content: m.content
  }));

  const result = await runTravelAgent(agentMessages);

  return NextResponse.json(
    {
      ok: true,
      reply: result.reply,
      planSteps: result.planSteps,
      toolCalls: result.toolCalls
    },
    { status: 200 }
  );
}

