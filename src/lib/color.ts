export function hsl(hex?: string | null) {
  const h0 = /^#[0-9a-f]{6}$/i.test(hex || "") ? hex! : "#999999";
  const n = parseInt(h0.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}
export function colorName(hex?: string | null) {
  const { h, s, l } = hsl(hex);
  if (l < 0.13) return "黑"; if (l > 0.92) return "白";
  if (s < 0.12) return l > 0.7 ? "浅灰" : l < 0.3 ? "炭灰" : "灰";
  if (h >= 18 && h <= 50 && s < 0.55 && l > 0.6) return l > 0.8 ? "米白" : "米色";
  if (h >= 12 && h <= 42 && l < 0.42) return l < 0.25 ? "深棕" : "棕";
  if (h >= 30 && h <= 55 && s < 0.5) return "卡其";
  if (h < 12 || h >= 345) return l > 0.75 ? "粉" : l < 0.3 ? "酒红" : "红";
  if (h < 40) return l > 0.7 ? "杏" : "橙"; if (h < 65) return "黄";
  if (h < 165) return l < 0.3 ? "墨绿" : "绿"; if (h < 200) return "青";
  if (h < 250) return l < 0.3 ? "藏青" : l > 0.7 ? "浅蓝" : "蓝";
  if (h < 290) return "紫"; return l > 0.7 ? "粉" : "玫红";
}
export const safeHex = (h?: string | null) => (/^#[0-9a-f]{6}$/i.test(h || "") ? h! : "#9a9a9a");
