"use client";

import { cn } from "@/lib/utils";

export type TSButtonGroupOption<T extends string = string> = {
  value: T;
  label: string;
};

type TSButtonGroupProps<T extends string = string> = {
  value: T;
  onChange: (value: T) => void;
  options: readonly TSButtonGroupOption<T>[];
  /** Stretch to parent width with equal-width options */
  fill?: boolean;
  className?: string;
  "aria-label"?: string;
};

/**
 * Segmented button group — Figma `Group button examples` `2610:1531`.
 * Active: brand-soft + brand text. Inactive: white + secondary text.
 */
export function TSButtonGroup<T extends string = string>({
  value,
  onChange,
  options,
  fill = false,
  className,
  "aria-label": ariaLabel,
}: TSButtonGroupProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "border-stroke-light inline-flex overflow-hidden rounded-sm border",
        fill && "flex w-full",
        className,
      )}
    >
      {options.map((option, index) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "text-caption tracking-(--tracking-caption) leading-(--leading-caption) px-xs py-xs whitespace-nowrap font-normal transition-colors",
              fill && "flex-1",
              index > 0 && "border-stroke-light border-l",
              selected
                ? "bg-background-brand-soft text-text-brand"
                : "bg-background-white text-text-secondary hover:bg-background-light",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
