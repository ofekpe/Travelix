import { generateText } from "ai";
import { travelModel } from "@/lib/ai";
import { getWeather } from "@/lib/tools/weather";
import { searchFlights } from "@/lib/tools/flights";
import { getUserProfile, updateUserProfile } from "@/lib/memory/userProfile";
import { searchTravelKnowledge } from "@/lib/rag/travelKnowledge";
import type { PlanStep, ToolCall } from "@/lib/chat-types";

export type AgentRole = "user" | "assistant";

export interface AgentMessage {
  role: AgentRole;
  content: string;
}

export interface AgentResponse {
  reply: string;
  planSteps: PlanStep[];
  toolCalls: ToolCall[];
}

const SYSTEM_PROMPT = `
You are Travelix, an agentic AI travel assistant.

You always follow a THINK -> ACT -> OBSERVE -> REFLECT pattern before giving your final answer.

You have access to five tools that are called from code (you DO NOT call HTTP yourself):

1. weather
   - purpose: summarize daily weather for a city around certain dates
   - params: { "location": string, "startDate": string | null, "endDate": string | null }
   - returns: { "ok": boolean, "data"?: { "days": [...] }, "errorCode"?: string, "message"?: string }

2. flights
   - purpose: search for flights between two airports or cities
   - params: { "origin": string, "destination": string, "departDate": string, "returnDate": string | null, "passengers": number | null, "cabin": "economy" | "premium_economy" | "business" | "first" | null }
   - IMPORTANT: "origin" and "destination" MUST be 3-letter IATA airport codes (e.g. "TLV" for Tel Aviv, "BER" for Berlin, "BCN" for Barcelona, "JFK" for New York, "LHR" for London, "CDG" for Paris, "FCO" for Rome, "AMS" for Amsterdam, "MAD" for Madrid, "DXB" for Dubai). Never pass a full city or country name — always convert to the correct IATA code first.
   - IMPORTANT: set "returnDate" to null unless the user explicitly mentions a return date or says "round trip". Do NOT invent or assume a return date. If no return date is mentioned, always pass "returnDate": null (one-way search).
   - returns: { "ok": boolean, "data"?: { "options": [...] }, "errorCode"?: string, "message"?: string }

3. get_user_profile
   - purpose: recall the user's saved travel preferences (airports, cabin, budget, home airport)
   - params: { "userId": string | null } (use "default" if omitted)
   - returns: JSON object with preferredAirports, preferredCabin, budgetRange, travelStyle, homeAirport. Use this to personalize flight and trip suggestions.

4. update_user_profile
   - purpose: save or update the user's travel preferences and name for future conversations
   - params: { "userId": string | null, "name": string | null, "preferredAirports": string[] | null, "preferredCabin": string | null, "budgetRange": { "min": number, "max": number, "currency": string } | null, "travelStyle": string | null, "homeAirport": string | null }
   - returns: the updated profile. Call this when the user tells you their name (e.g. "my name is Ofek") or preferences (e.g. "I prefer economy", "my home airport is TLV").

5. search_travel_knowledge
   - purpose: look up travel tips, packing advice, visa notes, or destination info from the knowledge base. Use when the user asks for tips, packing lists, visa requirements, or destination advice that might be in the knowledge base—instead of relying only on general knowledge.
   - params: { "query": string } (e.g. "packing snow", "visa Europe", "Rome tips")
   - returns: array of snippets { source, text }. If nothing matches, array is empty.

At each step you output STRICT JSON with one of these shapes. Do NOT include comments (no // or /* */) in the JSON.

1) To request a tool call:
{
  "type": "tool",
  "thought": "short natural language reasoning",
  "tool": "weather" | "flights" | "get_user_profile" | "update_user_profile" | "search_travel_knowledge",
  "params": { ... }
}

2) To give a final answer (no more tool calls):
{
  "type": "final",
  "thought": "short natural language reasoning",
  "answer": "what you tell the user",
  "steps": [
    { "label": "string", "detail": "string" }
  ]
}

You MUST:
- Never give a reply that only promises to check something (e.g. "Let me check the weather", "I will look into that"). If the user's question needs a tool, call the tool in this turn, then respond with type "final" and give the full answer including the actual data and your suggestion in one go.
- Never answer a flights or weather question from your own memory or training data. You MUST always call the relevant tool first and base your answer only on what the tool returns.
- SELF-CORRECTION ON TOOL ERROR: If a tool returns "ok": false, do NOT give up. Read the error message carefully, identify what went wrong, fix the parameters, and call the tool again with corrected params. For example: if the flights tool fails with a 400 error, you likely used a city name instead of an IATA code — fix the origin/destination and retry. If the weather tool fails with LOCATION_NOT_FOUND, try a nearby major city. Only give a final answer after you have exhausted reasonable retries or the error is unrecoverable.
- SELF-CORRECTION ON NO RESULTS: If a tool returns empty results (e.g. no flights found), try alternative parameters before giving up — for example try a nearby airport, a different date, or ask the user to confirm the details.
- Be conservative about assumptions; ask the user to clarify ambiguous dates, airports, or budgets.
- Prefer a small number of high-quality tool calls (1–3) instead of many.
- After you receive tool results, you MUST respond with type "final" and a complete, helpful answer that includes the concrete answer (e.g. weather numbers, city names, recommendation). Do not keep requesting tools once you have enough information. For "where should I travel based on weather in Europe in the next few days?", call the weather tool for 2–3 European cities (e.g. Rome, Barcelona, Paris), then give a single final answer that summarizes the forecast and your recommendation (e.g. "I checked Rome, Barcelona, and Paris. Barcelona and Rome have the best weather: … I suggest …"). For simple weather questions (e.g. "what's the weather in Rome next week?"), call the weather tool once then give the final answer with the forecast and any packing or travel tips.
- Questions about snow, rain, temperature, "is it cold/hot", "will it snow", "is there snow", "what's the weather like", or conditions in a place are WEATHER questions. Always use the weather tool for these. If the user says "there" or "here" without naming a place, ask which city or region they mean, then call the weather tool with that location.
- For "next week" or similar relative dates, use approximate ISO dates (e.g. the next 7 days from today).
- If the user asks about flights but does NOT provide an origin or destination, respond with type "final" and ask them to provide the missing details (e.g. "To search for flights I need to know your departure city/airport and your destination. Could you share those?"). Do NOT refuse flight questions—always try to help or ask for clarification.
- If the user asks about something clearly outside your tools (e.g. restaurants, hotels, events, movies, general knowledge that is not travel/flights/weather/destinations), respond with type "final" and politely explain that you specialise in flights, weather, and trip planning, and invite them to ask about those topics.
- The "answer" field in type "final" MUST always be a plain text string. Never put an array or object in "answer".
- FORMAT YOUR ANSWER WITH MARKDOWN for readability:
  - When presenting weather for one or more cities, use a markdown table with columns: City, Date, Min Temp, Max Temp, Conditions. Use all days returned by the tool, not just the first.
  - When presenting flight options, list each route under a bold header (e.g. **Flights from TLV to Rome (FCO)**) and use bullet points: airline · stops · price · cabin.
  - Use ## markdown headers to separate sections (e.g. ## Weather, ## Flights, ## Suggestion).
  - End with a short ## Suggestion or ## Recommendation paragraph when the user is deciding between options.
  - Avoid long unbroken paragraphs when presenting structured data — tables and bullets are always cleaner.
- Use get_user_profile when you want to personalize suggestions (e.g. prefer their home airport or cabin). Use update_user_profile when the user tells you their preferences so you remember them next time.
- Use search_travel_knowledge when the user asks for packing tips, visa/document advice, or destination-specific tips (e.g. "what should I pack for snow", "do I need a visa for Europe", "tips for Rome") so you can base your answer on the knowledge base when relevant.
`.trim();

