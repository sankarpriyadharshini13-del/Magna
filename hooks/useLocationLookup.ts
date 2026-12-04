"use client";

import { useCallback, useEffect, useState } from "react";

export interface CountryOption {
  code: string;
  name: string;
}

export const DEFAULT_INDIA: CountryOption = { code: "IN", name: "India" };

let cachedCountries: CountryOption[] | null = null;
const statesCache = new Map<string, string[]>();
const citiesCache = new Map<string, string[]>();

export async function fetchCountriesList(): Promise<CountryOption[]> {
  if (cachedCountries) return cachedCountries;
  const res = await fetch("/api/locations/countries");
  if (!res.ok) return [DEFAULT_INDIA];
  const data = (await res.json().catch(() => null)) as { countries?: CountryOption[] } | null;
  if (Array.isArray(data?.countries) && data.countries.length > 0) {
    cachedCountries = data.countries;
    return cachedCountries;
  }
  return [DEFAULT_INDIA];
}

export function useLocationLookup({
  enabled = true,
  country,
  stateName,
  pincode,
  onCountryFound,
  onCityFound,
  onStateFound,
}: {
  enabled?: boolean;
  country: CountryOption;
  stateName: string;
  pincode: string;
  onCountryFound?: (country: CountryOption) => void;
  onCityFound: (city: string) => void;
  onStateFound: (state: string) => void;
}) {
  const [stateOptions, setStateOptions] = useState<string[]>([]);
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [statesLoading, setStatesLoading] = useState(false);
  const [citiesLoading, setCitiesLoading] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<"" | "loading" | "found" | "missing">("");

  useEffect(() => {
    if (!enabled) return;
    const countryName = country.name.trim();
    const countryCode = country.code.trim().toUpperCase();
    if (!countryName && !countryCode) {
      setStateOptions([]);
      return;
    }
    const cacheKey = countryCode || countryName.toLowerCase();
    const cached = statesCache.get(cacheKey);
    if (cached) {
      setStateOptions(cached);
      return;
    }
    let alive = true;
    const timer = setTimeout(async () => {
      setStatesLoading(true);
      try {
        const params = new URLSearchParams({ country: countryName || "India" });
        if (countryCode) params.set("code", countryCode);
        const res = await fetch(`/api/locations/states?${params.toString()}`);
        const data = (await res.json().catch(() => null)) as { states?: string[] } | null;
        const list = res.ok && Array.isArray(data?.states) ? data.states : [];
        if (list.length) statesCache.set(cacheKey, list);
        if (alive) setStateOptions(list);
      } catch {
        if (alive) setStateOptions([]);
      } finally {
        if (alive) setStatesLoading(false);
      }
    }, countryCode === "IN" ? 0 : 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [country.code, country.name, enabled]);

  useEffect(() => {
    if (!enabled || statesLoading) return;
    const countryName = country.name.trim();
    const countryCode = country.code.trim().toUpperCase();
    const state = stateName.trim();
    if ((!countryName && !countryCode) || (stateOptions.length > 0 && state.length < 2)) {
      setCityOptions([]);
      return;
    }
    const cacheKey = `${countryCode || countryName.toLowerCase()}::${state.toLowerCase()}`;
    const cached = citiesCache.get(cacheKey);
    if (cached) {
      setCityOptions(cached);
      return;
    }
    let alive = true;
    const timer = setTimeout(async () => {
      setCitiesLoading(true);
      try {
        const params = new URLSearchParams({ country: countryName || "India", state });
        if (countryCode) params.set("code", countryCode);
        const res = await fetch(`/api/locations/cities?${params.toString()}`);
        const data = (await res.json().catch(() => null)) as { cities?: string[] } | null;
        const list = res.ok && Array.isArray(data?.cities) ? data.cities : [];
        if (list.length) citiesCache.set(cacheKey, list);
        if (alive) setCityOptions(list);
      } catch {
        if (alive) setCityOptions([]);
      } finally {
        if (alive) setCitiesLoading(false);
      }
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [country.code, country.name, stateName, stateOptions.length, statesLoading, enabled]);

  const lookupPincode = useCallback(async () => {
    const pin = pincode.trim();
    const code = country.code.trim().toUpperCase();
    if (!pin) return;
    if (code === "IN" && !/^\d{6}$/.test(pin)) return;
    if (!code && !/^\d{5,6}$/.test(pin)) return;
    if (!/^[A-Za-z0-9][A-Za-z0-9 -]{1,11}$/.test(pin)) return;

    setLookupStatus("loading");
    try {
      const params = new URLSearchParams({ pin });
      if (code) params.set("country", code);
      const res = await fetch(`/api/locations/pincode?${params.toString()}`);
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        country?: string;
        countryCode?: string;
        city?: string;
        state?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setLookupStatus("missing");
        return;
      }
      if (!code && data.country && data.countryCode && onCountryFound) {
        onCountryFound({ code: data.countryCode, name: data.country });
      }
      if (data.state) {
        onStateFound(data.state);
        setStateOptions((cur) => (data.state && !cur.includes(data.state) ? [data.state, ...cur] : cur));
      }
      if (data.city) {
        onCityFound(data.city);
        setCityOptions((cur) => (data.city && !cur.includes(data.city) ? [data.city, ...cur] : cur));
      }
      setLookupStatus("found");
    } catch {
      setLookupStatus("missing");
    }
  }, [country.code, onCityFound, onCountryFound, onStateFound, pincode]);

  // Auto-lookup PIN / postal codes as the user types (works even before Country is picked for 5/6-digit codes).
  useEffect(() => {
    const code = country.code.trim().toUpperCase();
    const pin = pincode.trim();
    if (!enabled) return;
    if (!code) {
      if (!/^\d{5,6}$/.test(pin)) return;
    } else if (code === "IN") {
      if (!/^\d{6}$/.test(pin)) return;
    } else if (!/^[A-Za-z0-9][A-Za-z0-9 -]{2,11}$/.test(pin)) {
      return;
    }
    const timer = setTimeout(() => {
      void lookupPincode();
    }, code === "IN" ? 350 : 500);
    return () => clearTimeout(timer);
  }, [country.code, enabled, lookupPincode, pincode]);

  return {
    stateOptions,
    setStateOptions,
    cityOptions,
    setCityOptions,
    statesLoading,
    citiesLoading,
    lookupStatus,
    setLookupStatus,
    lookupPincode,
  };
}
