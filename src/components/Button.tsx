import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../lib/cn";

type Variant = "primary" | "secondary" | "ghost";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

const base =
  "inline-flex items-center justify-center gap-2 rounded-button px-6 py-3 " +
  "font-sans font-medium transition duration-200 ease-standard cursor-pointer " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus " +
  "disabled:cursor-not-allowed disabled:bg-grey-20 disabled:text-grey-50 disabled:shadow-none";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-white shadow-1 hover:brightness-110 active:brightness-90",
  secondary: "bg-surface text-ink border border-line hover:border-ink-soft active:border-ink",
  ghost: "px-3 py-2 text-ink-soft hover:text-ink hover:bg-accent-soft disabled:bg-transparent",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", className, type = "button", ...props }, ref) => (
    <button ref={ref} type={type} className={cn(base, variants[variant], className)} {...props} />
  ),
);
Button.displayName = "Button";
