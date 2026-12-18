import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * In-app Button — Figma Button set `2597:103808`.
 * Color + Size + Icon only; Initial/Hover via CSS (no `state` prop).
 */
export type TSButtonVariant =
  | "brand"
  | "secondary"
  | "dark"
  | "ghost"
  | "success"
  | "danger"
  /** Soft danger — Figma `Remove all Button` `2610:4899` */
  | "dangerSoft"
  | "warning"
  | "soft"
  /** @deprecated Prefer `brand` */
  | "primary"
  /** @deprecated Prefer `secondary` */
  | "outline";

export type TSButtonSize = "xs" | "sm" | "base" | "l";

type TSButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: TSButtonVariant;
  size?: TSButtonSize | "md";
  iconOnly?: boolean;
  children?: ReactNode;
};

type CanonicalVariant =
  | "brand"
  | "secondary"
  | "dark"
  | "ghost"
  | "success"
  | "danger"
  | "dangerSoft"
  | "warning"
  | "soft";

const VARIANT_ALIASES: Record<TSButtonVariant, CanonicalVariant> = {
  brand: "brand",
  primary: "brand",
  secondary: "secondary",
  outline: "secondary",
  dark: "dark",
  ghost: "ghost",
  success: "success",
  danger: "danger",
  dangerSoft: "dangerSoft",
  warning: "warning",
  soft: "soft",
};

const SIZE_ALIASES: Record<string, TSButtonSize> = {
  xs: "xs",
  sm: "sm",
  base: "base",
  md: "base",
  l: "l",
};

const base =
  "inline-flex items-center justify-center gap-xxs rounded-sm font-normal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-brand/30 disabled:cursor-not-allowed";

/** xs 26 · sm/base 36 · l 52 */
const sizeClasses: Record<TSButtonSize, string> = {
  xs: "h-[26px] px-xs py-xxs text-caption leading-(--leading-caption) tracking-(--tracking-caption)",
  sm: "h-9 px-s py-xs text-body-sm leading-(--leading-body-sm) tracking-(--tracking-body-sm)",
  base: "h-9 px-s py-xs text-body-sm leading-(--leading-body-sm) tracking-(--tracking-body-sm)",
  l: "h-[52px] px-s py-s text-body leading-(--leading-body) tracking-(--tracking-body)",
};

const sizeIconOnly: Record<TSButtonSize, string> = {
  xs: "size-[26px] p-0",
  sm: "size-9 p-0",
  base: "size-9 p-0",
  l: "size-[52px] p-0",
};

const variantClasses: Record<CanonicalVariant, string> = {
  brand: cn(
    "bg-background-brand text-text-white",
    "hover:bg-background-brand-hover",
    "disabled:bg-background-light disabled:text-text-tertiary disabled:hover:bg-background-light",
  ),
  secondary: cn(
    "border-stroke-light bg-background-white text-text-primary border",
    "hover:border-stroke-dark",
    "disabled:text-text-tertiary disabled:hover:border-stroke-light",
  ),
  dark: cn(
    "bg-background-dark text-text-white",
    "hover:bg-primary-deep-violet",
    "disabled:bg-background-light disabled:text-text-tertiary disabled:hover:bg-background-light",
  ),
  ghost: cn(
    "bg-transparent text-text-primary",
    "hover:bg-background-light",
    "disabled:text-text-tertiary disabled:hover:bg-transparent",
  ),
  success: cn(
    "bg-green-700 text-text-white",
    "hover:bg-green-800",
    "disabled:bg-background-light disabled:text-text-tertiary disabled:hover:bg-background-light",
  ),
  danger: cn(
    "bg-red-600 text-text-white",
    "hover:bg-red-800",
    "disabled:bg-background-light disabled:text-text-tertiary disabled:hover:bg-background-light",
  ),
  dangerSoft: cn(
    "bg-background-danger text-text-danger",
    "hover:bg-red-100",
    "disabled:bg-background-light disabled:text-text-tertiary disabled:hover:bg-background-light",
  ),
  warning: cn(
    "bg-yellow-600 text-text-white",
    "hover:bg-yellow-800",
    "disabled:bg-background-light disabled:text-text-tertiary disabled:hover:bg-background-light",
  ),
  soft: cn(
    "bg-background-light text-text-tertiary cursor-not-allowed",
    "hover:bg-background-light",
  ),
};

export const TSButton = forwardRef<HTMLButtonElement, TSButtonProps>(
  function TSButton(
    {
      variant = "brand",
      size = "base",
      iconOnly = false,
      type = "button",
      className,
      disabled,
      children,
      ...props
    },
    ref,
  ) {
    const canonical = VARIANT_ALIASES[variant] ?? "brand";
    const resolvedSize = SIZE_ALIASES[size] ?? "base";
    const resolvedVariant =
      disabled && canonical === "brand" ? "soft" : canonical;

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        className={cn(
          base,
          iconOnly ? sizeIconOnly[resolvedSize] : sizeClasses[resolvedSize],
          variantClasses[resolvedVariant],
          className,
        )}
        {...props}
      >
        {children}
      </button>
    );
  },
);
