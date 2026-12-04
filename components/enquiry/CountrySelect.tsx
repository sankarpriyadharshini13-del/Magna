"use client";

import { useEffect, useState } from "react";
import { DEFAULT_INDIA, fetchCountriesList, type CountryOption } from "@/hooks/useLocationLookup";
import Combobox from "./Combobox";

export type Country = CountryOption;
export const DEFAULT_COUNTRY_CODE = DEFAULT_INDIA.code;

/**
 * Country field powered by the country-state-city package (/api/locations/countries).
 * Typing filters the full ISO 3166-1 list; picking a suggestion keeps its code so the PIN,
 * state and city lookups know which country to ask about.
 */
export default function CountrySelect({
  id,
  value,
  onChange,
  invalid = false,
  inputClassName,
}: {
  id: string;
  value: Country;
  onChange: (country: Country) => void;
  invalid?: boolean;
  inputClassName?: string;
}) {
  const [countries, setCountries] = useState<Country[]>([DEFAULT_INDIA]);

  useEffect(() => {
    let live = true;
    void fetchCountriesList().then((list) => {
      if (live) setCountries(list);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <Combobox
      id={id}
      value={value.name}
      options={countries.map((country) => country.name)}
      placeholder="Start typing a country"
      autoComplete="country-name"
      invalid={invalid}
      inputClassName={inputClassName}
      onChange={(text) => {
        const match = countries.find((country) => country.name.toLowerCase() === text.trim().toLowerCase());
        onChange(match ?? { code: "", name: text });
      }}
    />
  );
}
