const KEY = "imta-utm";
const params = { utmSource: "utm_source", utmMedium: "utm_medium", utmCampaign: "utm_campaign" } as const;

export type Utm = { utmSource?: string; utmMedium?: string; utmCampaign?: string };

function fromUrl(): Utm {
  const search = new URLSearchParams(window.location.search);
  const utm: Utm = {};
  for (const [key, param] of Object.entries(params)) {
    const value = search.get(param)?.trim().slice(0, 150);
    if (value) utm[key as keyof Utm] = value;
  }
  return utm;
}

/** Remembers the landing link's UTM tags for this tab, so they survive clicks before the form. */
export function captureUtm(): void {
  const utm = fromUrl();
  if (Object.keys(utm).length === 0) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(utm));
  } catch {
    // Storage blocked: the current URL's tags are still read at submit.
  }
}

export function readUtm(): Utm {
  const utm = fromUrl();
  if (Object.keys(utm).length > 0) return utm;
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
    if (typeof stored !== "object" || stored === null) return {};
    return Object.fromEntries(
      Object.entries(stored).filter(([key, value]) => key in params && typeof value === "string"),
    ) as Utm;
  } catch {
    return {};
  }
}
