/**
 * @deprecated Esri ImageServer intelligence paths were replaced by
 * Microsoft Planetary Computer mosaics in `src/lib/planetary/computer.ts`.
 * Kept as a thin re-export so older imports keep typechecking.
 */
export {
  planetaryIntelligenceLayer as imagerySpecForMode,
} from "@/lib/planetary/computer";
