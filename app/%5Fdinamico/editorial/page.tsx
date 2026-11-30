import { connection } from "next/server";
import EditorialIndexPage, { generateMetadata } from "@/app/editorial/(lista)/view";

export { generateMetadata };

/** /editorial with a query, drawn per visit (proxy.ts sends it here; this address of its own answers 404). */
export default async function Page({ searchParams }: PageProps<"/_dinamico/editorial">) {
  await connection();
  return <EditorialIndexPage searchParams={searchParams} />;
}
