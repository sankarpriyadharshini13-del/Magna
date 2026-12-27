"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { CheckIcon, ChevronIcon } from "@/components/ui/Icons";

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

type Variant = "store" | "field" | "admin" | "admin-sm";

/**
 * Custom accessible listbox dropdown used across both the storefront and admin panel.
 * Replaces native `<select>` elements so option menus match the website UI on every OS/browser.
 */
export default function SelectDropdown({
  id,
  labelId,
  ariaLabel,
  value,
  options,
  onChange,
  placeholder = "Select…",
  disabled = false,
  invalid = false,
  variant = "store",
  className = "",
  style,
}: {
  id?: string;
  labelId?: string;
  ariaLabel?: string;
  value: string;
  options: readonly (string | SelectOption)[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  variant?: Variant;
  className?: string;
  style?: CSSProperties;
}) {
  const normalized = useMemo<SelectOption[]>(
    () =>
      options.map((opt) =>
        typeof opt === "string" ? { value: opt, label: opt } : opt,
      ),
    [options],
  );

  const selectedOption = normalized.find((o) => o.value === value);
  const displayLabel = selectedOption?.label ?? placeholder;
  const isPlaceholder = !selectedOption;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, normalized.findIndex((o) => o.value === value)),
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const firstEnabled = (start: number, step: 1 | -1) => {
    for (let i = start; i >= 0 && i < normalized.length; i += step) {
      if (!normalized[i].disabled) return i;
    }
    return -1;
  };

  const openMenu = () => {
    if (disabled) return;
    const selectedIdx = normalized.findIndex((o) => o.value === value && !o.disabled);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : Math.max(0, firstEnabled(0, 1)));
    setOpen(true);
  };

  const selectOption = (option: SelectOption) => {
    if (option.disabled) return;
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        const next = firstEnabled(activeIndex + 1, 1);
        if (next >= 0) setActiveIndex(next);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        const prev = firstEnabled(activeIndex - 1, -1);
        if (prev >= 0) setActiveIndex(prev);
      }
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      const first = firstEnabled(0, 1);
      if (first >= 0) setActiveIndex(first);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      const last = firstEnabled(normalized.length - 1, -1);
      if (last >= 0) setActiveIndex(last);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else if (normalized[activeIndex] && !normalized[activeIndex].disabled) {
        selectOption(normalized[activeIndex]);
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  const isAdmin = variant === "admin" || variant === "admin-sm";

  const triggerClass =
    variant === "store"
      ? `focus-ring flex h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-full border bg-white px-4 text-sm font-semibold text-forest shadow-sm transition-all disabled:cursor-not-allowed disabled:opacity-55 ${
          open ? "border-leaf ring-4 ring-leaf/15" : "border-forest/15 hover:border-forest/30"
        }`
      : variant === "field"
        ? `flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm transition-all outline-none disabled:cursor-not-allowed disabled:opacity-55 ${
            invalid
              ? "border-red-400 bg-red-50/40 ring-2 ring-red-200/70"
              : open
                ? "border-leaf bg-white ring-4 ring-leaf/15"
                : "border-forest/15 bg-cream/60 hover:border-forest/30 focus-visible:border-leaf focus-visible:bg-white focus-visible:ring-4 focus-visible:ring-leaf/15"
          } ${isPlaceholder ? "text-ink/45" : "text-ink font-medium"}`
        : `flex w-full cursor-pointer items-center justify-between gap-2 rounded-[9px] border bg-white px-3 text-left text-[13px] transition-all outline-none disabled:cursor-not-allowed disabled:opacity-55 ${
            variant === "admin-sm" ? "h-[34px]" : "h-[38px]"
          } ${
            invalid
              ? "border-red-400 ring-2 ring-red-200/70"
              : open
                ? "border-[#2f6f44] ring-2 ring-[#2f6f44]/15"
                : "border-[#d8d5c8] hover:border-[#b7b3a1] focus-visible:border-[#2f6f44] focus-visible:ring-2 focus-visible:ring-[#2f6f44]/15"
          } ${isPlaceholder ? "text-[#6f746b]" : "text-[#1b1a15] font-medium"}`;

  const menuClass = isAdmin
    ? "animate-pop-in absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-auto rounded-xl border border-[#d8d5c8] bg-white p-1 shadow-[0_12px_30px_-8px_rgba(20,38,24,0.22)]"
    : "animate-pop-in absolute left-0 right-0 top-full z-40 mt-2 max-h-60 overflow-auto rounded-2xl border border-forest/10 bg-white p-1.5 shadow-lift";

  return (
    <div ref={containerRef} className={`relative ${className}`} style={style}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-labelledby={labelId ? `${labelId} ${id}` : undefined}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        className={triggerClass}
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronIcon
          width={isAdmin ? 14 : 16}
          height={isAdmin ? 14 : 16}
          className={`shrink-0 transition-transform duration-200 ${
            open ? "rotate-180 text-leaf" : isAdmin ? "text-[#6f746b]" : "text-ink/55"
          }`}
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          aria-label={!labelId ? ariaLabel : undefined}
          className={menuClass}
        >
          {normalized.length === 0 ? (
            <li className="px-3 py-2 text-xs text-ink/50">No options</li>
          ) : (
            normalized.map((option, index) => {
              const isSelected = option.value === value;
              const isActive = index === activeIndex;
              return (
                <li key={`${option.value}-${index}`} role="option" aria-selected={isSelected} aria-disabled={option.disabled || undefined}>
                  <button
                    type="button"
                    tabIndex={-1}
                    disabled={option.disabled}
                    onMouseEnter={() => !option.disabled && setActiveIndex(index)}
                    onClick={() => selectOption(option)}
                    className={`flex w-full items-center justify-between gap-2 text-left transition-colors ${
                      isAdmin ? "rounded-lg px-2.5 py-2 text-[13px]" : "rounded-xl px-3.5 py-2.5 text-sm"
                    } ${
                      option.disabled
                        ? "cursor-not-allowed opacity-45"
                        : isSelected
                          ? "cursor-pointer bg-leaf/15 font-semibold text-forest"
                          : isActive
                            ? "cursor-pointer bg-sand/70 font-medium text-forest"
                            : "cursor-pointer font-medium text-ink/80 hover:bg-sand/60 hover:text-forest"
                    }`}
                  >
                    <span className="truncate">{option.label}</span>
                    {isSelected && <CheckIcon width={isAdmin ? 13 : 15} height={isAdmin ? 13 : 15} className="shrink-0 text-leaf" />}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
