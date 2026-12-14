"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { accountErrorMessage, GOOGLE_UNAVAILABLE, safeReturn, startGoogle } from "@/lib/api/account";
import { ApiError } from "@/lib/api/client";
import { FEATURES } from "@/lib/features";
import { OUTLINE } from "./ui";

/*
 * "Entrar com Google" (backend accounts-api.md): ask the API for Google's address, then send the browser there. Google
 * comes back to /conta/google. When the API answers 503 google_unavailable, the button hides for the rest of the
 * browser session and says why.
 */

const UNAVAILABLE_KEY = "google-unavailable";
/** Where the reader was going, kept for "Tentar outra vez" on /conta/google (a failed callback doesn't say). */
const RETURN_KEY = "google-return";

const session = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

/* Google being unavailable, for every button on the page; read after hydration (the server can't know). */
const listeners = new Set<() => void>();
let unavailableHere = false;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const isUnavailable = () => unavailableHere || session()?.getItem(UNAVAILABLE_KEY) === "1";
function markUnavailable() {
  unavailableHere = true;
  session()?.setItem(UNAVAILABLE_KEY, "1");
  for (const listener of listeners) listener();
}

/** Where the last Google login was going, or the front page. */
export const lastGoogleReturn = () => safeReturn(session()?.getItem(RETURN_KEY) ?? undefined);

/** Starting the Google login, for the button and for "Tentar outra vez". */
export function useStartGoogle() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const unavailable = useSyncExternalStore(subscribe, isUnavailable, () => false);

  async function start(back: string) {
    setPending(true);
    setError(null);
    try {
      const url = await startGoogle(back);
      session()?.setItem(RETURN_KEY, safeReturn(back));
      window.location.assign(url);
    } catch (failure) {
      setPending(false);
      if (failure instanceof ApiError && failure.code === "google_unavailable") markUnavailable();
      else setError(failure);
    }
  }

  return { start, pending, error, unavailable };
}

/** The G, in Google's colours, as their sign-in buttons show it. */
export function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5 shrink-0">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/**
 * On /entrar and /criar-conta, above the form: the button, then "ou". Signing up this way skips the terms box, so
 * /criar-conta says that continuing accepts them. Nothing while the feature is off.
 */
export function GoogleButton({ back, register }: { back: string; register: boolean }) {
  const { start, pending, error, unavailable } = useStartGoogle();
  if (!FEATURES.googleLogin) return null;
  if (unavailable)
    return (
      <p role="status" className="rounded-xl border border-line p-3 text-sm text-muted">
        {GOOGLE_UNAVAILABLE}
      </p>
    );
  return (
    <div className="space-y-3">
      <button type="button" onClick={() => start(back)} disabled={pending} className={`${OUTLINE} w-full gap-3 disabled:opacity-60`}>
        <GoogleMark />
        {pending ? "Um momento…" : "Entrar com Google"}
      </button>
      {Boolean(error) && (
        <p role="alert" className="text-sm text-danger">
          {accountErrorMessage(error)}
        </p>
      )}
      {register && (
        <p className="font-mono text-[11px] leading-relaxed text-muted">
          Ao continuar com Google, aceitas os{" "}
          <Link href="/termos" className="underline">
            Termos de utilização
          </Link>{" "}
          e a{" "}
          <Link href="/privacidade" className="underline">
            Política de privacidade
          </Link>
          .
        </p>
      )}
      <p aria-hidden="true" className="flex items-center gap-3 font-mono text-[11px] text-muted">
        <span className="h-px flex-1 bg-line" />
        ou
        <span className="h-px flex-1 bg-line" />
      </p>
    </div>
  );
}
