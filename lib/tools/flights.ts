import { getEnv } from "@/lib/env";

export interface FlightSearchParams {
  origin: string;
  destination: string;
  departDate: string;
  returnDate?: string;
  passengers?: number;
  cabin?: "economy" | "premium_economy" | "business" | "first";
  maxStops?: number;
  maxPrice?: number;
}

export interface FlightOption {
  id: string;
  airline: string;
  flightNumber?: string;
  departTime: string;
  arriveTime: string;
  durationMinutes: number;
  stops: number;
  price: number;
  currency: string;
  refundable?: boolean;
  cabin: string;
}

export interface FlightSearchSummary {
  origin: string;
  destination: string;
  departDate: string;
  returnDate?: string;
  options: FlightOption[];
  source: "external_api" | "mock";
}

export type FlightSearchResult =
  | { ok: true; data: FlightSearchSummary }
  | { ok: false; errorCode: string; message: string };

/** Maps our cabin names to SerpApi travel_class numbers. */
const CABIN_MAP: Record<string, string> = {
  economy: "1",
  premium_economy: "2",
  business: "3",
  first: "4"
};

/**
 * Search real flights via SerpApi Google Flights.
 * Requires SERPAPI_KEY in your environment.
 * Falls back to mock data if the key is not set.
 */
export async function searchFlights(
  params: FlightSearchParams
): Promise<FlightSearchResult> {
  const apiKey = getEnv("SERPAPI_KEY");

  if (!apiKey) {
    return { ok: true, data: buildMockFlights(params) };
  }

  // Only treat returnDate as valid if it's a non-empty YYYY-MM-DD string distinct from departDate.
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const validReturnDate =
    params.returnDate &&
    ISO_DATE.test(params.returnDate) &&
    params.returnDate !== params.departDate
      ? params.returnDate
      : undefined;

  const url = new URL("https://serpapi.com/search");
  url.searchParams.set("engine", "google_flights");
  url.searchParams.set("departure_id", params.origin.toUpperCase());
  url.searchParams.set("arrival_id", params.destination.toUpperCase());
  url.searchParams.set("outbound_date", params.departDate);
  url.searchParams.set("type", validReturnDate ? "1" : "2"); // 1 = round trip, 2 = one way
  if (validReturnDate) url.searchParams.set("return_date", validReturnDate);
  url.searchParams.set("adults", String(params.passengers ?? 1));
  url.searchParams.set("travel_class", CABIN_MAP[params.cabin ?? "economy"] ?? "1");
  url.searchParams.set("currency", "USD");
  url.searchParams.set("hl", "en");
  url.searchParams.set("api_key", apiKey);

  let response: Response;
  try {
    response = await fetch(url.toString());
  } catch (error) {
    return {
      ok: false,
      errorCode: "FLIGHTS_NETWORK_ERROR",
      message: `Failed to reach SerpApi: ${
        error instanceof Error ? error.message : String(error)
      }`
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      errorCode: "FLIGHTS_HTTP_ERROR",
      message: `SerpApi returned ${response.status} ${response.statusText}`
    };
  }

  const json = (await response.json()) as any;

  if (json.error) {
    return {
      ok: false,
      errorCode: "SERPAPI_ERROR",
      message: String(json.error)
    };
  }

  const rawFlights: any[] = [
    ...(Array.isArray(json.best_flights) ? json.best_flights : []),
    ...(Array.isArray(json.other_flights) ? json.other_flights : [])
  ];

  if (rawFlights.length === 0) {
    return {
      ok: false,
      errorCode: "FLIGHTS_NO_RESULTS",
      message: "No flights found for this route and date."
    };
  }

  const options: FlightOption[] = rawFlights.slice(0, 5).map((offer: any, i: number) => {
    const legs: any[] = Array.isArray(offer.flights) ? offer.flights : [];
    const firstLeg = legs[0] ?? {};
    const lastLeg = legs[legs.length - 1] ?? firstLeg;

    return {
      id: String(i + 1),
      airline: String(firstLeg.airline ?? "Unknown"),
      flightNumber: firstLeg.flight_number ? String(firstLeg.flight_number) : undefined,
      departTime: String(firstLeg.departure_airport?.time ?? params.departDate),
      arriveTime: String(lastLeg.arrival_airport?.time ?? params.departDate),
      durationMinutes: Number(offer.total_duration ?? 0),
      stops: Math.max(0, legs.length - 1),
      price: Number(offer.price ?? 0),
      currency: "USD",
      cabin: String(firstLeg.travel_class ?? params.cabin ?? "economy")
    };
  });

  return {
    ok: true,
    data: {
      origin: params.origin,
      destination: params.destination,
      departDate: params.departDate,
      returnDate: params.returnDate,
      options,
      source: "external_api"
    }
  };
}

function buildMockFlights(params: FlightSearchParams): FlightSearchSummary {
  const passengers = params.passengers ?? 1;
  const basePrice = 180;
  const cabinMultiplier =
    params.cabin === "business"
      ? 3
      : params.cabin === "first"
      ? 4
      : params.cabin === "premium_economy"
      ? 1.7
      : 1;

  const options: FlightOption[] = [
    {
      id: "mock-1",
      airline: "Demo Air",
      flightNumber: "DA101",
      departTime: `${params.departDate}T08:00:00`,
      arriveTime: `${params.departDate}T12:15:00`,
      durationMinutes: 255,
      stops: 0,
      price: Math.round(basePrice * cabinMultiplier * passengers),
      currency: "USD",
      refundable: false,
      cabin: params.cabin ?? "economy"
    },
    {
      id: "mock-2",
      airline: "Sky Sample",
      flightNumber: "SS208",
      departTime: `${params.departDate}T14:30:00`,
      arriveTime: `${params.departDate}T21:05:00`,
      durationMinutes: 395,
      stops: 1,
      price: Math.round(basePrice * 0.8 * cabinMultiplier * passengers),
      currency: "USD",
      refundable: true,
      cabin: params.cabin ?? "economy"
    }
  ];

  return {
    origin: params.origin,
    destination: params.destination,
    departDate: params.departDate,
    returnDate: params.returnDate,
    options,
    source: "mock"
  };
}
