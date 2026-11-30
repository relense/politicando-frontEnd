import { connection } from "next/server";
import PlacesPage from "@/app/sitios/(lista)/view";
export { metadata } from "@/app/sitios/(lista)/view";

/** /sitios with a query, drawn per visit (proxy.ts sends it here; this address of its own answers 404). */
export default async function Page({ searchParams }: PageProps<"/_dinamico/sitios">) {
  await connection();
  return <PlacesPage searchParams={searchParams} />;
}
