"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import PinInput, { WALLET_PIN_LENGTH, isWalletPin } from "@/components/pin-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWalletPin } from "@/hooks/use-wallet-extras";

/**
 * Set a first wallet PIN or replace the current one. Both need a one-time code emailed to the
 * merchant (`POST /pin/otp`); the API has no "change with the old PIN" route, so changing and
 * resetting are the same flow (`POST /pin` to create, `PATCH /pin` to replace).
 */
export default function WalletPinForm({
  reset,
  onSaved,
  submitLabel,
}: {
  /** true to replace an existing PIN, false to create the first one. */
  reset: boolean;
  onSaved?: () => void;
  submitLabel?: string;
}) {
  const { requestOtp, savePin } = useWalletPin();
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const mismatch = confirmPin.length === WALLET_PIN_LENGTH && pin !== confirmPin;

  const sendOtp = async () => {
    try {
      await requestOtp.mutateAsync();
      setOtpSent(true);
      toast.success("We've emailed you a code");
    } catch (error) {
      toast.error((error as Error).message || "Couldn't send the code");
    }
  };

  const save = async () => {
    if (!otpCode || !isWalletPin(pin) || pin !== confirmPin) return;
    try {
      await savePin.mutateAsync({ pin, otpCode, reset });
      toast.success(reset ? "Wallet PIN changed" : "Wallet PIN set");
      setOtpCode("");
      setPin("");
      setConfirmPin("");
      setOtpSent(false);
      onSaved?.();
    } catch (error) {
      toast.error((error as Error).message || "Couldn't save your PIN");
    }
  };

  if (!otpSent) {
    return (
      <Button type="button" size="lg" variant="brand" className="w-full" onClick={sendOtp} disabled={requestOtp.isPending}>
        {requestOtp.isPending ? "Sending…" : "Email me a code"}
      </Button>
    );
  }

  return (
    <div className="w-full space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="wallet-pin-otp">Code from your email</Label>
        <Input
          id="wallet-pin-otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={otpCode}
          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="wallet-pin-new">New {WALLET_PIN_LENGTH}-digit PIN</Label>
        <PinInput id="wallet-pin-new" aria-label="New PIN" value={pin} onChange={setPin} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="wallet-pin-confirm">Confirm PIN</Label>
        <PinInput id="wallet-pin-confirm" aria-label="Confirm PIN" value={confirmPin} onChange={setConfirmPin} invalid={mismatch} />
        {mismatch && <p className="text-xs text-rose-500">PINs don&apos;t match</p>}
      </div>
      <Button
        type="button"
        size="lg"
        variant="brand"
        className="w-full"
        onClick={save}
        disabled={!otpCode || !isWalletPin(pin) || pin !== confirmPin || savePin.isPending}
      >
        {savePin.isPending ? "Saving…" : submitLabel ?? (reset ? "Change PIN" : "Save PIN")}
      </Button>
      <button
        type="button"
        onClick={sendOtp}
        disabled={requestOtp.isPending}
        className="block w-full text-center text-xs text-muted-foreground hover:text-primary"
      >
        Didn&apos;t get it? Resend code
      </button>
    </div>
  );
}
