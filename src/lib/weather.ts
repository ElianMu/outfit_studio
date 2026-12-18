import type { Weather } from "./types";

// Open-Meteo: free, no API key. https://open-meteo.com
const CODES: Record<number, string> = {
  0: "晴", 1: "大致晴朗", 2: "多云", 3: "阴", 45: "雾", 48: "雾凇", 51: "小毛毛雨", 53: "毛毛雨", 55: "大毛毛雨",
  56: "冻毛毛雨", 57: "冻毛毛雨", 61: "小雨", 63: "中雨", 65: "大雨", 66: "冻雨", 67: "冻雨", 71: "小雪", 73: "中雪",
  75: "大雪", 77: "米雪", 80: "阵雨", 81: "阵雨", 82: "强阵雨", 85: "阵雪", 86: "强阵雪", 95: "雷雨", 96: "雷雨伴冰雹", 99: "强雷雨",
};

export async function geocode(city: string) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=zh&name=${encodeURIComponent(city)}`, { next: { revalidate: 86400 } });
  if (!r.ok) throw new Error("geocode failed");
  const j = await r.json();
  const g = j.results?.[0];
  if (!g) throw new Error("city not found");
  return { lat: g.latitude as number, lon: g.longitude as number, timezone: g.timezone as string, name: (g.name as string) };
}

function seasonOf(date: string, lat: number) {
  const m = Number(date.slice(5, 7));
  const north = ["冬", "冬", "春", "春", "春", "夏", "夏", "夏", "秋", "秋", "秋", "冬"][m - 1];
  if (lat >= 0) return north;
  return ({ 冬: "夏", 夏: "冬", 春: "秋", 秋: "春" } as Record<string, string>)[north];
}

export async function getWeather(city: string, lat?: number | null, lon?: number | null): Promise<Weather> {
  let la = lat, lo = lon, tz = "auto", name = city;
  if (la == null || lo == null) { const g = await geocode(city); la = g.lat; lo = g.lon; tz = g.timezone || "auto"; name = g.name || city; }
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&timezone=${encodeURIComponent(tz)}&forecast_days=1`
    + `&daily=temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,weather_code`
    + `&current=temperature_2m`;
  const r = await fetch(u, { cache: "no-store" });
  if (!r.ok) throw new Error("weather failed");
  const j = await r.json(), d = j.daily;
  const date = d.time[0] as string;
  return {
    city: name, date, tempMax: d.temperature_2m_max[0], tempMin: d.temperature_2m_min[0],
    feelsMax: d.apparent_temperature_max[0], feelsMin: d.apparent_temperature_min[0],
    precipProb: d.precipitation_probability_max[0] ?? 0, precipMm: d.precipitation_sum[0] ?? 0,
    windMax: d.wind_speed_10m_max[0], code: d.weather_code[0], condition: CODES[d.weather_code[0]] ?? "—",
    season: seasonOf(date, la!), now: j.current?.temperature_2m,
  };
}

export function weatherLine(w: Weather) {
  return `${w.city} ${w.date}：${w.condition}，最高 ${Math.round(w.tempMax)}°C / 最低 ${Math.round(w.tempMin)}°C，体感 ${Math.round(w.feelsMin)}~${Math.round(w.feelsMax)}°C，降水概率 ${w.precipProb}%（${w.precipMm}mm），最大风速 ${Math.round(w.windMax)} km/h，季节：${w.season}`;
}
