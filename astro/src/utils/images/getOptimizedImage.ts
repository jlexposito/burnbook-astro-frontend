import { IMAGE_CONFIG } from "./imageConfig";
import { IMAGE_SLOTS, type ImageSlot } from "./imageSlots";

const stripExt = (filename: string) : string => {
  return filename.replace(/\.[^/.]+$/, "");
}
const normalizeFilename = (input: string): string => {
  return input
    .split("?")[0]           // remove query params if any
    .replace(/^\/media\//, "") // remove /media/ prefix
    .split("/")
    .pop()!;                 // keep only filename
}

// Where the resized images live (PUBLIC_IMAGE_BASE in .env.*), without trailing slash
const CDN_BASE = (
  import.meta.env.PUBLIC_IMAGE_BASE || "https://burnbookcdn.fauno.nl/"
).replace(/\/+$/, "");

export function getOptimizedImage(filename: string, slot: ImageSlot = "card", dim?: "width"|"height") {
  const key = normalizeFilename(filename);
  const dimension = dim ?? "width";
  const formats = IMAGE_CONFIG.formats;
  const sizes = IMAGE_CONFIG.sizes[dimension];

  const basename = stripExt(key);

  const sources = formats.map((format) => {
    const srcSet = sizes
      .map((size) => {
        const url = `${CDN_BASE}/${format}/${dimension}/${size}/${basename}.${size}.${format}`;
        return `${url} ${size}w`;
      })
      .join(", ");

    const largest = sizes[sizes.length - 1];
    const smallest = sizes[0];

    const src = `${CDN_BASE}/${format}/${dimension}/${largest}/${basename}.${largest}.${format}`;
    const srcSmall = `${CDN_BASE}/${format}/${dimension}/${smallest}/${basename}.${smallest}.${format}`;

    return {
      type: format,
      src,
      srcSmall,
      srcSet,
      sizes: IMAGE_SLOTS[slot],
    };
  });

  return {
    sources,
    fallback: sources[sources.length - 1],
  };
}