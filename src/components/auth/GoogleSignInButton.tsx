import { ArrowRight, Loader2 } from "lucide-react";

interface GoogleSignInButtonProps {
  isSigningIn: boolean;
  onSignIn: () => void;
  variant?: "primary" | "gradient";
  size?: "default" | "compact";
  className?: string;
}

/**
 * Reusable Google OAuth sign-in trigger shared across landing page CTAs.
 */
export function GoogleSignInButton({
  isSigningIn,
  onSignIn,
  variant = "primary",
  size = "default",
  className = "",
}: GoogleSignInButtonProps) {
  const isGradient = variant === "gradient";
  const isCompact = size === "compact";

  return (
    <button
      type="button"
      onClick={onSignIn}
      disabled={isSigningIn}
      className={`font-display font-bold transition flex items-center justify-center cursor-pointer active:scale-[0.99] disabled:opacity-75 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#ff5864] focus-visible:outline-offset-2 ${
        isCompact
          ? "min-h-9 px-3.5 py-1.5 rounded-xl text-xs gap-2"
          : "w-full min-h-12 py-3.5 px-5 rounded-2xl text-sm gap-3"
      } ${
        isGradient
          ? "bg-linear-to-r from-[#fd297b] via-[#ff5864] to-[#ff655b] hover:opacity-95 text-white shadow-lg shadow-[#ff5864]/25"
          : "bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 shadow-sm hover:shadow-md"
      } ${className}`}
    >
      {isSigningIn ? (
        <>
          <Loader2
            className={`w-4 h-4 animate-spin shrink-0 ${
              isGradient ? "text-white" : "text-[#ff5864]"
            }`}
            aria-hidden="true"
          />
          <span>
            {isCompact ? "Connecting..." : "Connecting with Google..."}
          </span>
        </>
      ) : (
        <>
          <svg
            className={`${isCompact ? "w-4 h-4" : "w-5 h-5"} shrink-0`}
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              fill={isGradient ? "#FFFFFF" : "#4285F4"}
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill={isGradient ? "rgba(255,255,255,0.92)" : "#34A853"}
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill={isGradient ? "rgba(255,255,255,0.85)" : "#FBBC05"}
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill={isGradient ? "rgba(255,255,255,0.92)" : "#EA4335"}
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>{isCompact ? "Sign in" : "Sign in with Google"}</span>
          {!isCompact && (
            <ArrowRight
              className={`w-4 h-4 shrink-0 ${
                isGradient ? "text-white/85" : "text-slate-400"
              }`}
              aria-hidden="true"
            />
          )}
        </>
      )}
    </button>
  );
}
