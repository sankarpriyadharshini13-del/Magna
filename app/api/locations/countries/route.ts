import { Country } from "country-state-city";
import { json } from "@/lib/server/http";

export const revalidate = 86_400;

/**
 * Public: every country for the enquiry forms (GET /api/locations/countries).
 * Served from the bundled country-state-city dataset, so names and ISO codes are consistent
 * with the state / city lists and the picker never waits on an outside service.
 */
export async function GET() {
  const seen = new Set<string>();
  const countries = Country.getAllCountries()
    .map((country) => ({ code: country.isoCode, name: country.name.trim() }))
    .filter((country) => {
      const key = country.name.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return json({ countries });
}
