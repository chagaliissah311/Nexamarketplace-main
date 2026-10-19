import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/redisRateLimiter";

const categories = [
  "DRAMA_AND_THEATER",
  "MUSIC",
  "DANCE",
  "KENYAN_RENTAL_HOUSES",
  "COMEDY",
  "ART_AND_CULTURE",
  "FASHION_AND_BEAUTY",
  "FILM_AND_MEDIA",
  "LIVE_ENTERTAINMENT",
  "COACHING_AND_MASTERCLASSES",
];

const types = [
  "DIGITAL_DOWNLOAD",
  "LIVE_STREAM_EVENT",
  "IN_PERSON_SESSION",
  "SUBSCRIPTION",
];

function cleanFilters(value) {
  const filters = value && typeof value === "object" ? value : {};
  const numeric = (number) => (Number.isFinite(Number(number)) && Number(number) >= 0 ? String(Number(number)) : "");
  const normalizedCategory = String(filters.category || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  const normalizedType = String(filters.type || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  const typeAliases = { LESSON: "IN_PERSON_SESSION", LESSONS: "IN_PERSON_SESSION", CLASS: "IN_PERSON_SESSION", CLASSES: "IN_PERSON_SESSION" };

  return {
    search: typeof filters.search === "string" ? filters.search.trim().slice(0, 120) : "",
    location: typeof filters.location === "string" ? filters.location.trim().slice(0, 80) : "",
    category: categories.includes(normalizedCategory) ? normalizedCategory : "",
    type: types.includes(normalizedType) ? normalizedType : typeAliases[normalizedType] || "",
    priceMin: numeric(filters.priceMin),
    priceMax: numeric(filters.priceMax),
    onlyAvailable: filters.onlyAvailable === true,
  };
}

function parseModelJson(text) {
  const normalized = String(text || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const start = normalized.indexOf("{");
  const end = normalized.lastIndexOf("}");
  if (start < 0 || end < start) return {};
  return JSON.parse(normalized.slice(start, end + 1));
}

export async function POST(request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limit = await checkRateLimit(`ai-search:${ip}`, 10, 60 * 60 * 1000);

  if (!limit.allowed) {
    return NextResponse.json(
      { error: "AI search limit reached. Try again later." },
      { status: 429, headers: { "Retry-After": String(Math.ceil((limit.resetAt - Date.now()) / 1000)) } },
    );
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json({ error: "AI search is not configured yet." }, { status: 503 });
  }

  try {
    const body = await request.json();
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";

    if (!prompt || prompt.length > 500) {
      return NextResponse.json({ error: "Enter a search request up to 500 characters." }, { status: 400 });
    }

    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `Convert the request into JSON search filters. Return JSON only with exactly these keys: search, location, category, type, priceMin, priceMax, onlyAvailable. Put service or item words in search and a requested town or area in location. Use empty strings when unknown. category must be one of: ${categories.join(", ")}. type must be one of: ${types.join(", ")}. Prices are numeric Kenyan shilling amounts. Request: ${prompt}`,
            }],
          }],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
          },
        }),
      },
    );
    clearTimeout(timeout);

    if (!response.ok) {
      return NextResponse.json({ error: "AI search is temporarily unavailable." }, { status: 502 });
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return NextResponse.json({ error: "Could not understand that search request." }, { status: 502 });
    }
    const filters = cleanFilters(parseModelJson(text));

    return NextResponse.json({ filters });
  } catch {
    return NextResponse.json({ error: "Could not understand that search request." }, { status: 502 });
  }
}
