import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * The team's moderation area and the proxy to the API are not for search engines. Nor are cursor addresses («Mais à
 * frente», «Mais antigas»): each page links to the next, forever, and each filter starts a new chain (GPTBot crawled
 * /agenda?depois=… every few seconds for hours). The first page of each list stays, and the detail pages are in the sitemap.
 * Nor are the account pages (sign in, sign up, password reset, settings, inbox, saved): the header links to them from
 * every page, so crawlers load them over and over, and they carry noindex anyway. "/conta" covers its subpages too
 * (it's a prefix; /contratos doesn't share it).
 * Nor are the forms and private links: the error form is linked from the foot of every page with that page in its
 * address (so one address per page), the search box is in the header and each search is a new address, and the
 * feedback follow-up and newsletter links carry a private token.
 */
const ACCOUNT = ["/entrar", "/criar-conta", "/conta", "/guardadas"];
const FORMS = ["/feedback/nova", "/feedback/acompanhar/", "/newsletter/confirmar", "/newsletter/cancelar", "/procurar"];
const disallow = ["/admin", "/api/", "/*?depois=", "/*&depois=", "/*?cursor=", "/*?page=", ...ACCOUNT, ...FORMS];

/**
 * Crawlers that honour Crawl-delay (Google ignores it, and is unaffected): one page every few seconds, so a crawl of
 * thousands of pages doesn't hit the server all at once and run it out of memory. A crawler follows only the most
 * specific group that names it, so these repeat the disallowed paths.
 */
const SLOWED = ["bingbot", "msnbot", "Yandex", "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "PetalBot"];
const CRAWL_DELAY_SECONDS = 5;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow },
      { userAgent: SLOWED, allow: "/", disallow, crawlDelay: CRAWL_DELAY_SECONDS },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
