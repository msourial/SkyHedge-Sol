import * as Location from "expo-location";
import { nearestCity, type HedgeCity } from "../../../shared/coingecko/cities.ts";

/** Asks for location permission, then snaps to New York, Toronto, or Montreal. */
export async function cityFromGps(): Promise<HedgeCity | null> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return nearestCity(pos.coords.latitude, pos.coords.longitude);
  } catch {
    return null;
  }
}
