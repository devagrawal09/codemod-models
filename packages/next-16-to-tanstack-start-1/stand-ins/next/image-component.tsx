"use client";

// No optimizer: the browser loads `src` as it is. Only the component's event
// handlers need a client boundary; the public props helper stays server-safe.
import { getImageProps, type ImageProps } from "./image-props";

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
