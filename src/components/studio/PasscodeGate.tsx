"use client";

import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";

interface PasscodeGateProps {
  title: string;
  subtitle: string;
  buttonLabel: string;
  passcode: string;
  onPasscodeChange: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  authConfigured: boolean;
  authError: string;
  showBackToStudio?: boolean;
}

export function PasscodeGate({
  title,
  subtitle,
  buttonLabel,
  passcode,
  onPasscodeChange,
  onSubmit,
  authConfigured,
  authError,
  showBackToStudio = false,
}: PasscodeGateProps) {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-xl border border-white/15 bg-panel p-7 space-y-5 shadow-2xl"
      >
        <div className="flex items-start gap-3.5">
          <div className="h-10 w-10 rounded-lg bg-surface border border-white/10 flex items-center justify-center text-tungsten shrink-0">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight text-white">
              {title}
            </h1>
            <p className="text-xs text-[#a1a7b3] mt-0.5 leading-relaxed">
              {subtitle}
            </p>
          </div>
        </div>

        {!authConfigured && (
          <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300 leading-relaxed">
            Server auth env vars are missing. Configure{" "}
            <code className="font-mono text-red-200">ADMIN_PASSCODE</code> and{" "}
            <code className="font-mono text-red-200">AUTH_SECRET</code> (16+
            characters) before signing in.
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="studio-passcode"
            className="block text-xs font-medium text-[#a1a7b3]"
          >
            Access Passcode
          </label>
          <input
            id="studio-passcode"
            type="password"
            value={passcode}
            onChange={(e) => onPasscodeChange(e.target.value)}
            placeholder="Enter studio passcode"
            autoComplete="current-password"
            className="w-full rounded-md bg-inputbg border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten transition-colors"
            required
          />
          {authError && (
            <p className="text-xs text-red-400 pt-1">{authError}</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          {showBackToStudio ? (
            <Link
              href="/"
              className="text-xs text-[#a1a7b3] hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Studio
            </Link>
          ) : (
            <span className="text-[11px] text-[#6b7280] font-mono">
              HTTP-only signed session
            </span>
          )}
          <button
            type="submit"
            disabled={!authConfigured}
            className="px-5 py-2.5 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            {buttonLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
