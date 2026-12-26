export interface HeroHotspot {
  id: string;
  type: 'gate' | 'camera' | 'light' | 'ac' | 'wifi' | 'tv';
  label: string;
  x: number;
  y: number;
  diameterPx: number;
  targetNav: string;
  targetSubTab?: string;
}

/**
 * Coordinates (%) calibrated to public/ui/house-hero.webp per 03_Implementation/HOTSPOTS.json.
 * Device bindings are resolved dynamically at runtime — never hardcoded.
 */
export const DEFAULT_HOTSPOTS: HeroHotspot[] = [
  { id: 'gate-main', type: 'gate', label: 'Cổng chính', x: 19.7, y: 72.8, diameterPx: 62, targetNav: 'smart_gate' },
  { id: 'camera-left', type: 'camera', label: 'Camera sân', x: 33.1, y: 49.1, diameterPx: 46, targetNav: 'camera' },
  { id: 'camera-roof', type: 'camera', label: 'Camera mái', x: 41.2, y: 22.7, diameterPx: 50, targetNav: 'camera' },
  { id: 'light-front', type: 'light', label: 'Chiếu sáng', x: 48.8, y: 59.9, diameterPx: 54, targetNav: 'automation', targetSubTab: 'smart_light' },
  { id: 'air-conditioner', type: 'ac', label: 'Điều hòa', x: 54.8, y: 31.2, diameterPx: 60, targetNav: 'smart_ac' },
  { id: 'wifi-main', type: 'wifi', label: 'Mạng Wi-Fi', x: 77.5, y: 21.0, diameterPx: 52, targetNav: 'network' },
  { id: 'tv-living', type: 'tv', label: 'Tivi phòng khách', x: 75.5, y: 50.9, diameterPx: 60, targetNav: 'tv_manager' },
  { id: 'camera-right', type: 'camera', label: 'Camera gara', x: 94.5, y: 38.6, diameterPx: 48, targetNav: 'camera' },
];
