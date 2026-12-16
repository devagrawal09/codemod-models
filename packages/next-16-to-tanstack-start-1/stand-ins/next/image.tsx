"use client";

// next/image as a plain <img>. Written by the Next.js to TanStack Start codemod: there is no image
// optimizer, so the browser loads `src` as it is.
import type { CSSProperties, ImgHTMLAttributes, Ref } from "react";

export interface StaticImageData {
  src: string;
  height: number;
  width: number;
  blurDataURL?: string;
}

export interface ImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "height" | "loading"> {
  src: string | StaticImageData | { default: StaticImageData };
  alt: string;
  width?: number | `${number}`;
  height?: number | `${number}`;
  fill?: boolean;
  quality?: number | `${number}`;
  priority?: boolean;
  preload?: boolean;
  loading?: "eager" | "lazy";
  placeholder?: string;
  blurDataURL?: string;
  unoptimized?: boolean;
  overrideSrc?: string;
  loader?: (props: { src: string; width: number; quality?: number }) => string;
  onLoadingComplete?: (image: HTMLImageElement) => void;
  ref?: Ref<HTMLImageElement>;
}

function resolve(src: ImageProps["src"]): { src: string; width?: number; height?: number } {
  if (typeof src === "string") return { src };
  const data = "default" in src ? src.default : src;
  return { src: data.src, width: data.width, height: data.height };
}

/** The <img> attributes `<Image>` renders: next/image's getImageProps(). Without an optimizer there is no srcSet. */
export type ImgProps = ImgHTMLAttributes<HTMLImageElement> & { src: string; srcSet?: string; width?: number; height?: number };

export function getImageProps({ src, width, height, fill, quality, priority, preload, loading, placeholder: _placeholder, blurDataURL: _blur, unoptimized: _unoptimized, overrideSrc, loader, onLoadingComplete: _onLoadingComplete, style, ref: _ref, ...rest }: ImageProps): { props: ImgProps } {
  const resolved = resolve(src);
  const w = width !== undefined ? Number(width) : fill ? undefined : resolved.width;
  const h = height !== undefined ? Number(height) : fill ? undefined : resolved.height;
  const url = overrideSrc ?? (loader ? loader({ src: resolved.src, width: w ?? 0, quality: quality === undefined ? undefined : Number(quality) }) : resolved.src);
  const fillStyle: CSSProperties | undefined = fill ? { position: "absolute", inset: 0, width: "100%", height: "100%" } : undefined;
  return {
    props: {
      decoding: "async",
      fetchPriority: priority || preload ? "high" : undefined,
      ...rest,
      src: url,
      width: w,
      height: h,
      loading: loading ?? (priority || preload ? "eager" : "lazy"),
      style: { ...fillStyle, ...style },
    },
  };
}

export default function Image(props: ImageProps) {
  const { onLoadingComplete, ref } = props;
  return (
    <img
      ref={ref}
      {...getImageProps(props).props}
      onLoad={props.onLoad ?? (onLoadingComplete ? (event) => onLoadingComplete(event.currentTarget) : undefined)}
    />
  );
}
