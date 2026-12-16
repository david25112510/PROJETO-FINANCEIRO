import { ButtonHTMLAttributes, forwardRef } from "react";
import { Spinner } from "@/components/ui/Spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
};

const variantClasses: Record<Variant, string> = {
  primary: "bg-gradient-to-r from-[#0e7490] to-navy-600 text-white shadow-[0_10px_24px_-14px_rgba(6,182,212,.7)] hover:from-navy-600 hover:to-[#0e7490] focus-visible:outline-aqua-400",
  secondary:
    "bg-surface text-graphite-800 border border-graphite-200 shadow-sm hover:bg-graphite-50 focus-visible:outline-aqua-500",
  ghost: "bg-transparent text-graphite-600 hover:bg-graphite-100 focus-visible:outline-aqua-500",
  danger: "bg-danger-500 text-white hover:bg-[#b91c1c] focus-visible:outline-danger-500",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", loading = false, disabled, className = "", children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-60 enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 ${variantClasses[variant]} ${className}`}
        {...props}
      >
        {loading && <Spinner size={16} />}
        {children}
      </button>
    );
  },
);

Button.displayName = "Button";
