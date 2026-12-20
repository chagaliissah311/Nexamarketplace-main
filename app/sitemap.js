import { siteBaseUrl } from "@/lib/shareMetadata";

const publicRoutes = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/about", changeFrequency: "monthly", priority: 0.6 },
  { path: "/agriculture", changeFrequency: "weekly", priority: 0.7 },
  { path: "/creators", changeFrequency: "daily", priority: 0.8 },
  { path: "/education", changeFrequency: "weekly", priority: 0.8 },
  { path: "/education/listing", changeFrequency: "weekly", priority: 0.7 },
  { path: "/events", changeFrequency: "daily", priority: 0.9 },
  { path: "/explore", changeFrequency: "daily", priority: 0.9 },
  { path: "/fundraising", changeFrequency: "daily", priority: 0.8 },
  { path: "/guides", changeFrequency: "weekly", priority: 0.7 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.5 },
  { path: "/rentals", changeFrequency: "daily", priority: 0.8 },
  { path: "/resources", changeFrequency: "weekly", priority: 0.6 },
  { path: "/reviews", changeFrequency: "weekly", priority: 0.6 },
  { path: "/shop", changeFrequency: "daily", priority: 0.8 },
  { path: "/stores", changeFrequency: "daily", priority: 0.8 },
  { path: "/votes", changeFrequency: "daily", priority: 0.7 },
  { path: "/privacy-policy", changeFrequency: "yearly", priority: 0.2 },
  { path: "/terms-of-service", changeFrequency: "yearly", priority: 0.2 },
];

export default function sitemap() {
  const lastModified = new Date();
  return publicRoutes.map(({ path, ...route }) => ({
    url: new URL(path, siteBaseUrl).toString(),
    lastModified,
    ...route,
  }));
}