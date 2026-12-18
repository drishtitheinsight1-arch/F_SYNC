"use client";

import { useCallback, useRef, useState } from "react";
import {
  ArrowDownToLine,
  File as FileIcon,
  KeyRound,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { formatBytes } from "@/lib/constants";
import { CountdownRing } from "./CountdownRing";

interface FoundTransfer {
  code: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  expiresAt: string;
  downloadCount: number;
}

export function ReceivePanel() {
  const [digits, setDigits] = useState<string[]>(["", "", "", ""]);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<FoundTransfer | null>(null);

  const lookupCode = useCallback(async (fullCode: string) => {
    if (!/^\d{4}$/.test(fullCode)) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/transfers/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: fullCode }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFound(null);
        throw new Error(data.error || "Transfer not found.");
      }

      setFound(data as FoundTransfer);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify code.");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleDigitChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    setError(null);

    if (!clean) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }

    // Handle multi-digit paste or fast mobile autofill
    if (clean.length > 1) {
      const chars = clean.slice(0, 4).split("");
      const next = ["", "", "", ""];
      chars.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setDigits(next);
      const focusIdx = Math.min(3, chars.length - 1);
      inputRefs.current[focusIdx]?.focus();
      if (chars.length === 4) {
        void lookupCode(next.join(""));
      }
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);

    if (index < 3) {
      inputRefs.current[index + 1]?.focus();
    }

    if (next.every((d) => d !== "")) {
      void lookupCode(next.join(""));
    }
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < 3) {
      inputRefs.current[index + 1]?.focus();
    } else if (event.key === "Enter" && digits.every((d) => d !== "")) {
      void lookupCode(digits.join(""));
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4);
    if (!pasted) return;
    event.preventDefault();
    const next = ["", "", "", ""];
    pasted.split("").forEach((ch, idx) => {
      next[idx] = ch;
    });
    setDigits(next);
    setError(null);
    if (pasted.length === 4) {
      inputRefs.current[3]?.focus();
      void lookupCode(pasted);
    } else {
      inputRefs.current[pasted.length]?.focus();
    }
  };

  const handleDownload = async () => {
    if (!found || downloading) return;
    setDownloading(true);
    setError(null);

    try {
      const res = await fetch("/api/transfers/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: found.code }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 410 || res.status === 404) {
          setFound(null);
        }
        throw new Error(data.error || "Could not start download.");
      }

      setFound((prev) =>
        prev ? { ...prev, downloadCount: data.downloadCount } : prev
      );

      const anchor = document.createElement("a");
      anchor.href = data.downloadUrl;
      anchor.download = data.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed.");
    } finally {
      setDownloading(false);
    }
  };

  const resetReceive = () => {
    setFound(null);
    setError(null);
    setDigits(["", "", "", ""]);
    setTimeout(() => inputRefs.current[0]?.focus(), 50);
  };

  if (found) {
    return (
      <div className="space-y-6">
        {error && (
          <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs sm:text-sm font-medium text-rose-100">
            {error}
          </div>
        )}

        <div className="glass-subcard rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400/25 via-indigo-500/25 to-amber-400/20 border border-white/15">
                <FileIcon className="h-5.5 w-5.5 text-cyan-200" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-base sm:text-lg font-extrabold text-white">
                  {found.fileName}
                </p>
                <p className="text-xs font-semibold text-white/60">
                  {formatBytes(found.fileSize)} • Code{" "}
                  <span className="font-mono text-amber-200">{found.code}</span>
                  {found.downloadCount > 0 && ` • ${found.downloadCount} downloaded`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetReceive}
              className="shrink-0 rounded-xl border border-white/15 bg-white/8 p-2 text-white/70 transition hover:bg-white/15 hover:text-white"
              title="Enter another code"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-3">
            <CountdownRing
              expiresAt={found.expiresAt}
              compact
              onExpire={() => {
                setFound(null);
                setError("This 10-minute transfer expired and was automatically deleted.");
              }}
            />

            <span className="rounded-full border border-white/15 bg-white/8 px-3 py-1 text-[11px] font-bold tracking-wider text-white/70 uppercase">
              Verified
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 px-5 py-3.5 sm:px-6 sm:py-4 font-display text-sm sm:text-base font-extrabold tracking-wide text-slate-950 shadow-xl shadow-cyan-950/40 transition-all duration-200 hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
        >
          <span className="flex items-center justify-center gap-2">
            {downloading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Preparing Secure Download...</span>
              </>
            ) : (
              <>
                <ArrowDownToLine className="h-5 w-5" />
                <span>Download File</span>
              </>
            )}
          </span>
        </button>
      </div>
    );
  }

  const codeComplete = digits.every((d) => d !== "");

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs sm:text-sm font-medium text-rose-100">
          {error}
        </div>
      )}

      <div className="text-center space-y-1.5 sm:space-y-2">
        <p className="font-display text-base sm:text-xl font-extrabold tracking-tight text-white">
          Enter 4-Digit Transfer Code
        </p>
        <p className="text-xs sm:text-sm font-medium text-white/55">
          Type or paste the 4-digit PIN generated by the sender
        </p>
      </div>

      <div className="flex items-center justify-center gap-2.5 sm:gap-4">
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={idx === 0 ? "one-time-code" : "off"}
            pattern="[0-9]*"
            maxLength={4}
            value={digit}
            onChange={(e) => handleDigitChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={handlePaste}
            aria-label={`Code digit ${idx + 1}`}
            placeholder="•"
            className="glass-digit h-16 flex-1 max-w-[4.25rem] sm:h-24 sm:max-w-[5rem] rounded-2xl text-center font-mono text-3xl sm:text-5xl font-extrabold text-white placeholder:text-white/20 outline-none transition focus:border-amber-300/80 focus:ring-2 focus:ring-amber-300/30"
          />
        ))}
      </div>

      <button
        type="button"
        disabled={!codeComplete || loading}
        onClick={() => void lookupCode(digits.join(""))}
        className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-amber-300 via-orange-400 to-fuchsia-500 px-5 py-3.5 sm:px-6 sm:py-4 font-display text-sm sm:text-base font-extrabold tracking-wide text-slate-950 shadow-xl shadow-orange-950/40 transition-all duration-200 hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <span className="flex items-center justify-center gap-2">
          {loading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Unlocking Transfer...</span>
            </>
          ) : (
            <>
              <KeyRound className="h-5 w-5" />
              <span>Unlock File</span>
            </>
          )}
        </span>
      </button>
    </div>
  );
}
