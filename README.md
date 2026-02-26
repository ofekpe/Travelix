# Travelix — Agentic AI Travel Assistant

Travelix is a full-stack AI travel assistant built with **Next.js**, **React**, and the **Vercel AI SDK**. It uses a custom ReAct-style agent loop (Reason → Act → Observe → Reflect) to answer real travel questions — checking live weather forecasts, searching real flights, remembering your preferences, and pulling tips from a curated knowledge base — all inside a clean chat UI.

---

## Features

- **Live weather forecasts** via OpenWeatherMap (current conditions + 5-day forecast)
- **Real flight search** via SerpApi Google Flights (airlines, stops, prices, cabin class)
- **Long-term memory** — the agent remembers your name, home airport, cabin preference, and budget across conversations
- **RAG knowledge base** — packing tips, visa notes, and destination guides sourced from local markdown files
- **Self-correction** — if a tool call fails or returns no results, the agent automatically retries with corrected parameters instead of giving up
- **Agentic plan view** — collapsible panel showing the agent's reasoning steps
- **Tool trace view** — collapsible panel showing every tool call, its inputs, status, and output
- **Markdown-rendered responses** — tables, bullet lists, and headers rendered cleanly in chat

---

## Setup

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or later
- API keys (see below)

### 1. Clone and install dependencies

```bash
git clone git@github.com:ofekpe/Travelix.git
cd travelix
npm install
```

### 2. Configure environment variables

Create a `.env.local` file in the project root:

```env
# Required — OpenAI API key (used to power the agent)
OPENAI_API_KEY=your_openai_api_key_here

# Required — OpenWeatherMap API key (free tier works)
# Get one at: https://openweathermap.org/appid
OPENWEATHER_API_KEY=your_openweathermap_api_key_here

# Optional — SerpApi key for real Google Flights data
# Get one at: https://serpapi.com
# If omitted, the flights tool will return mock data instead
SERPAPI_KEY=your_serpapi_key_here
```

### 3. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Architecture Overview

```
app/
  api/
    chat/route.ts          — POST /api/chat — entry point, calls runTravelAgent
    tools/
      weather/route.ts     — Manual test endpoint for the weather tool
      flights/route.ts     — Manual test endpoint for the flights tool

lib/
  agent/
    travelAgent.ts         — Core agent loop (ReAct pattern)
  tools/
    weather.ts             — getWeather() — calls OpenWeatherMap API
    flights.ts             — searchFlights() — calls SerpApi Google Flights
  memory/
    userProfile.ts         — getUserProfile() / updateUserProfile() — file-based store
  rag/
    travelKnowledge.ts     — searchTravelKnowledge() — keyword search over markdown files
  ai.ts                    — Vercel AI SDK client (OpenAI, gpt-4o-mini)
  chat-types.ts            — Shared TypeScript types

data/
  travel_knowledge/
    packing-tips.md        — Packing advice for various climates
    visa-and-docs.md       — Visa and document requirements by region
    destinations-europe.md — European destination tips
  user-profiles.json       — Auto-generated — persisted user preferences

components/
  chat/
    ChatShell.tsx          — Top-level layout and state management
    MessageList.tsx        — Chat bubbles with markdown rendering
    ChatInput.tsx          — Message input bar
    AgentPlanView.tsx      — Collapsible agent reasoning steps panel
    ToolTraceView.tsx      — Collapsible tool call trace panel
```

---

## Agent Loop

The core logic lives in `lib/agent/travelAgent.ts`. It follows the **ReAct pattern** (Reason → Act → Observe → Reflect):

```
User message
    │
    ▼
┌─────────────────────────────────────────┐
│  THINK  — Model outputs a JSON action:  │
│    { "type": "tool", "tool": "weather", │
│      "thought": "...", "params": {...} } │
└────────────────┬────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────┐
│  ACT    — Code invokes the tool         │
│    (getWeather / searchFlights / etc.)  │
└────────────────┬────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────┐
│  OBSERVE — Result appended to history:  │
│    "Observation from weather tool: ..." │
└────────────────┬────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────┐
│  REFLECT — Model reads the observation  │
│  and either calls another tool or       │
│  outputs:                               │
│    { "type": "final", "answer": "..." } │
└────────────────┬────────────────────────┘
                 │
                 ▼
            Final reply sent to user
```

