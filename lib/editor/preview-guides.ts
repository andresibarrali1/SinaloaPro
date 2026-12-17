export const guidePositions = [0, 1/3, .5, 2/3, 1];
export type GuideMatch = { guide: number; anchor: number; offset: number };

// Las coordenadas son del proyecto. La atracción se mide en píxeles de pantalla,
// para conservar el mismo tacto al cambiar el zoom o el tamaño del monitor.
export function snapAxis(min: number, max: number, length: number, perPixel: number, previous?: GuideMatch) {
  const anchors = [(min + max) / 2, min, max];
  // En monitores pequeños un borde puede alcanzar un tercio justo antes de
  // centrar el elemento. El centro del fotograma tiene prioridad en esa zona.
  const centerOffset = length / 2 - anchors[0];
  if (Math.abs(centerOffset) <= 14 * perPixel) return { guide: .5, anchor: 0, offset: centerOffset };
  if (previous) {
    const { guide, anchor } = previous;
    const offset = guide * length - anchors[anchor];
    if (Math.abs(offset) <= 21 * perPixel) return { guide, anchor, offset };
  }
  let best: GuideMatch | undefined;
  for (const [anchor, value] of anchors.entries()) {
    for (const guide of guidePositions) {
      const offset = guide * length - value;
      if (Math.abs(offset) <= 14 * perPixel && (!best || Math.abs(offset) < Math.abs(best.offset))) {
        best = { guide, anchor, offset };
      }
    }
  }
  return best;
}
