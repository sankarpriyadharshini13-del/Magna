"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CheckIcon, ChevronIcon } from "@/components/ui/Icons";

/**
 * Custom accessible listbox dropdown matching the storefront pill aesthetic.
 * Replaces native `<select>` where OS-rendered option menus look out of place.
 */
export default function SelectDropdown({
  id,
  labelId,
  value,
  options,
  onChange,
  className = "",
}: {
  id?: string;
  labelId?: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, options.indexOf(value)));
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
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const openMenu = () => {
    const selectedIdx = options.indexOf(value);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
    setOpen(true);
  };

  const selectOption = (option: string) => {
    onChange(option);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setActiveIndex((prev) => Math.min(prev + 1, options.length - 1));
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        setActiveIndex((prev) => Math.max(prev - 1, 0));
      }
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else if (options[activeIndex] != null) {
        selectOption(options[activeIndex]);
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={labelId ? `${labelId} ${id}` : undefined}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        className={`focus-ring flex h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-full border bg-white px-4 text-sm font-semibold text-forest shadow-sm transition-all ${
          open ? "border-clay ring-4 ring-clay/15" : "border-forest/15 hover:border-forest/30"
        }`}
      >
        <span className="truncate">{value}</span>
        <ChevronIcon
          width={16}
          height={16}
          className={`shrink-0 transition-transform duration-200 ${open ? "rotate-180 text-clay" : "text-ink/55"}`}
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          className="absolute left-0 right-0 top-full z-30 mt-2 max-h-60 overflow-auto rounded-2xl border border-forest/10 bg-white p-1.5 shadow-lift"
        >
          {options.map((option, index) => {
            const isSelected = option === value;
            const isActive = index === activeIndex;
            return (
              <li key={option} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => selectOption(option)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors ${
                    isSelected
                      ? "bg-leaf/15 font-semibold text-forest"
                      : isActive
                        ? "bg-sand/70 font-medium text-forest"
                        : "font-medium text-ink/80 hover:bg-sand/60 hover:text-forest"
                  }`}
                >
                  <span className="truncate">{option}</span>
                  {isSelected && <CheckIcon width={15} height={15} className="shrink-0 text-leaf" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
