import { NextRequest, NextResponse } from "next/server";
import {
  searchFlights,
  type FlightSearchParams
} from "@/lib/tools/flights";

export async function POST(req: NextRequest) {
  let body: Partial<FlightSearchParams> = {};

  try {
    body = (await req.json()) as Partial<FlightSearchParams>;
  } catch {
    // ignore, will validate below
  }

  const origin = body.origin?.trim();
  const destination = body.destination?.trim();
  const departDate = body.departDate?.trim();

  if (!origin || !destination || !departDate) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "MISSING_REQUIRED_FIELDS",
        message:
          "Request body must include non-empty `origin`, `destination` and `departDate` fields."
      },
      { status: 400 }
    );
  }

  const params: FlightSearchParams = {
    origin,
    destination,
    departDate,
    returnDate: body.returnDate,
    passengers: body.passengers ?? 1,
    cabin: body.cabin ?? "economy",
    maxStops: body.maxStops,
    maxPrice: body.maxPrice
  };

  const result = await searchFlights(params);

  if (!result.ok) {
    const status =
      result.errorCode === "FLIGHTS_NETWORK_ERROR" ||
      result.errorCode === "FLIGHTS_HTTP_ERROR"
        ? 502
        : 500;

    return NextResponse.json(
      {
        ok: false,
        errorCode: result.errorCode,
        message: result.message
      },
      { status }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      data: result.data
    },
    { status: 200 }
  );
}

