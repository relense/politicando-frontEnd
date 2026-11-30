import HomePage, { generateMetadata as metadataOf } from "./view";

/**
 * The plain front page, the same for everyone: kept a minute by Next and Cloudflare. An address with a query, or a
 * reader with a saved feed or layout, gets the per-visit copy instead (proxy.ts, app/%5Fdinamico).
 */
export const revalidate = 60;

const plain = { searchParams: Promise.resolve({}) };

export const generateMetadata = () => metadataOf(plain);

export default function Page() {
  return <HomePage {...plain} />;
}
