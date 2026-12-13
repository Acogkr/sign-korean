// Opaque cell colors keep numerals readable at every activity intensity.
const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex: string) => channels(hex).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
export function contrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
export function activityColors(count: number, panel: string, accent: string) {
  const weight = count < 3 ? .35 : count < 6 ? .55 : count < 10 ? .8 : 1;
  const a = channels(accent), p = channels(panel);
  const background = "#" + a.map((v, i) => Math.round(v * weight + p[i] * (1 - weight)).toString(16).padStart(2, "0")).join("");
  const foreground = contrast(background, "#14241c") >= 4.5 ? "#14241c" : contrast(background, "#ffffff") >= 4.5 ? "#ffffff" : "#000000";
  return { background, foreground };
}
