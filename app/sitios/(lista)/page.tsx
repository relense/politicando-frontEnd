import PlacesPage from "./view";
export { metadata } from "./view";
/**
 * The plain /sitios, the same for everyone: kept 5 minutes by Next and Cloudflare. An address with a query (a filter, a
 * search, another page) gets the per-visit copy instead (proxy.ts, app/%5Fdinamico).
 */
export const revalidate = 300;

const plain = { searchParams: Promise.resolve({}) };

export default function Page() {
  return <PlacesPage {...plain} />;
}
