/**
 * Centralized Map Tile & API Key configuration for all Leaflet maps in ALADA.
 * Reads `VITE_MAPS_API_KEY` (and optional `VITE_MAPS_TILE_URL`) from `.env.local`,
 * falling back cleanly to OpenStreetMap when no custom tile URL template is set.
 */
export const MAPS_API_KEY = (import.meta.env.VITE_MAPS_API_KEY as string | undefined)?.trim() || '';

export function getMapTileLayerProps(): { url: string; attribution: string } {
  const customTemplate = (import.meta.env.VITE_MAPS_TILE_URL as string | undefined)?.trim();
  if (customTemplate) {
    return {
      url: customTemplate.replace('{apiKey}', encodeURIComponent(MAPS_API_KEY)),
      attribution: '&copy; ALADA Map Provider &copy; OpenStreetMap',
    };
  }
  return {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap',
  };
}
