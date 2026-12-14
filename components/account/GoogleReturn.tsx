"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { adoptAccount, READER_KEY } from "@/lib/account";
import {
  accountErrorMessage,
  changeUsername,
  finishGoogle,
  GOOGLE_UNAVAILABLE,
  googleErrorMessage,
  setNewsletter,
  type GoogleAnswer,
} from "@/lib/api/account";
import { ApiError } from "@/lib/api/client";
import { pathOnly, track, trackWhenReady } from "@/lib/analytics";
import { USERNAME_RULE } from "./AuthPage";
import { GoogleMark, lastGoogleReturn, useStartGoogle } from "./GoogleButton";
import { GOLD, OUTLINE } from "./ui";

/*
 * /conta/google: where Google sends the reader back (backend accounts-api.md, "Entrar com Google"). Posts the code and
 * state once (each code works once, so a reload fails with google_failed, as the doc says). A new account gets a short
 * welcome step first; an existing one goes straight back to where it was.
 */

type Phase = { kind: "working" } | { kind: "failed"; error: unknown } | { kind: "welcome"; answer: GoogleAnswer };

/** Without a code (the reader cancelled at Google, or opened the address by hand) there is nothing to post. */
const NOT_FINISHED = "O início de sessão com Google não foi concluído.";

export function GoogleReturn({ code, state }: { code: string; state: string }) {
  const client = useQueryClient();
  const router = useRouter();
  const posted = useRef(false);
  const [phase, setPhase] = useState<Phase>(code && state ? { kind: "working" } : { kind: "failed", error: null });

  useEffect(() => {
    // Once, even when React runs effects twice in development: a second post would spend the code and fail.
    if (!code || !state || posted.current) return;
    posted.current = true;
    finishGoogle(code, state).then(
      async (answer) => {
        // Right after the page opened: the statistics script may still be loading.
        if (answer.created) {
          trackWhenReady("register", { email: true, method: "google" });
          trackWhenReady("signup-done", { from: pathOnly(answer.returnTo), method: "google" });
        } else trackWhenReady("login", { method: "google" });
        await adoptAccount(client, answer.user);
        if (answer.created) setPhase({ kind: "welcome", answer });
        else router.replace(answer.returnTo);
      },
      (error: unknown) => setPhase({ kind: "failed", error }),
    );
  }, [code, state, client, router]);

  return (
    <div data-bare className="mx-auto max-w-md">
      <div className="rounded-2xl border border-line bg-[var(--card)] p-5 sm:p-6 max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0">
        {phase.kind === "working" ? (
          <p role="status" className="flex items-center gap-3 text-sm">
            <GoogleMark />A entrar com Google…
          </p>
        ) : phase.kind === "failed" ? (
          <Failed error={phase.error} />
        ) : (
          <Welcome answer={phase.answer} onSaved={(user) => client.setQueryData(READER_KEY, user)} />
        )}
      </div>
    </div>
  );
}

function Failed({ error }: { error: unknown }) {
  const { start, pending, error: retryError, unavailable } = useStartGoogle();
  const message = unavailable
    ? GOOGLE_UNAVAILABLE
    : retryError
      ? googleErrorMessage(retryError)
      : error
        ? googleErrorMessage(error)
        : NOT_FINISHED;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Entrar com Google</h1>
      <p role="alert" className="text-sm text-danger">
        {message}
      </p>
      <div className="flex flex-wrap gap-2">
        {!unavailable && (
          <button type="button" onClick={() => start(lastGoogleReturn())} disabled={pending} className={`${GOLD} gap-3`}>
            {pending ? "Um momento…" : "Tentar outra vez"}
          </button>
        )}
        <Link href="/entrar" className={OUTLINE}>
          Entrar com nome e palavra-passe
        </Link>
      </div>
    </div>
  );
}

/** A new account: its random name, which can change now, and the newsletter, unticked (it needs the reader's own yes). */
function Welcome({ answer, onSaved }: { answer: GoogleAnswer; onSaved: (user: GoogleAnswer["user"]) => void }) {
  const id = useId();
  const router = useRouter();
  const [saved, setSaved] = useState(answer.user.username);
  const [username, setUsername] = useState(answer.user.username);
  const [newsletter, setNewsletterBox] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const name = username.trim();
  const taken = error instanceof ApiError && error.code === "username_taken";
  const nameProblem = !USERNAME_RULE.test(name)
    ? "Entre 3 e 20 letras sem acentos, números ou _ (sem espaços)."
    : taken
      ? "Esse nome já está a ser usado. Escolhe outro."
      : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setChecked(true);
    setError(null);
    if (!USERNAME_RULE.test(name)) return;
    setPending(true);
    try {
      if (name !== saved) {
        const user = await changeUsername(name);
        setSaved(user.username);
        onSaved(user);
      }
      if (newsletter && !subscribed) {
        await setNewsletter(true);
        setSubscribed(true);
        track("newsletter-subscribe", { where: "google-welcome" });
      }
      router.push(answer.returnTo);
    } catch (failure) {
      setError(failure);
      setPending(false);
    }
  }

  const describedBy = [`${id}-hint`, checked && nameProblem ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <form onSubmit={submit} noValidate aria-labelledby={`${id}-title`} className="space-y-5">
      <div>
        <h1 id={`${id}-title`} className="text-2xl font-bold">
          Conta criada
        </h1>
        <p className="mt-1 text-sm">
          A tua conta é <b className="font-mono">{saved}</b>.
        </p>
      </div>
      <div>
        <label htmlFor={`${id}-name`} className="mb-1.5 block font-mono text-xs font-bold">
          Nome público
        </label>
        <input
          id={`${id}-name`}
          value={username}
          onChange={(event) => setUsername(event.target.value.replace(/\s+/g, ""))}
          aria-describedby={describedBy}
          aria-invalid={checked && nameProblem ? true : undefined}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          className="w-full rounded-xl border border-line bg-paper px-3 py-2.5 font-mono text-sm aria-[invalid=true]:border-danger"
        />
        {checked && nameProblem && (
          <p id={`${id}-error`} className="mt-1 text-xs text-danger">
            {nameProblem}
          </p>
        )}
        <p id={`${id}-hint`} className="mt-1.5 font-mono text-[11px] leading-relaxed text-muted">
          Aparece nos teus comentários. Podes mudá-lo agora ou mais tarde, nas definições da conta. O nome muda em tudo o que já escreveste.
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={newsletter}
          onChange={(event) => setNewsletterBox(event.target.checked)}
          className="size-4 shrink-0 accent-[#f2c94c]"
        />
        Quero receber a newsletter semanal
      </label>
      {Boolean(error) && !taken && (
        <p role="alert" className="text-sm text-danger">
          {accountErrorMessage(error)}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={GOLD}>
          {pending ? "Um momento…" : "Continuar"}
        </button>
        <Link href={answer.returnTo} className="font-mono text-xs text-muted underline hover:text-ink">
          Agora não
        </Link>
      </div>
    </form>
  );
}
