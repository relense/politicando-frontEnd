import { breadcrumbs, jsonLd } from "@/lib/seo";

/**
 * The page's place in the site for search engines (shown as "Politicando › Contratos › …" in results). For pages whose
 * trail on screen is a back link or a nav of their own; pass the page itself last.
 */
export function BreadcrumbLd({ items }: { items: { name: string; path: string }[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbs(items)) }} />;
}
