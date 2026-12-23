export const neutralCorrection = {
  exposure: 0, contrast: 0, shadows: 0, highlights: 0,
  temperature: 0, tint: 0, saturation: 0,
};
export type WheelPoint = {x: number; y: number};
export type WheelKey = 'shadowWheel' | 'midtoneWheel' | 'highlightWheel';
export type ColorCorrection = typeof neutralCorrection & Partial<Record<WheelKey, WheelPoint>>;

// The wheel starts at red (12 o'clock) and turns clockwise. Remove the
// luminance component so the wheel changes hue without acting as exposure.
function wheelOffset(point?: WheelPoint) {
  if (!point) return [0, 0, 0];
  const {x, y} = point;
  const strength = Math.min(1, Math.hypot(x, y)) * 80;
  const hue = Math.atan2(x, -y) * 3 / Math.PI;
  const channel = (shift: number) => {
    const distance = Math.abs((hue + shift + 9) % 6 - 3);
    return strength * Math.max(0, Math.min(1, 2 - distance));
  };
  const r = channel(0), g = channel(-2), b = channel(-4);
  const luma = .2126 * r + .7152 * g + .0722 * b;
  return [r - luma, g - luma, b - luma];
}

// Compute the exposure transfer curve once per frame, in linear light.
function exposureCurve(stops: number) {
  const gain = 2 ** stops;
  return Float32Array.from({length: 256}, (_, i) => {
    if (!stops) return i;
    const v = i / 255;
    const linear = gain * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return 255 * (linear <= .0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - .055);
  });
}

export function correctColor(ctx: CanvasRenderingContext2D, settings: ColorCorrection, mix: number) {
  if (!mix) return;
  const {shadowWheel, midtoneWheel, highlightWheel, ...basic} = settings;
  const grading = [shadowWheel, midtoneWheel, highlightWheel].some(p => p && (p.x || p.y));
  if (!grading && !Object.values(basic).some(Boolean)) return;
  const low = wheelOffset(shadowWheel), mid = wheelOffset(midtoneWheel), high = wheelOffset(highlightWheel);
  const {width, height} = ctx.canvas;
  const frame = ctx.getImageData(0, 0, width, height);
  const pixels = frame.data;
  const curve = exposureCurve(settings.exposure);
  const contrast = 1 + settings.contrast / 100;
  const saturation = 1 + settings.saturation / 100;
  const warmth = settings.temperature * .38, tint = settings.tint * .25;
  const shadows = settings.shadows * .8, highlights = settings.highlights * .8;
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    const r = curve[pixels[i]] + warmth + tint;
    const g = curve[pixels[i + 1]] - tint;
    const b = curve[pixels[i + 2]] - warmth + tint;
    const y = .2126 * r + .7152 * g + .0722 * b;
    const x = Math.max(0, Math.min(1, y / 255));
    // Smoothly split tonal adjustments around the midtones.
    const light = x * x * (3 - 2 * x);
    const tone = (y - 127.5) * contrast + 127.5 + shadows * (1 - light) + highlights * light;
    let red = tone + (r - y) * saturation;
    let green = tone + (g - y) * saturation;
    let blue = tone + (b - y) * saturation;
    if (grading) {
      // Smooth crossfade between adjacent ranges, using the same luma for all three.
      const edge = x < .5 ? low : high;
      const d = Math.abs(2 * x - 1);
      const weight = d * d * (3 - 2 * d);
      red += mid[0] + weight * (edge[0] - mid[0]);
      green += mid[1] + weight * (edge[1] - mid[1]);
      blue += mid[2] + weight * (edge[2] - mid[2]);
    }
    pixels[i] += mix * (red - pixels[i]);
    pixels[i + 1] += mix * (green - pixels[i + 1]);
    pixels[i + 2] += mix * (blue - pixels[i + 2]);
  }
  ctx.putImageData(frame, 0, 0);
}
