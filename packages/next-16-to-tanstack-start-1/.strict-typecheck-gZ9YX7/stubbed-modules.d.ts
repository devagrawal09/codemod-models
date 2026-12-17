// Stubs for packages this repository doesn't install (tests/strict-typecheck.test.ts).
interface TrustedHTML {}
declare namespace JSX {
  interface IntrinsicElements { [name: string]: any }
  interface Element {}
  interface ElementChildrenAttribute { children: {} }
}
declare module "@tanstack/react-query" {
export declare const QueryClient: any;
export type QueryClient<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "@tanstack/react-router" {
export declare const AnyRedirect: any;
export type AnyRedirect<A = any, B = any, C = any, D = any, E = any> = any;
export declare const AnyRouter: any;
export type AnyRouter<A = any, B = any, C = any, D = any, E = any> = any;
export declare const ErrorComponent: any;
export type ErrorComponent<A = any, B = any, C = any, D = any, E = any> = any;
export declare const Link: any;
export type Link<A = any, B = any, C = any, D = any, E = any> = any;
export declare const LocationRewrite: any;
export type LocationRewrite<A = any, B = any, C = any, D = any, E = any> = any;
export declare const RouterProvider: any;
export type RouterProvider<A = any, B = any, C = any, D = any, E = any> = any;
export declare const createBrowserHistory: any;
export type createBrowserHistory<A = any, B = any, C = any, D = any, E = any> = any;
export declare const createMemoryHistory: any;
export type createMemoryHistory<A = any, B = any, C = any, D = any, E = any> = any;
export declare const createRootRoute: any;
export type createRootRoute<A = any, B = any, C = any, D = any, E = any> = any;
export declare const createRoute: any;
export type createRoute<A = any, B = any, C = any, D = any, E = any> = any;
export declare const createRouter: any;
export type createRouter<A = any, B = any, C = any, D = any, E = any> = any;
export declare function isNotFound(value: unknown): value is { routeId?: string; data?: unknown };
export declare function isRedirect(value: unknown): value is Response & { options: any };
export declare const notFound: any;
export type notFound<A = any, B = any, C = any, D = any, E = any> = any;
export declare const redirect: any;
export type redirect<A = any, B = any, C = any, D = any, E = any> = any;
export declare const useLocation: any;
export type useLocation<A = any, B = any, C = any, D = any, E = any> = any;
export declare const useMatch: any;
export type useMatch<A = any, B = any, C = any, D = any, E = any> = any;
export declare const useParams: any;
export type useParams<A = any, B = any, C = any, D = any, E = any> = any;
export declare const useRouter: any;
export type useRouter<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "@tanstack/react-router-ssr-query" {
export declare const setupRouterSsrQueryIntegration: any;
export type setupRouterSsrQueryIntegration<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "@tanstack/react-router/ssr/server" {
export declare const createSsrStreamResponse: any;
export type createSsrStreamResponse<A = any, B = any, C = any, D = any, E = any> = any;
export declare const defineHandlerCallback: any;
export type defineHandlerCallback<A = any, B = any, C = any, D = any, E = any> = any;
export declare const getSsrStatus: any;
export type getSsrStatus<A = any, B = any, C = any, D = any, E = any> = any;
export declare const transformReadableStreamWithRouter: any;
export type transformReadableStreamWithRouter<A = any, B = any, C = any, D = any, E = any> = any;
export declare const waitForRequest: any;
export type waitForRequest<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "@tanstack/react-start" {
export declare const createCsrfMiddleware: any;
export type createCsrfMiddleware<A = any, B = any, C = any, D = any, E = any> = any;
export declare const createIsomorphicFn: any;
export type createIsomorphicFn<A = any, B = any, C = any, D = any, E = any> = any;
export declare const createMiddleware: any;
export type createMiddleware<A = any, B = any, C = any, D = any, E = any> = any;
export declare const createServerOnlyFn: any;
export type createServerOnlyFn<A = any, B = any, C = any, D = any, E = any> = any;
export declare const createStart: any;
export type createStart<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "@tanstack/react-start/client-rpc" {
export declare const createClientRpc: any;
export type createClientRpc<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "@tanstack/react-start/plugin/vite" {
export declare const tanstackStart: any;
export type tanstackStart<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "@tanstack/react-start/server" {
export declare const StartServer: any;
export type StartServer<A = any, B = any, C = any, D = any, E = any> = any;
export declare const appendResponseHeader: any;
export type appendResponseHeader<A = any, B = any, C = any, D = any, E = any> = any;
export declare const createStartHandler: any;
export type createStartHandler<A = any, B = any, C = any, D = any, E = any> = any;
export declare const deleteCookie: any;
export type deleteCookie<A = any, B = any, C = any, D = any, E = any> = any;
export declare const getCookies: any;
export type getCookies<A = any, B = any, C = any, D = any, E = any> = any;
export declare const getRequest: any;
export type getRequest<A = any, B = any, C = any, D = any, E = any> = any;
export declare const getRequestHeader: any;
export type getRequestHeader<A = any, B = any, C = any, D = any, E = any> = any;
export declare const getRequestHeaders: any;
export type getRequestHeaders<A = any, B = any, C = any, D = any, E = any> = any;
export declare const setCookie: any;
export type setCookie<A = any, B = any, C = any, D = any, E = any> = any;
export declare const setResponseHeader: any;
export type setResponseHeader<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "@tanstack/react-start/server-entry" {
export declare const createServerEntry: any;
export type createServerEntry<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "@tanstack/react-start/server-only" {

}
declare module "@vitejs/plugin-react" {
declare const stub: any;
export default stub;
}
declare module "@vitejs/plugin-rsc" {
declare const stub: any;
export default stub;
}
declare module "@vitejs/plugin-rsc/browser" {
export declare const setServerCallback: any;
export type setServerCallback<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "@vitejs/plugin-rsc/rsc" {
export declare const registerServerReference: any;
export type registerServerReference<A = any, B = any, C = any, D = any, E = any> = any;
export declare const renderToReadableStream: any;
export type renderToReadableStream<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "#nitro/virtual/public-assets-data" {
declare const stub: any;
export default stub;
}
declare module "isbot" {
export declare const isbot: any;
export type isbot<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "nitro" {
export declare const definePlugin: any;
export type definePlugin<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "nitro/vite" {
export declare const nitro: any;
export type nitro<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "react" {
export declare const AnchorHTMLAttributes: any;
export type AnchorHTMLAttributes<A = any, B = any, C = any, D = any, E = any> = any;
export declare const CSSProperties: any;
export type CSSProperties<A = any, B = any, C = any, D = any, E = any> = any;
export declare const Children: any;
export type Children<A = any, B = any, C = any, D = any, E = any> = any;
export declare const ComponentType: any;
export type ComponentType<A = any, B = any, C = any, D = any, E = any> = any;
export declare const FormHTMLAttributes: any;
export type FormHTMLAttributes<A = any, B = any, C = any, D = any, E = any> = any;
export declare const Fragment: any;
export type Fragment<A = any, B = any, C = any, D = any, E = any> = any;
export declare const ImgHTMLAttributes: any;
export type ImgHTMLAttributes<A = any, B = any, C = any, D = any, E = any> = any;
export declare const MouseEvent: any;
export type MouseEvent<A = any, B = any, C = any, D = any, E = any> = any;
export declare const ReactElement: any;
export type ReactElement<A = any, B = any, C = any, D = any, E = any> = any;
export declare const ReactNode: any;
export type ReactNode<A = any, B = any, C = any, D = any, E = any> = any;
export declare const Ref: any;
export type Ref<A = any, B = any, C = any, D = any, E = any> = any;
export declare const ScriptHTMLAttributes: any;
export type ScriptHTMLAttributes<A = any, B = any, C = any, D = any, E = any> = any;
export declare const Suspense: any;
export type Suspense<A = any, B = any, C = any, D = any, E = any> = any;
export declare const cloneElement: any;
export type cloneElement<A = any, B = any, C = any, D = any, E = any> = any;
export declare const createElement: any;
export type createElement<A = any, B = any, C = any, D = any, E = any> = any;
export declare function isValidElement(value: unknown): value is { type: any; props: any; key: string | null };
export declare const lazy: any;
export type lazy<A = any, B = any, C = any, D = any, E = any> = any;
export declare const useEffect: any;
export type useEffect<A = any, B = any, C = any, D = any, E = any> = any;
export declare const useMemo: any;
export type useMemo<A = any, B = any, C = any, D = any, E = any> = any;
export declare const useRef: any;
export type useRef<A = any, B = any, C = any, D = any, E = any> = any;
export declare const useState: any;
export type useState<A = any, B = any, C = any, D = any, E = any> = any;
export declare const useSyncExternalStore: any;
export type useSyncExternalStore<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "react-dom/server" {
declare const stub: any;
export default stub;
}
declare module "react-dom/server.edge" {
export declare const renderToReadableStream: any;
export type renderToReadableStream<A = any, B = any, C = any, D = any, E = any> = any;
}
declare module "virtual:next-to-start/config" {
declare const stub: any;
export default stub;
}
declare module "web-vitals" {
export declare const Metric: any;
export type Metric<A = any, B = any, C = any, D = any, E = any> = any;
export declare const onCLS: any;
export type onCLS<A = any, B = any, C = any, D = any, E = any> = any;
export declare const onFCP: any;
export type onFCP<A = any, B = any, C = any, D = any, E = any> = any;
export declare const onINP: any;
export type onINP<A = any, B = any, C = any, D = any, E = any> = any;
export declare const onLCP: any;
export type onLCP<A = any, B = any, C = any, D = any, E = any> = any;
export declare const onTTFB: any;
export type onTTFB<A = any, B = any, C = any, D = any, E = any> = any;
}
