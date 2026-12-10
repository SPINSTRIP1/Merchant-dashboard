"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Wallet PINs are exactly 6 digits. */
export const WALLET_PIN_LENGTH = 6;
export const isWalletPin = (value: string) => new RegExp(`^\\d{${WALLET_PIN_LENGTH}}$`).test(value);

/**
 * A 6-digit PIN field: six boxes that fill with a dot per digit, so it's clear how long the PIN is.
 * One real (password) input sits on top for typing, pasting, autofill and screen readers.
 */
export default function PinInput({
  id,
  value,
  onChange,
  onComplete,
  autoFocus,
  disabled,
  invalid,
  "aria-label": ariaLabel = "PIN",
  className,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  /** Called once all 6 digits are in (e.g. submit on the last digit). */
  onComplete?: (value: string) => void;
  autoFocus?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  "aria-label"?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  return (
    <div className={cn("relative mx-auto w-full max-w-[300px]", className)} onClick={() => inputRef.current?.focus()}>
      <div className="grid grid-cols-6 gap-2" aria-hidden>
        {Array.from({ length: WALLET_PIN_LENGTH }).map((_, i) => {
          const filled = i < value.length;
          const current = focused && i === Math.min(value.length, WALLET_PIN_LENGTH - 1);
          return (
            <div
              key={i}
              className={cn(
                "grid aspect-square place-items-center rounded-xl border bg-background text-2xl font-bold transition-colors",
                current && "border-primary ring-2 ring-primary/25",
                invalid && "border-rose-500",
                disabled && "opacity-50",
              )}
            >
              {filled ? "•" : ""}
            </div>
          );
        })}
      </div>
      <input
        ref={inputRef}
        id={id}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        pattern="\d*"
        maxLength={WALLET_PIN_LENGTH}
        aria-label={`${ariaLabel}, ${WALLET_PIN_LENGTH} digits`}
        autoFocus={autoFocus}
        disabled={disabled}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, "").slice(0, WALLET_PIN_LENGTH);
          onChange(next);
          if (next.length === WALLET_PIN_LENGTH && value.length !== WALLET_PIN_LENGTH) onComplete?.(next);
        }}
        className="absolute inset-0 h-full w-full cursor-text opacity-0"
      />
    </div>
  );
}