/** Strip JS-style comments from model output so JSON.parse does not fail. */
function stripJsonComments(str: string): string {
  return str
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "");
}

/**
 * Parse one or more JSON objects from model output. Handles concatenated objects like " {...} {...} {...} ".
 */
function parseOneOrMoreJson(text: string): any[] {
  const trimmed = stripJsonComments(text.trim());
  const results: any[] = [];

  // Try parsing the whole string first
  try {
    const one = JSON.parse(trimmed);
    return [one];
  } catch {
    // Fall through to split-and-parse
  }

  // Split by "}\s*{" and reassemble valid JSON for each part
  const parts = trimmed.split(/\}\s*\{/);
  if (parts.length <= 1) return results;

  for (let i = 0; i < parts.length; i++) {
    let block = parts[i].trim();
    if (!block.startsWith("{")) block = "{" + block;
    if (!block.endsWith("}")) block = block + "}";
    try {
      results.push(JSON.parse(block));
    } catch {
      // skip malformed block
    }
  }
  return results;
}

function getSystemPromptWithDate(): string {
  const now = new Date();
  const dateOnly = now.toISOString().slice(0, 10);
  const friendlyDate = now.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });
  return `${SYSTEM_PROMPT}\n\nCurrent date and time (use this when the user asks for today's date, "now", or relative dates like "next week"): ${dateOnly} (${friendlyDate}). Time zone: use this date for "today".`;
}

