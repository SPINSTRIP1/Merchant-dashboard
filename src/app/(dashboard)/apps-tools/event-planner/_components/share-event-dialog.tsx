"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, Download, Facebook, Loader2, MessageCircle, Share2, Twitter } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { publicEventUrl } from "@/lib/public-links";
import type { Event } from "../_schemas";
import {
  BRAND_PURPLE,
  QR_LOGO_SIZE,
  QR_RENDER_SIZE,
  posterFileName,
  renderEventPoster,
} from "../_utils/event-poster";

type ShareableEvent = Pick<Event, "id" | "name" | "startDate" | "city" | "state" | "images" | "status" | "timezone">;

/** "Sat 13 Dec 2026 · 7:00 pm", in the event's own time zone when it has a valid one. */
function formatWhen(startDate: string, timeZone?: string) {
  const date = new Date(startDate);
  if (Number.isNaN(date.getTime())) return "";
  const options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  };
  try {
    return date.toLocaleString("en-GB", { ...options, timeZone }).replace(/,(?=[^,]*$)/, " ·");
  } catch {
    return date.toLocaleString("en-GB", options).replace(/,(?=[^,]*$)/, " ·");
  }
}

/**
 * Share an event: its public link (copy, the phone's share sheet, WhatsApp, X, Facebook) and a
 * downloadable poster of the event photo with a SpinStrip-branded QR code that opens the same page,
 * where visitors buy tickets.
 */
export default function ShareEventDialog({
  event,
  open,
  onOpenChange,
}: {
  event: ShareableEvent;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const url = publicEventUrl(event.id);
  const qrRef = useRef<SVGSVGElement>(null);
  const [copied, setCopied] = useState(false);
  const [poster, setPoster] = useState<{ blob: Blob; src: string } | null>(null);
  const [posterFailed, setPosterFailed] = useState(false);

  const when = formatWhen(event.startDate, event.timezone);
  const where = [...new Set([event.city, event.state].filter(Boolean))].join(", ");
  const image = event.images?.[0] ?? null;
  const message = useMemo(
    () => [`${event.name}`, [when, where].filter(Boolean).join(" · "), `Get your tickets on SpinStrip: ${url}`].filter(Boolean).join("\n"),
    [event.name, when, where, url],
  );

  // Draw the poster each time the dialog opens, so it always matches the latest photo and details.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setPoster(null);
    setPosterFailed(false);
    // The dialog mounts its content in a portal, so wait (a few frames at most) for the hidden QR <svg>.
    let frame = 0;
    let tries = 0;
    const draw = () => {
      if (cancelled) return;
      if (!qrRef.current) {
        if (++tries < 30) frame = requestAnimationFrame(draw);
        else setPosterFailed(true);
        return;
      }
      renderEventPoster({ name: event.name, when, where, image }, qrRef.current)
        .then((blob) => {
          if (cancelled) return;
          objectUrl = URL.createObjectURL(blob);
          setPoster({ blob, src: objectUrl });
        })
        .catch((error) => {
          console.log("Error drawing event poster:", error);
          if (!cancelled) setPosterFailed(true);
        });
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, event.name, when, where, image, url]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the link and copy it instead.");
    }
  };

  const download = () => {
    if (!poster) return;
    const link = document.createElement("a");
    link.href = poster.src;
    link.download = posterFileName(event.name);
    link.click();
  };

  // Phones: hand the poster and link to the share sheet (WhatsApp status, Instagram, …).
  const canShareNatively = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const shareNatively = async () => {
    const file = poster ? new File([poster.blob], posterFileName(event.name), { type: "image/png" }) : null;
    const withFile = file && navigator.canShare?.({ files: [file] });
    try {
      await navigator.share(
        withFile ? { files: [file], title: event.name, text: message } : { title: event.name, text: message, url },
      );
    } catch (error) {
      if ((error as DOMException)?.name !== "AbortError") toast.error("Couldn't open sharing on this device");
    }
  };

  const socials = [
    { label: "WhatsApp", icon: MessageCircle, href: `https://wa.me/?text=${encodeURIComponent(message)}` },
    {
      label: "X",
      icon: Twitter,
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(`${event.name}: get your tickets on SpinStrip`)}&url=${encodeURIComponent(url)}`,
    },
    { label: "Facebook", icon: Facebook, href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Share event</DialogTitle>
          <DialogDescription>
            Anyone with the link or the QR code can open the event page and buy tickets.
          </DialogDescription>
        </DialogHeader>

        {event.status !== "ACTIVE" && (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
            This event isn&apos;t live, so customers can&apos;t open it yet. Share it once it&apos;s active.
          </p>
        )}

        <div className="space-y-2">
          <label htmlFor="share-event-link" className="text-xs font-semibold text-muted-foreground">
            Event link
          </label>
          <div className="flex gap-2">
            <Input id="share-event-link" readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="text-xs" />
            <Button type="button" variant="brand" onClick={copyLink} className="shrink-0">
              {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {canShareNatively && (
              <Button type="button" size="sm" variant="soft" onClick={shareNatively}>
                <Share2 /> Share
              </Button>
            )}
            {socials.map(({ label, icon: Icon, href }) => (
              <Button key={label} type="button" size="sm" variant="outline" asChild>
                <a href={href} target="_blank" rel="noopener noreferrer">
                  <Icon /> {label}
                </a>
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">QR poster</p>
          <div className="overflow-hidden rounded-2xl border bg-muted/40">
            {poster ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local blob URL, not a remote image
              <img src={poster.src} alt={`Poster for ${event.name} with a QR code to its event page`} className="w-full" />
            ) : (
              <div className="grid aspect-[4/5] place-items-center text-xs text-muted-foreground">
                {posterFailed ? (
                  "We couldn't draw the poster. Try again in a moment."
                ) : (
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" /> Creating poster…
                  </span>
                )}
              </div>
            )}
          </div>
          <Button type="button" variant="brand" size="lg" className="w-full" onClick={download} disabled={!poster}>
            <Download /> Download QR poster
          </Button>
          <p className="text-[11px] text-muted-foreground">
            A 1080 × 1350 PNG. Post it on social media or print it for flyers and the venue.
          </p>
        </div>

        {/* Source for the poster's QR code; drawn onto the canvas, never shown. */}
        <div aria-hidden className="hidden">
          <QRCodeSVG
            ref={qrRef}
            value={url}
            size={QR_RENDER_SIZE}
            level="H"
            fgColor={BRAND_PURPLE}
            imageSettings={{ src: "/logo-mark.svg", width: QR_LOGO_SIZE, height: QR_LOGO_SIZE, excavate: true }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
