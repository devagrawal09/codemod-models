// next/dynamic on React.lazy. Written by the Next.js to TanStack Start codemod.
// `ssr: false` renders nothing on the server and the loading fallback until the browser has hydrated.
import { createElement, lazy, Suspense, useSyncExternalStore, type ComponentType, type ReactNode } from "react";

export interface DynamicLoadingProps {
  error?: Error | null;
  isLoading?: boolean;
  pastDelay?: boolean;
}

export interface DynamicOptions {
  ssr?: boolean;
  loading?: (props: DynamicLoadingProps) => ReactNode;
}

type Loader<P> = () => Promise<ComponentType<P> | { default: ComponentType<P> }>;

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

export default function dynamic<P extends object = object>(loader: Loader<P>, options: DynamicOptions = {}): ComponentType<P> {
  const Lazy = lazy(async () => {
    const loaded = await loader();
    return { default: (typeof loaded === "object" && loaded !== null && "default" in loaded ? loaded.default : loaded) as ComponentType<P> };
  });
  const Loading = options.loading;
  const fallback = Loading ? <Loading isLoading pastDelay error={null} /> : null;
  function Dynamic(props: P) {
    const hydrated = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
    if (options.ssr === false && !hydrated) return fallback;
    return (
      <Suspense fallback={fallback}>
        {createElement(Lazy as unknown as ComponentType<object>, props)}
      </Suspense>
    );
  }
  return Dynamic;
}
