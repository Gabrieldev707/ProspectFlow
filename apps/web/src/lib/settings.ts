const PROSPECTING_PREFERENCES_KEY = "prospectflow.prospecting-preferences";

export interface ProspectingPreferences {
  country: string;
  state: string;
  city: string;
  radiusKm: number;
  maxResults: number;
}

export const DEFAULT_PROSPECTING_PREFERENCES: ProspectingPreferences = {
  country: "Brasil",
  state: "São Paulo",
  city: "",
  radiusKm: 10,
  maxResults: 60
};

export function loadProspectingPreferences(): ProspectingPreferences {
  try {
    const raw = localStorage.getItem(PROSPECTING_PREFERENCES_KEY);
    if (!raw) return DEFAULT_PROSPECTING_PREFERENCES;

    const stored = JSON.parse(raw) as Partial<ProspectingPreferences>;
    return {
      country: typeof stored.country === "string" ? stored.country : DEFAULT_PROSPECTING_PREFERENCES.country,
      state: typeof stored.state === "string" ? stored.state : DEFAULT_PROSPECTING_PREFERENCES.state,
      city: typeof stored.city === "string" ? stored.city : DEFAULT_PROSPECTING_PREFERENCES.city,
      radiusKm:
        typeof stored.radiusKm === "number" && stored.radiusKm >= 1 && stored.radiusKm <= 100
          ? stored.radiusKm
          : DEFAULT_PROSPECTING_PREFERENCES.radiusKm,
      maxResults:
        typeof stored.maxResults === "number" && stored.maxResults >= 1 && stored.maxResults <= 60
          ? stored.maxResults
          : DEFAULT_PROSPECTING_PREFERENCES.maxResults
    };
  } catch {
    return DEFAULT_PROSPECTING_PREFERENCES;
  }
}

export function saveProspectingPreferences(preferences: ProspectingPreferences): void {
  localStorage.setItem(PROSPECTING_PREFERENCES_KEY, JSON.stringify(preferences));
}

export function resetProspectingPreferences(): ProspectingPreferences {
  localStorage.removeItem(PROSPECTING_PREFERENCES_KEY);
  return DEFAULT_PROSPECTING_PREFERENCES;
}
