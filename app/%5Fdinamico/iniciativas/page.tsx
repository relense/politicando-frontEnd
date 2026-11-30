import { connection } from "next/server";
import InitiativesPage, { generateMetadata } from "@/app/iniciativas/(lista)/view";

export { generateMetadata };

/** /iniciativas with a query, drawn per visit (proxy.ts sends it here; this address of its own answers 404). */
export default async function Page({ searchParams }: PageProps<"/_dinamico/iniciativas">) {
  await connection();
  return <InitiativesPage searchParams={searchParams} />;
}
