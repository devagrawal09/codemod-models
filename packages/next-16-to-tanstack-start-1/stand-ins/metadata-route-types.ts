export type Robots = {
  rules:
    | { userAgent?: string | string[]; allow?: string | string[]; disallow?: string | string[]; crawlDelay?: number }
    | { userAgent: string | string[]; allow?: string | string[]; disallow?: string | string[]; crawlDelay?: number }[];
  sitemap?: string | string[];
  host?: string;
};
export type Sitemap = {
  url: string;
  lastModified?: string | Date;
  changeFrequency?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: number;
}[];
export type Manifest = Record<string, unknown> & {
  icons?: { src: string; sizes?: string; type?: string; purpose?: string }[];
};
