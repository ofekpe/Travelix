import { createOpenAI } from "@ai-sdk/openai";

// Vercel AI SDK OpenAI client configured for the travel agent.
export const openai = createOpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Default model for the Travelix agent. You can adjust this if needed.
export const travelModel = openai("gpt-4o-mini");

