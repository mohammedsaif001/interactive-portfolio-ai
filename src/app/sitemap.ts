import type { MetadataRoute } from "next";
import { siteUrl } from "@/constants/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: siteUrl, lastModified: new Date(), changeFrequency: "monthly", priority: 1, images: [`${siteUrl}/images/mohammed-saif.jpg`] },
    { url: `${siteUrl}/resume`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/how-it-works`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteUrl}/llms.txt`, changeFrequency: "monthly", priority: 0.5 },
  ];
}
