import { createMemo, For } from "solid-js";
import { getOptimizedImage } from "@utils/images/getOptimizedImage";
import type { ImageSlot } from "@utils/images/imageSlots";

type Props = {
  filename: string;
  slot?: ImageSlot;
  /**
   * Intrinsic size attributes: they only give the browser the image's shape
   * before it loads (Lighthouse asks for them). The CSS class sets the real
   * size, so pick values with roughly the shape of the box the image fills.
   */
  width: number;
  height: number;
  altTitle?: string;
  class?: string;
  loading?: "lazy" | "eager";
  highPriority?: boolean;
};

export default function OptimizedImage(props: Props) {
  const image = createMemo(() =>
    getOptimizedImage(props.filename, props.slot ?? "full"),
  );
  const fallback = () => image().fallback;
  return (
    <picture class={props.class}>
      <For each={image().sources}>
        {(source) => (
          <source
            srcset={source.srcSet}
            sizes={source.sizes}
            type={`image/${source.type}`}
          />
        )}
      </For>

      <img
        // src={fallback.src}
        srcset={fallback().srcSet}
        sizes={fallback().sizes}
        width={props.width}
        height={props.height}
        alt={props.altTitle ?? ""}
        class={props.class}
        loading={props.loading ?? "lazy"}
        fetchpriority={props.highPriority ? "high" : undefined}
      />
    </picture>
  );
}
