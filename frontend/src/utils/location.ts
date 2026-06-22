import * as Location from 'expo-location';
import { Platform, Linking } from 'react-native';

export type Coords = { latitude: number; longitude: number };

let lastCoords: Coords | null = null;
export const getCachedCoords = () => lastCoords;

export async function ensureLocationPermission(): Promise<{
  granted: boolean;
  canAskAgain: boolean;
}> {
  if (Platform.OS === 'web') {
    // Web uses navigator.geolocation prompt automatically
    return { granted: true, canAskAgain: true };
  }
  const existing = await Location.getForegroundPermissionsAsync();
  if (existing.status === 'granted') return { granted: true, canAskAgain: existing.canAskAgain };
  if (!existing.canAskAgain) return { granted: false, canAskAgain: false };
  const req = await Location.requestForegroundPermissionsAsync();
  return { granted: req.status === 'granted', canAskAgain: req.canAskAgain };
}

export async function getCurrentLocation(): Promise<Coords | null> {
  try {
    if (Platform.OS === 'web') {
      return await new Promise<Coords | null>((resolve) => {
        if (!('geolocation' in navigator)) return resolve(null);
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const c = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
            lastCoords = c;
            resolve(c);
          },
          () => resolve(null),
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
        );
      });
    }
    const perm = await ensureLocationPermission();
    if (!perm.granted) return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const c = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    lastCoords = c;
    return c;
  } catch {
    return null;
  }
}

export function openAppSettings() {
  Linking.openSettings().catch(() => {});
}

const R_KM = 6371;
const toRad = (d: number) => (d * Math.PI) / 180;

export function distanceKm(a: Coords, b: Coords): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.sqrt(h));
}

export function estimateRoutes(km: number) {
  // Walking ~5 km/h, urban driving ~30 km/h, transit ~22 km/h + 8 min wait
  return {
    walking: Math.max(1, Math.round((km / 5) * 60)),
    driving: Math.max(1, Math.round((km / 30) * 60)),
    transit: Math.max(1, Math.round((km / 22) * 60) + 8),
    km,
  };
}
