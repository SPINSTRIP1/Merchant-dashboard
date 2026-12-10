/**
 * Upload rules for images that customers see in a fixed frame, so every listing looks consistent.
 * An image picker given one of these only accepts the listed types and size, and walks the merchant
 * through cropping each image to exactly `width` × `height`.
 */
export interface ImageSpec {
  /** Output size in pixels. Uploads are cropped and scaled to exactly this. */
  width: number;
  height: number;
  maxSizeInMB: number;
  types: { mime: string; label: string }[];
  /**
   * Width ÷ height of the frame phones show this image in, when that frame is narrower than the
   * image. The cropper marks that middle area so merchants keep the important part inside it.
   */
  phoneAspect?: number;
}

/**
 * Event photos. 2160 × 1080, JPG or PNG, up to 10MB — PENDING CONFIRMATION of the dimensions
 * (product: Ayo and Samson). Change them here and the picker, cropper and guide all follow.
 *
 * Mobile note: on places.spinstrip.com a phone shows the event header at about 343 × 280 px
 * (≈1.22:1, `DetailHero`) and event cards at 4:3, so a 2:1 photo loses its left and right edges
 * there. `phoneAspect` shows organisers that area while they crop.
 */
export const EVENT_IMAGE_SPEC: ImageSpec = {
  width: 2160,
  height: 1080,
  maxSizeInMB: 10,
  types: [
    { mime: "image/jpeg", label: "JPG" },
    { mime: "image/png", label: "PNG" },
  ],
  phoneAspect: 343 / 280,
};

/** "JPG or PNG" */
export const specTypesLabel = (spec: ImageSpec) => {
  const labels = spec.types.map((type) => type.label);
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} or ${labels[labels.length - 1]}` : labels[0] ?? "";
};

/** "2160 × 1080 px" */
export const specSizeLabel = (spec: ImageSpec) => `${spec.width} × ${spec.height} px`;

export function loadImageFile(file: File) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  return image
    .decode()
    .then(() => ({ image, url }))
    .catch((error) => {
      URL.revokeObjectURL(url);
      throw error;
    });
}

/**
 * Why a file can't be used for `spec`, or null when it can: the type, the file size, and that it
 * opens as an image. Pixel size isn't checked; the crop step saves every image at the spec's size.
 */
export async function imageProblem(file: File, spec: ImageSpec): Promise<string | null> {
  if (!spec.types.some((type) => type.mime === file.type)) return `${file.name} isn't a ${specTypesLabel(spec)} image.`;
  if (file.size > spec.maxSizeInMB * 1024 * 1024) return `${file.name} is over ${spec.maxSizeInMB}MB.`;
  try {
    const { url } = await loadImageFile(file);
    URL.revokeObjectURL(url);
    return null;
  } catch {
    return `${file.name} couldn't be opened as an image.`;
  }
}

/**
 * Draws the chosen area of `image` at exactly `spec.width` × `spec.height` and returns it as a file
 * of the same type (PNG falls back to JPG if it would be over the size limit).
 */
export async function exportCrop(
  image: HTMLImageElement,
  area: { x: number; y: number; width: number; height: number },
  spec: ImageSpec,
  source: File,
): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas isn't supported in this browser");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  // White behind transparent PNGs, so a JPG fallback (or a dark card) never shows black edges.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, spec.width, spec.height);
  ctx.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, spec.width, spec.height);

  const toBlob = (type: string, quality?: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  const limit = spec.maxSizeInMB * 1024 * 1024;
  let type = source.type === "image/png" ? "image/png" : "image/jpeg";
  let blob = await toBlob(type, 0.92);
  if (blob && blob.size > limit) {
    type = "image/jpeg";
    blob = await toBlob(type, 0.85);
  }
  if (!blob) throw new Error("Couldn't create the image");

  const base = source.name.replace(/\.[^.]+$/, "") || "image";
  return new File([blob], `${base}-${spec.width}x${spec.height}.${type === "image/png" ? "png" : "jpg"}`, {
    type,
    lastModified: Date.now(),
  });
}
