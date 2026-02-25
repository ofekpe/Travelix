import { NextRequest, NextResponse } from "next/server";
import { getWeather, type GetWeatherParams } from "@/lib/tools/weather";

export async function POST(req: NextRequest) {
  let body: Partial<GetWeatherParams> = {};

  try {
    body = (await req.json()) as Partial<GetWeatherParams>;
  } catch {
    // ignore, will be validated below
  }

  const location = body.location?.trim();

  if (!location) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "MISSING_LOCATION",
        message: "Request body must include a non-empty `location` string."
      },
      { status: 400 }
    );
  }

  const params: GetWeatherParams = {
    location,
    startDate: body.startDate,
    endDate: body.endDate
  };

  try {
    const result = await getWeather(params);

    if (!result.ok) {
      return NextResponse.json({
        ok: false,
        errorCode: result.errorCode,
        message: result.message
      });
    }

    return NextResponse.json({
      ok: true,
      data: result.data
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Weather service error.";
    return NextResponse.json({
      ok: false,
      errorCode: "WEATHER_ERROR",
      message: `Weather request failed: ${message}`
    });
  }
}

