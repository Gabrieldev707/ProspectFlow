import { loadEnv } from "@prospectflow/config";
import { type PlacesProvider } from "@prospectflow/shared";
import { GooglePlacesProvider } from "./google-places-provider.js";
import { MockPlacesProvider } from "./mock-places-provider.js";

let provider: PlacesProvider | null = null;

export function getPlacesProvider(): PlacesProvider {
  if (!provider) {
    const env = loadEnv();
    provider =
      env.PLACES_PROVIDER === "google"
        ? new GooglePlacesProvider(env.GOOGLE_PLACES_API_KEY)
        : new MockPlacesProvider();
  }
  return provider;
}
