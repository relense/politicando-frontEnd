import type { Metadata } from "next";
import { GoogleReturn } from "@/components/account/GoogleReturn";

export const metadata: Metadata = { title: "Entrar com Google", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ code?: string | string[]; state?: string | string[] }> };

/** Where Google sends the reader back (the exact address registered with Google): components/account/GoogleReturn. */
export default async function GoogleReturnPage({ searchParams }: Props) {
  const { code, state } = await searchParams;
  return <GoogleReturn code={typeof code === "string" ? code : ""} state={typeof state === "string" ? state : ""} />;
}
