/** Closed circular ring around a lon/lat (canopy fallback / OSM trees). */
export function circleRing(
  lon: number,
  lat: number,
  radiusM: number,
  steps = 16,
): [number, number][] {
  const r = Math.max(1.6, radiusM);
  const dLat = r / 111_320;
  const dLon = r / (111_320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    ring.push([lon + Math.cos(a) * dLon, lat + Math.sin(a) * dLat]);
  }
  return ring;
}
