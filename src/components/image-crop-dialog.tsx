"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { Loader2, Move, ZoomIn, ZoomOut } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { exportCrop, loadImageFile, specSizeLabel, type ImageSpec } from "@/lib/image-specs";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const MAX_ZOOM = 4;

/**
 * Crop one image to `spec` (exact pixel size and shape). The frame is fixed at the output shape;
 * the merchant drags the photo to position it and zooms with the slider, the mouse wheel or a pinch.
 * Whatever the photo's size, the result is saved at exactly `spec.width` × `spec.height`.
 * When `spec.phoneAspect` is set, the part phones show is outlined.
 */
export default function ImageCropDialog({
  file,
  spec,
  position,
  onCancel,
  onDone,
}: {
  file: File | null;
  spec: ImageSpec;
  /** "Image 2 of 3" when cropping several in a row. */
  position?: string;
  onCancel: () => void;
  onDone: (cropped: File) => void;
}) {
  const aspect = spec.width / spec.height;
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState(0);
  const [source, setSource] = useState<{ image: HTMLImageElement; url: string } | null>(null);
  const [zoom, setZoom] = useState(1);
  // Centre of the crop, in the photo's own pixels. Kept this way so resizing the dialog never moves it.
  const [centre, setCentre] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);

  useEffect(() => {
    if (!file) return;
    let active = true;
    let url: string | null = null;
    setSource(null);
    loadImageFile(file)
      .then((loaded) => {
        url = loaded.url;
        if (!active) return URL.revokeObjectURL(loaded.url);
        setSource(loaded);
        setZoom(1);
        setCentre({ x: loaded.image.naturalWidth / 2, y: loaded.image.naturalHeight / 2 });
      })
      .catch(() => {
        toast.error(`${file.name} couldn't be opened as an image.`);
        onCancel();
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only for a new file
  }, [file]);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => setFrameWidth(entry.contentRect.width));
    observer.observe(frame);
    return () => observer.disconnect();
  }, [source]);

  const natural = source ? { w: source.image.naturalWidth, h: source.image.naturalHeight } : { w: 1, h: 1 };
  const frameHeight = frameWidth / aspect;
  // Widest crop of the right shape that fits in the photo; zoom 1 shows exactly that.
  const fullCropWidth = Math.min(natural.w, natural.h * aspect);
  // Up to 4×, or further on very large photos while the crop is still at least the output size.
  const maxZoom = Math.max(MAX_ZOOM, fullCropWidth / spec.width);
  const cropWidth = fullCropWidth / zoom;
  const cropHeight = cropWidth / aspect;
  const scale = frameWidth ? frameWidth / cropWidth : 0; // screen px per photo px

  const clampCentre = useCallback(
    (point: { x: number; y: number }, width = cropWidth, height = cropHeight) => ({
      x: clamp(point.x, width / 2, natural.w - width / 2),
      y: clamp(point.y, height / 2, natural.h - height / 2),
    }),
    [cropWidth, cropHeight, natural.w, natural.h],
  );

  const applyZoom = (next: number) => {
    const value = clamp(next, 1, maxZoom);
    const width = fullCropWidth / value;
    setZoom(value);
    setCentre((current) => clampCentre(current, width, width / aspect));
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // Keep receiving moves if the pointer leaves the frame mid-drag. Never let it block the drag.
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* not capturable (e.g. synthetic events); dragging still works inside the frame */
    }
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    }
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const last = pointers.current.get(event.pointerId);
    if (!last || !scale) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      applyZoom(pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.distance));
      return;
    }
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    setCentre((current) => clampCentre({ x: current.x - dx / scale, y: current.y - dy / scale }));
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  const zoomBy = useRef<(factor: number) => void>(() => {});
  zoomBy.current = (factor: number) => applyZoom(zoom * factor);
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    // React's wheel listener is passive, so it can't stop the dialog scrolling while zooming.
    const onWheel = (event: globalThis.WheelEvent) => {
      event.preventDefault();
      zoomBy.current(Math.exp(-event.deltaY * 0.0015));
    };
    frame.addEventListener("wheel", onWheel, { passive: false });
    return () => frame.removeEventListener("wheel", onWheel);
  }, [source]);

  const save = async () => {
    if (!source || !file) return;
    setSaving(true);
    try {
      const area = { x: centre.x - cropWidth / 2, y: centre.y - cropHeight / 2, width: cropWidth, height: cropHeight };
      onDone(await exportCrop(source.image, area, spec, file));
    } catch {
      toast.error("We couldn't crop that image. Try another one.");
    } finally {
      setSaving(false);
    }
  };

  // Where the photo sits inside the frame.
  const left = frameWidth / 2 - centre.x * scale;
  const top = frameHeight / 2 - centre.y * scale;
  const phoneWidth = spec.phoneAspect && spec.phoneAspect < aspect ? (frameHeight * spec.phoneAspect) : null;

  return (
    <Dialog open={!!file} onOpenChange={(open) => !open && !saving && onCancel()}>
      <DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>Crop image{position ? ` ${position}` : ""}</DialogTitle>
          <DialogDescription>
            Drag to position it and zoom to frame it. It&apos;s saved at {specSizeLabel(spec)} so it looks the same
            everywhere customers see it.
          </DialogDescription>
        </DialogHeader>

        <div
          ref={frameRef}
          className="relative w-full cursor-grab touch-none select-none overflow-hidden rounded-xl bg-muted active:cursor-grabbing"
          style={{ aspectRatio: `${spec.width} / ${spec.height}` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {source && scale > 0 ? (
            // eslint-disable-next-line @next/next/no-img-element -- local object URL
            <img
              src={source.url}
              alt="Image being cropped"
              draggable={false}
              className="pointer-events-none absolute max-w-none"
              style={{ left, top, width: natural.w * scale, height: natural.h * scale }}
            />
          ) : (
            <div className="grid h-full place-items-center">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}

          {source && phoneWidth && (
            <>
              <div className="pointer-events-none absolute inset-y-0 left-0 bg-black/45" style={{ width: (frameWidth - phoneWidth) / 2 }} />
              <div className="pointer-events-none absolute inset-y-0 right-0 bg-black/45" style={{ width: (frameWidth - phoneWidth) / 2 }} />
              <div
                className="pointer-events-none absolute inset-y-0 border-2 border-dashed border-white/90"
                style={{ left: (frameWidth - phoneWidth) / 2, width: phoneWidth }}
              >
                <span className="absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
                  Shows on phones
                </span>
              </div>
            </>
          )}
          {source && (
            <span className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
              <Move className="h-3 w-3" /> Drag to move
            </span>
          )}
        </div>

        {phoneWidth && (
          <p className="text-xs text-muted-foreground">
            Phones show the middle of the image, so keep faces, names and logos inside the dashed box. The shaded
            sides show on larger screens.
          </p>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => applyZoom(zoom / 1.15)}
            disabled={zoom <= 1}
            className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-muted disabled:opacity-40"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <input
            type="range"
            aria-label="Zoom"
            min={1}
            max={maxZoom}
            step={0.01}
            value={zoom}
            onChange={(e) => applyZoom(Number(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed"
          />
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => applyZoom(zoom * 1.15)}
            disabled={zoom >= maxZoom}
            className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-muted disabled:opacity-40"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
            {position ? "Skip this image" : "Cancel"}
          </Button>
          <Button type="button" variant="brand" onClick={save} disabled={!source || saving}>
            {saving ? <Loader2 className="animate-spin" /> : null} Use image
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
