import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** Only public marketing pages. Repository workspaces are private and not indexed. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${siteUrl()}/`, changeFrequency: "weekly", priority: 1 }];
}
