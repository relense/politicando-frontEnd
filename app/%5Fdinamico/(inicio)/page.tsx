import { cookies } from "next/headers";
import { connection } from "next/server";
import HomePage, { generateMetadata } from "@/app/(home)/view";
import { FEED_COOKIE } from "@/lib/feedFilter";
import { FEED_VIEW_COOKIE } from "@/lib/feedViewCookie";

export { generateMetadata };

/**
 * The front page drawn per visit (proxy.ts sends it here; this address of its own answers 404): an address with a query,
 * or a reader with a saved feed or layout, which the plain copy kept by Cloudflare can't know.
 */
export default async function Page({ searchParams }: PageProps<"/_dinamico">) {
  await connection();
  const jar = await cookies();
  return <HomePage searchParams={searchParams} reader={{ feed: jar.get(FEED_COOKIE)?.value, view: jar.get(FEED_VIEW_COOKIE)?.value }} />;
}