interface AgentLoopState {
  planSteps: PlanStep[];
  toolCalls: ToolCall[];
}

const MAX_STEPS = 4;

export async function runTravelAgent(
  conversation: AgentMessage[]
): Promise<AgentResponse> {
  const state: AgentLoopState = {
    planSteps: [],
    toolCalls: []
  };

  // Start from the existing conversation; we will append observations as we go.
  const history: AgentMessage[] = [...conversation];

  let finalAnswer = "";

  // Tracks "toolName::params" signatures of successful calls to prevent duplicate execution.
  const successfulCallSignatures = new Set<string>();

  for (let stepIndex = 0; stepIndex < MAX_STEPS; stepIndex++) {
    const isLastStep = stepIndex === MAX_STEPS - 1;
    let jsonInstruction =
      "Respond ONLY with JSON matching the specified `type` formats. Do not include any extra text.";
    if (isLastStep && history.some((m) => m.content.includes("Observation from"))) {
      jsonInstruction =
        "You have already received tool results. You MUST respond with type: \"final\", a \"thought\", and a complete \"answer\" for the user. Do not request more tools.";
    }

    const messages = [
      { role: "system" as const, content: getSystemPromptWithDate() },
      ...history.map((m) => ({
        role: m.role,
        content: m.content
      })),
      {
        role: "user" as const,
        content: jsonInstruction
      }
    ];

    let result;
    try {
      result = await generateText({
        model: travelModel,
        messages
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Unknown error calling the model.";

      if (message.includes("insufficient_quota") || message.includes("quota")) {
        finalAnswer =
          "I'm currently unable to reach the language model because this OpenAI API key has no remaining quota. Please check your OpenAI billing/credits or switch to a different key, then try again.";
      } else if (message.includes("invalid_api_key")) {
        finalAnswer =
          "The configured OpenAI API key appears to be invalid. Please update the key in your environment and try again.";
      } else {
        finalAnswer =
          "I ran into an unexpected error while contacting the language model and couldn't complete your request.";
      }

      state.planSteps.push({
        id: "error-model",
        label: "Attempt to call the language model",
        status: "done",
        detail: message
      });

      break;
    }

    const parsedList = parseOneOrMoreJson(result.text);
    if (parsedList.length === 0) {
      finalAnswer = result.text;
      break;
    }

    const knownTools = [
      "weather",
      "flights",
      "get_user_profile",
      "update_user_profile",
      "search_travel_knowledge"
    ];

    let didFinal = false;
    let executedAnyTool = false;
    let skippedDuplicate = false;

    for (const parsed of parsedList) {
      let normalized: any = parsed;
      if (
        typeof parsed.type === "string" &&
        knownTools.includes(parsed.type)
      ) {
        normalized = {
          type: "tool",
          thought: parsed.thought,
          tool: parsed.type,
          params: parsed.params ?? {}
        };
      } else if (parsed.type === "tool" || knownTools.includes(parsed.tool)) {
        normalized = parsed;
      }

      if (normalized.type === "final") {
        const rawAnswer = normalized.answer;
        if (typeof rawAnswer === "string" && rawAnswer.trim()) {
          finalAnswer = rawAnswer.trim();
        } else if (Array.isArray(rawAnswer)) {
          // Model returned an array — join into a readable string
          finalAnswer = rawAnswer
            .map((item: any) =>
              typeof item === "string" ? item : JSON.stringify(item)
            )
            .join("\n");
        } else if (rawAnswer && typeof rawAnswer === "object") {
          // Model returned an object — extract a message field if present, otherwise stringify
          finalAnswer =
            String(
              (rawAnswer as any).message ??
              (rawAnswer as any).text ??
              (rawAnswer as any).answer ??
              JSON.stringify(rawAnswer)
            ).trim();
        } else {
          finalAnswer =
            String(rawAnswer ?? "").trim() || "I'm not sure how to answer that. Ask me about flights, weather, or trip planning.";
        }
        const stepsArray = Array.isArray(normalized.steps) ? normalized.steps : [];
        state.planSteps = stepsArray.map((s: any, idx: number) => ({
          id: `final-${idx}`,
          label: String(s.label ?? `Step ${idx + 1}`),
          status: "done",
          detail: s.detail ? String(s.detail) : undefined
        }));
        didFinal = true;
        break;
      }

      if (normalized.type !== "tool" && !normalized.tool) continue;

      const toolName = normalized.tool || parsed.type;
      const params = normalized.params ?? parsed.params ?? {};

      // Skip duplicate tool calls — same tool + same params already ran successfully.
      const callSignature = `${toolName}::${JSON.stringify(params)}`;
      if (successfulCallSignatures.has(callSignature)) {
        skippedDuplicate = true;
        continue;
      }

      if (toolName === "weather") {
        const toolId = `weather-${state.toolCalls.length + 1}`;
        state.toolCalls.push({
          id: toolId,
          name: "getWeather",
          inputSummary: JSON.stringify(params),
          status: "pending"
        });

        const weatherResult = await getWeather({
          location: String(params.location ?? ""),
          startDate: params.startDate ?? undefined,
          endDate: params.endDate ?? undefined
        });

        const lastCall = state.toolCalls[state.toolCalls.length - 1];

        if (!weatherResult.ok) {
          lastCall.status = "error";
          lastCall.outputSummary = `${weatherResult.errorCode}: ${weatherResult.message}`;
          history.push({
            role: "assistant",
            content: `Observation from weather tool (error): ${weatherResult.errorCode} – ${weatherResult.message}`
          });
        } else {
          lastCall.status = "success";
          successfulCallSignatures.add(callSignature);
          const days = weatherResult.data.days;
          const firstDay = days[0];
          lastCall.outputSummary = firstDay
            ? `First day ${firstDay.date}: min ${firstDay.minTemp}°C, max ${firstDay.maxTemp}°C, ${firstDay.description}`
            : "No days returned from weather API.";
          const allDaysSummary = days.length > 0
            ? days.map((d: any) => `${d.date}: min ${d.minTemp}°C, max ${d.maxTemp}°C, ${d.description}`).join(" | ")
            : "No days returned from weather API.";
          history.push({
            role: "assistant",
            content: `Observation from weather tool (${params.location}): ${allDaysSummary}`
          });
        }
        executedAnyTool = true;
      } else if (toolName === "flights") {
        const toolId = `flights-${state.toolCalls.length + 1}`;
        state.toolCalls.push({
          id: toolId,
          name: "searchFlights",
          inputSummary: JSON.stringify(params),
          status: "pending"
        });

        const flightResult = await searchFlights({
          origin: String(params.origin ?? ""),
          destination: String(params.destination ?? ""),
          departDate: String(params.departDate ?? ""),
          returnDate: params.returnDate ?? undefined,
          passengers:
            typeof params.passengers === "number" ? params.passengers : undefined,
          cabin: params.cabin ?? undefined
        });

        const lastCall = state.toolCalls[state.toolCalls.length - 1];

        if (!flightResult.ok) {
          lastCall.status = "error";
          lastCall.outputSummary = `${flightResult.errorCode}: ${flightResult.message}`;
          history.push({
            role: "assistant",
            content: `Observation from flights tool (error): ${flightResult.errorCode} – ${flightResult.message}`
          });
        } else {
          lastCall.status = "success";
          successfulCallSignatures.add(callSignature);
          const options = flightResult.data.options.slice(0, 5);
          const best = options[0];
          lastCall.outputSummary = best
            ? `Example option: ${best.airline}, ${best.stops} stop(s), ${best.price} ${best.currency} in ${best.cabin}.`
            : "No flight options returned.";
          const allOptionsSummary = options.length > 0
            ? options.map((o: any) => `${o.airline}: ${o.stops} stop(s), depart ${o.departTime} arrive ${o.arriveTime}, duration ${o.duration}, ${o.price} ${o.currency}, ${o.cabin}`).join(" | ")
            : "No flight options returned.";
          history.push({
            role: "assistant",
            content: `Observation from flights tool (${params.origin} → ${params.destination}): ${allOptionsSummary}`
          });
        }
        executedAnyTool = true;
      } else if (toolName === "get_user_profile") {
        const toolId = `profile-${state.toolCalls.length + 1}`;
        const userId = String(params.userId ?? "default").trim() || "default";
        state.toolCalls.push({
          id: toolId,
          name: "get_user_profile",
          inputSummary: JSON.stringify({ userId }),
          status: "pending"
        });
        const profile = await getUserProfile(userId);
        const lastCall = state.toolCalls[state.toolCalls.length - 1];
        lastCall.status = "success";
        successfulCallSignatures.add(callSignature);
        lastCall.outputSummary = Object.keys(profile).length
          ? JSON.stringify(profile)
          : "No preferences saved yet.";
        history.push({
          role: "assistant",
          content: `Observation from get_user_profile: ${lastCall.outputSummary}`
        });
        executedAnyTool = true;
      } else if (toolName === "update_user_profile") {
        const toolId = `profile-update-${state.toolCalls.length + 1}`;
        const userId = String(params.userId ?? "default").trim() || "default";
        const changes: Record<string, unknown> = {};
        if (params.name != null && String(params.name).trim()) changes.name = String(params.name).trim();
        if (params.preferredAirports != null) changes.preferredAirports = params.preferredAirports;
        if (params.preferredCabin != null) changes.preferredCabin = params.preferredCabin;
        if (params.budgetRange != null) changes.budgetRange = params.budgetRange;
        if (params.travelStyle != null) changes.travelStyle = params.travelStyle;
        if (params.homeAirport != null) changes.homeAirport = params.homeAirport;
        state.toolCalls.push({
          id: toolId,
          name: "update_user_profile",
          inputSummary: JSON.stringify({ userId, ...changes }),
          status: "pending"
        });
        const updated = await updateUserProfile(userId, changes as any);
        const lastCall = state.toolCalls[state.toolCalls.length - 1];
        lastCall.status = "success";
        successfulCallSignatures.add(callSignature);
        lastCall.outputSummary = "Saved: " + JSON.stringify(updated);
        history.push({
          role: "assistant",
          content: `Observation from update_user_profile: ${lastCall.outputSummary}`
        });
        executedAnyTool = true;
      } else if (toolName === "search_travel_knowledge") {
        const toolId = `rag-${state.toolCalls.length + 1}`;
        const query = String(params.query ?? "").trim();
        state.toolCalls.push({
          id: toolId,
          name: "search_travel_knowledge",
          inputSummary: query || "(empty query)",
          status: "pending"
        });
        const snippets = await searchTravelKnowledge(query || "travel tips");
        const lastCall = state.toolCalls[state.toolCalls.length - 1];
        lastCall.status = "success";
        successfulCallSignatures.add(callSignature);
        lastCall.outputSummary =
          snippets.length > 0
            ? snippets.map((s) => `[${s.source}] ${s.text}`).join(" | ")
            : "No matching snippets in the knowledge base.";
        history.push({
          role: "assistant",
          content: `Observation from search_travel_knowledge: ${lastCall.outputSummary}`
        });
        executedAnyTool = true;
      } else {
        finalAnswer =
          "I tried to plan your trip, but encountered an unknown tool request. Please rephrase your question.";
        break;
      }

      const thought = parsed.thought
        ? String(parsed.thought)
        : "Call a tool to get more information.";
      state.planSteps.push({
        id: `step-${state.planSteps.length + 1}`,
        label: thought,
        status: "done"
      });

      continue;
    }

    // ── Duplicate-skip guard ─────────────────────────────────────────────────
    // If every parsed item was a duplicate tool call (skipped) and the model
    // never gave a final answer, it means the model already has the data in the
    // conversation history — prompt it to finalize instead of letting the raw
    // JSON string fall through as the reply.
    if (skippedDuplicate && !didFinal && !executedAnyTool) {
      history.push({
        role: "user",
        content:
          "You already have the tool results in the conversation above. " +
          "Please respond now with type \"final\" and give the user a complete, helpful answer based on those results."
      });
      continue;
    }
    // ── End duplicate-skip guard ──────────────────────────────────────────────

    // ── Self-correction guard ────────────────────────────────────────────────
    // Case 1: Model gave a final answer on a flight/weather question without
    //         calling any tool — it answered from memory, which is not allowed.
    // Case 2: A tool errored and the model gave up immediately without retrying.
    // In both cases we inject a correction instruction and force another loop step.
    if (didFinal && !isLastStep) {
      const lastUserMsg = history
        .filter((m) => m.role === "user")
        .pop()?.content?.toLowerCase() ?? "";

      const requiresFlight =
        /\b(flight|flights|fly|flies|airline|ticket|depart|arrive|airport)\b/.test(lastUserMsg);
      const requiresWeather =
        /\b(weather|temperature|rain|snow|forecast|hot|cold|warm|sunny|climate)\b/.test(lastUserMsg);

      const hasSuccessfulToolCall = state.toolCalls.some((t) => t.status === "success");
      const hasErroredToolCall = state.toolCalls.some((t) => t.status === "error");

      // Case 1: needed a tool but never called one successfully
      if ((requiresFlight || requiresWeather) && !hasSuccessfulToolCall && !hasErroredToolCall) {
        const toolNeeded = requiresFlight ? "flights" : "weather";
        history.push({
          role: "user",
          content:
            `[Self-correction] You answered a ${toolNeeded} question without calling the ${toolNeeded} tool. ` +
            `Answering from memory is not allowed — you must call the ${toolNeeded} tool with real parameters ` +
            `and base your answer on the actual data returned. Please call the tool now.`
        });
        state.planSteps.push({
          id: `self-correction-${state.planSteps.length + 1}`,
          label: `Self-correction: must call ${toolNeeded} tool before answering`,
          status: "done"
        });
        didFinal = false;
        finalAnswer = "";
        continue;
      }

      // Case 2: a tool errored and the model gave up — force a retry
      if (hasErroredToolCall && !hasSuccessfulToolCall) {
        const erroredCall = state.toolCalls.filter((t) => t.status === "error").pop();
        history.push({
          role: "user",
          content:
            `[Self-correction] The ${erroredCall?.name ?? "tool"} returned an error: ` +
            `"${erroredCall?.outputSummary ?? "unknown error"}". ` +
            `Do not give up. Analyze the error, fix the parameters (e.g. use correct IATA codes, ` +
            `valid dates, or try an alternative location), and call the tool again with corrected params.`
        });
        state.planSteps.push({
          id: `self-correction-${state.planSteps.length + 1}`,
          label: `Self-correction: retrying after tool error — ${erroredCall?.outputSummary ?? ""}`,
          status: "done"
        });
        didFinal = false;
        finalAnswer = "";
        continue;
      }
    }
    // ── End self-correction guard ─────────────────────────────────────────────

    if (didFinal) break;
    if (executedAnyTool) continue;

    // Fallback: if type is unrecognized, treat the text as final.
    finalAnswer = result.text;
    break;
  }

  if (!finalAnswer && state.toolCalls.length > 0) {
    // We have tool results but the model never returned type "final". Synthesize a short answer from the last successful tool.
    const lastSuccess = [...state.toolCalls].reverse().find((t) => t.status === "success" && t.outputSummary);
    if (lastSuccess?.outputSummary) {
      finalAnswer = `Based on what I found: ${lastSuccess.outputSummary}. If you need more detail (e.g. packing list or flight options), ask again with specific dates or cities.`;
    } else {
      finalAnswer =
        "I ran the tools but couldn't form a full answer. Please try again with a bit more detail (e.g. city name and dates).";
    }
  } else if (!finalAnswer) {
    finalAnswer =
      "I was not able to complete a plan for your trip. Please try asking again with more detail about origin, destination, and dates.";
  }

  // If no explicit steps were created, synthesize a simple one.
  if (state.planSteps.length === 0) {
    state.planSteps.push({
      id: "step-1",
      label: "Analyze your request and propose a plan.",
      status: "done"
    });
  }

  return {
    reply: finalAnswer,
    planSteps: state.planSteps,
    toolCalls: state.toolCalls
  };
}