The loop runs for a maximum of **4 steps** to prevent runaway calls.

---

## Self-Correction

Travelix implements self-correction at two levels:

### 1. System prompt rules
The agent is explicitly instructed:
- Never answer a weather or flight question from its own training data — always call the relevant tool first.
- If a tool returns `ok: false`, read the error, fix the parameters, and retry. For example: if the flights API returns a 400 error because a city name was used instead of an IATA code, convert it and call again.
- If a tool returns empty results, try alternative parameters (nearby airport, different date) before giving up.

### 2. Code-level guards (`travelAgent.ts`)
Two guards run after each model response:

| Guard | Trigger | Action |
|-------|---------|--------|
| **Answered without a tool call** | Model gave a `"final"` answer to a flight/weather question but never called a tool | Injects a `[Self-correction]` message into history and forces another loop iteration |
| **Tool errored and model gave up** | A tool returned an error and the model immediately gave a final answer | Injects the error details and instructs the model to fix parameters and retry |

Additionally, **duplicate tool call prevention** uses a `Set<string>` of `toolName::params` signatures to skip any tool that was already called successfully with the same inputs, and prompts the model to finalize its answer instead.

---

## Tools

### `weather` — `lib/tools/weather.ts`
Calls the **OpenWeatherMap API** to fetch real weather data.
- Current conditions (when no date is specified)
- 5-day forecast filtered to a date range (when `startDate` / `endDate` are provided)
- Normalized to `{ date, minTemp, maxTemp, description }` per day

### `flights` — `lib/tools/flights.ts`
Calls the **SerpApi Google Flights API** to search real flights.
- Accepts 3-letter IATA airport codes, departure date, optional return date, passenger count, and cabin class
- Returns up to 5 options normalized to `{ airline, stops, departTime, arriveTime, duration, price, currency, cabin }`
- Falls back to mock data if `SERPAPI_KEY` is not configured

### `get_user_profile` / `update_user_profile` — `lib/memory/userProfile.ts`
File-based long-term memory stored in `data/user-profiles.json`.
- Saves name, home airport, preferred cabin, budget range, and travel style
- Persists across server restarts

### `search_travel_knowledge` — `lib/rag/travelKnowledge.ts`
Keyword-based retrieval over markdown files in `data/travel_knowledge/`.
- Used when the user asks for packing tips, visa advice, or destination-specific guidance
- Returns up to 5 matching text snippets with their source file

---

## Example Questions to Test

| Category | Example |
|----------|---------|
| Simple weather | `What's the weather in Tokyo this week?` |
| Multi-city comparison | `I want to spend a week in Europe flying from TLV. Check the weather in Rome and Barcelona for next week and find flights to both.` |
| One-way flight | `Find me flights from TLV to London next Friday.` |
| Round trip flight | `Flights from JFK to Paris on March 10, returning March 17.` |
| Preferences memory | `My name is Ofek and my home airport is TLV. I prefer business class.` |
| Recall preferences | `What do you know about me?` |
| Packing tips (RAG) | `What should I pack for a winter trip to the Alps?` |
| Visa advice (RAG) | `Do I need a visa to travel to Europe from Israel?` |
| Self-correction test | `What flights do you have today?` *(no origin/destination — agent should ask for clarification)* |
| Off-topic (boundary) | `Can you recommend a restaurant in Paris?` *(agent should politely decline)* |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript |
| AI / LLM | OpenAI GPT-4o-mini via Vercel AI SDK |
| Weather API | OpenWeatherMap |
| Flights API | SerpApi Google Flights |
| Styling | Tailwind CSS + @tailwindcss/typography |
| Markdown rendering | react-markdown + remark-gfm |
| Memory | File-based JSON store |
| RAG | Keyword search over local markdown files |
