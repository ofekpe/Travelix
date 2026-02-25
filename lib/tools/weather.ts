import { getEnv } from "@/lib/env";

export interface WeatherDay {
  date: string;
  minTemp: number;
  maxTemp: number;
  description: string;
  icon?: string;
}

export interface WeatherSummary {
  location: string;
  days: WeatherDay[];
  source: "openweathermap";
}

export type WeatherResult =
  | { ok: true; data: WeatherSummary }
  | { ok: false; errorCode: string; message: string };

export interface GetWeatherParams {
  location: string;
  /**
   * Optional ISO date (YYYY-MM-DD). Used only for filtering the forecast.
   */
  startDate?: string;
  /**
   * Optional ISO date (YYYY-MM-DD). Used only for filtering the forecast.
   */
  endDate?: string;
}

const OPENWEATHER_FORECAST = "https://api.openweathermap.org/data/2.5/forecast";
const OPENWEATHER_CURRENT = "https://api.openweathermap.org/data/2.5/weather";

async function fetchCurrentWeather(
  location: string,
  apiKey: string
): Promise<
  | { ok: true; data: { location: string; today: WeatherDay } }
  | { ok: false; errorCode: string; message: string }
> {
  const url = new URL(OPENWEATHER_CURRENT);
  url.searchParams.set("q", location);
  url.searchParams.set("appid", apiKey);
  url.searchParams.set("units", "metric");

  let response: Response;
  try {
    response = await fetch(url.toString());
  } catch (error) {
    return {
      ok: false,
      errorCode: "NETWORK_ERROR",
      message: `Failed to reach OpenWeatherMap: ${
        error instanceof Error ? error.message : String(error)
      }`
    };
  }

  let json: any;
  try {
    json = await response.json();
  } catch {
    return {
      ok: false,
      errorCode: "OPENWEATHER_INVALID_RESPONSE",
      message: `OpenWeatherMap returned ${response.status} with non-JSON body. If 401, check your API key at openweathermap.org.`
    };
  }

  if (!response.ok) {
    const msg = json?.message ?? response.statusText;
    const hint =
      response.status === 401
        ? " Check your API key at openweathermap.org and ensure it is active."
        : "";
    return {
      ok: false,
      errorCode: "OPENWEATHER_HTTP_ERROR",
      message: `OpenWeatherMap returned ${response.status}: ${msg}.${hint}`
    };
  }

  const main = json?.main;
  const weather = Array.isArray(json?.weather) && json.weather[0];
  const dt = json?.dt;
  const dateStr = dt
    ? new Date(typeof dt === "number" ? dt * 1000 : dt).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const temp = typeof main?.temp === "number" ? main.temp : NaN;

  return {
    ok: true,
    data: {
      location: json?.name ?? location,
      today: {
        date: dateStr,
        minTemp: temp,
        maxTemp: temp,
        description: (weather?.description as string) ?? "Current conditions",
        icon: weather?.icon
      }
    }
  };
}

export async function getWeather(params: GetWeatherParams): Promise<WeatherResult> {
  const apiKey = getEnv("OPENWEATHER_API_KEY");
  if (!apiKey) {
    return {
      ok: false,
      errorCode: "MISSING_OPENWEATHER_API_KEY",
      message:
        "OPENWEATHER_API_KEY is not configured. Set it in your environment to enable the weather tool."
    };
  }

  const useCurrentOnly = !params.startDate && !params.endDate;

  if (useCurrentOnly) {
    const currentResult = await fetchCurrentWeather(params.location, apiKey);
    if (!currentResult.ok) return currentResult;
    return {
      ok: true,
      data: {
        location: currentResult.data.location,
        days: [currentResult.data.today],
        source: "openweathermap"
      }
    };
  }

  const url = new URL(OPENWEATHER_FORECAST);
  url.searchParams.set("q", params.location);
  url.searchParams.set("appid", apiKey);
  url.searchParams.set("units", "metric");

  let response: Response;
  try {
    response = await fetch(url.toString());
  } catch (error) {
    return {
      ok: false,
      errorCode: "NETWORK_ERROR",
      message: `Failed to reach OpenWeatherMap: ${
        error instanceof Error ? error.message : String(error)
      }`
    };
  }

  let json: any;
  try {
    json = await response.json();
  } catch {
    return {
      ok: false,
      errorCode: "OPENWEATHER_INVALID_RESPONSE",
      message: `OpenWeatherMap returned ${response.status} with non-JSON body. If 401, check your API key at openweathermap.org.`
    };
  }

  if (!response.ok) {
    const msg = json?.message ?? response.statusText;
    const hint =
      response.status === 401
        ? " Check your API key at openweathermap.org and ensure it is active."
        : "";
    return {
      ok: false,
      errorCode: "OPENWEATHER_HTTP_ERROR",
      message: `OpenWeatherMap returned ${response.status}: ${msg}.${hint}`
    };
  }

  if (!json || !Array.isArray(json.list)) {
    return {
      ok: false,
      errorCode: "OPENWEATHER_INVALID_RESPONSE",
      message: "OpenWeatherMap returned an unexpected payload."
    };
  }

  const byDay = new Map<
    string,
    { min: number; max: number; descriptions: string[]; icon?: string }
  >();

  for (const entry of json.list) {
    const ts = entry.dt_txt ?? entry.dt;
    if (!ts) continue;
    const dateStr = typeof ts === "string" ? ts.slice(0, 10) : new Date(ts * 1000).toISOString().slice(0, 10);

    if (params.startDate && dateStr < params.startDate) continue;
    if (params.endDate && dateStr > params.endDate) continue;

    const main = entry.main;
    const weather = Array.isArray(entry.weather) && entry.weather[0];
    if (!main) continue;

    const current = byDay.get(dateStr) ?? {
      min: Number.POSITIVE_INFINITY,
      max: Number.NEGATIVE_INFINITY,
      descriptions: [] as string[]
    };

    if (typeof main.temp_min === "number") {
      current.min = Math.min(current.min, main.temp_min);
    }
    if (typeof main.temp_max === "number") {
      current.max = Math.max(current.max, main.temp_max);
    }
    if (weather?.description) {
      current.descriptions.push(weather.description as string);
      if (!current.icon && typeof weather.icon === "string") {
        current.icon = weather.icon;
      }
    }

    byDay.set(dateStr, current);
  }

  const days: WeatherDay[] = Array.from(byDay.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, info]) => ({
      date,
      minTemp: info.min === Number.POSITIVE_INFINITY ? NaN : info.min,
      maxTemp: info.max === Number.NEGATIVE_INFINITY ? NaN : info.max,
      description:
        info.descriptions[0] ??
        "No detailed description available for this day.",
      icon: info.icon
    }));

  return {
    ok: true,
    data: {
      location: json.city?.name ?? params.location,
      days,
      source: "openweathermap"
    }
  };
}

