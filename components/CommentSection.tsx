"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getComments } from "@/lib/api/client";
import { buildBacklinks, buildCommentTree } from "@/lib/comments";
import type { Comment, CommentTarget } from "@/lib/types";
import { CommentForm, type CommentFormHandle } from "./CommentForm";
import { CommentItem } from "./CommentItem";
import { CommentsContext } from "./CommentsContext";

/** `title`: "Comentários", or "Debate" on a story; `intro`: shown under the heading (the story's agree/disagree pair). */
/** `stances`: offer "Concordo / Discordo" in the form (a story about a proposal). */
/**
 * `initialComments`: the comments drawn on the server. Left out on a page a shared cache keeps (an editorial post), so
 * the comments load here; until they arrive, or while the API doesn't answer, the box stays out.
 */
type Props = { target: CommentTarget; initialComments?: Comment[]; title?: string; intro?: ReactNode; stances?: boolean };
type Order = "oldest" | "newest";

export function CommentSection({ initialComments, ...props }: Props) {
  const { data: comments } = useQuery({
    queryKey: ["comments", props.target],
    queryFn: () => getComments(props.target),
    initialData: initialComments,
  });
  if (!comments) return null;
  return <Comments {...props} comments={comments} loadedHere={!initialComments} />;
}

function Comments({
  target,
  comments,
  loadedHere,
  title = "Comentários",
  intro,
  stances = false,
}: Omit<Props, "initialComments"> & { comments: Comment[]; loadedHere: boolean }) {
  // A link to "#comentarios" (the lists' "N comentários") found nothing to scroll to before the comments arrived.
  useEffect(() => {
    if (loadedHere && window.location.hash === "#comentarios") document.getElementById("comentarios")?.scrollIntoView();
  }, [loadedHere]);
  const [order, setOrder] = useState<Order>("oldest");
  // The comment box starts as a single line and opens on click, as on Reddit.
  const [open, setOpen] = useState(false);
  const [initialText, setInitialText] = useState("");
  const form = useRef<CommentFormHandle>(null);

  const tree = buildCommentTree(comments);
  // Only the top-level order changes; replies always read oldest first, like a conversation.
  const roots = order === "newest" ? [...tree].reverse() : tree;

  const context = useMemo(
    () => ({
      byId: new Map(comments.map((comment) => [comment.id, comment])),
      backlinks: buildBacklinks(comments),
      quote: (id: number) => {
        const mention = `>>${id}\n`;
        if (form.current) return form.current.insert(mention);
        setInitialText(mention);
        setOpen(true);
      },
    }),
    [comments],
  );

  const openBox = () => {
    setInitialText("");
    setOpen(true);
  };

  return (
    <CommentsContext.Provider value={context}>
      <section aria-labelledby="comentarios" className="mt-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink pb-3">
          <h2 id="comentarios" className="font-mono text-sm font-bold uppercase tracking-widest">
            {title} <span className="font-normal text-muted">({comments.length})</span>
          </h2>
          {tree.length > 1 && (
            <div role="group" aria-label="Ordenar comentários" className="flex gap-1 font-mono text-xs">
              {(["oldest", "newest"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={order === value}
                  onClick={() => setOrder(value)}
                  className={`rounded px-3 py-1.5 font-bold ${
                    order === value ? "bg-ink text-paper" : "border border-line text-muted hover:text-ink"
                  }`}
                >
                  {value === "oldest" ? "Por ordem" : "Mais recentes"}
                </button>
              ))}
            </div>
          )}
        </div>
        {intro}
        {comments.length > 1 && (
          <p className="mb-4 rounded-lg border border-line px-3 py-2 font-mono text-[11px] text-muted">
            Os comentários aparecem pela ordem em que foram escritos. Os ▲ mostram apoio, mas não mudam a ordem: assim ninguém fica
            enterrado.
          </p>
        )}

        <div id="novo-comentario" className="mb-8 scroll-mt-24">
          {open ? (
            <CommentForm
              ref={form}
              target={target}
              parentId={null}
              stances={stances}
              initialText={initialText}
              autoFocus
              onPosted={() => setOpen(false)}
              onCancel={() => setOpen(false)}
            />
          ) : (
            <button
              type="button"
              onClick={openBox}
              className="flex w-full items-center gap-3 rounded-xl border border-line px-4 py-3 text-left text-muted hover:border-muted"
            >
              <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 shrink-0 fill-none stroke-current stroke-2">
                <path d="M4 4h12v9H8l-4 3z" strokeLinejoin="round" />
              </svg>
              Junta-te à conversa…
            </button>
          )}
        </div>

        {tree.length === 0 ? (
          <div className="flex items-center gap-4 rounded-2xl border border-dashed border-line p-5">
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--marker)_30%,transparent)] text-[color:var(--stage-debate)]"
            >
              <svg viewBox="0 0 20 20" className="size-4 fill-none stroke-current stroke-2">
                <path d="M4 4h12v9H8l-4 3z" strokeLinejoin="round" />
              </svg>
            </span>
            <p>
              <span className="block font-bold">Ainda não há comentários.</span>
              <span className="block text-sm text-muted">Sê a primeira pessoa a comentar.</span>
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-6">
            {roots.map((node) => (
              <li key={node.id}>
                <CommentItem node={node} target={target} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </CommentsContext.Provider>
  );
}
