import { http, HttpResponse } from "msw";
import { readerOf } from "./accountFixtures";
import { addMessage } from "./adminFixtures";

const API = "*/api/v2";

/** Fictional corrections, in the shape of the backend contract (docs/feedback-api.md in the backend repo). */
const corrections = [
  {
    id: 4,
    status: "fixed",
    date: "2026-11-16",
    area: "Percursos",
    title: "Cargo de Presidente da Assembleia em falta no percurso de Rui Carvalhal",
    url: "/percursos",
  },
  { id: 3, status: "checking", date: "2026-11-15", area: "Contratos", title: "O ano de 2023 mostrava só 2 contratos", url: null },
  {
    id: 2,
    status: "fixed",
    date: "2026-11-14",
    area: "Presidente",
    title: "Decretos vetados apareciam como pendentes",
    url: "/presidente",
  },
  {
    id: 1,
    status: "fixed",
    date: "2026-11-12",
    area: "Eleições",
    title: "A soma dos mandatos das legislativas de 2025 não dava 230",
    url: null,
  },
  { id: 0, status: "rejected", date: "2026-11-10", area: "Governo", title: "Data de posse de uma secretária de Estado", url: null },
];

export const feedbackHandlers = [
  http.get(`${API}/feedback/summary`, () =>
    HttpResponse.json({ stats: { responseDays: 2, correctionsThisMonth: 38 }, corrections: corrections.slice(0, 4) }),
  ),
  // Two pages, so the list's «Mais antigas» shows: the first has them all, the next none.
  http.get(`${API}/corrections`, ({ request }) =>
    new URL(request.url).searchParams.get("cursor")
      ? HttpResponse.json({ items: [], nextCursor: null })
      : HttpResponse.json({ items: corrections, nextCursor: "2026-11-01" }),
  ),
  http.post(`${API}/feedback`, async ({ request }) => {
    const form = await request.formData();
    if (!form.get("message") || !form.get("recaptchaToken")) {
      return HttpResponse.json({ error: { code: "validation_failed", message: "message is required" } }, { status: 400 });
    }
    const file = form.get("screenshot");
    if (file instanceof File && file.size > 5 * 1024 * 1024) {
      return HttpResponse.json({ error: { code: "file_too_large", message: "Too large" } }, { status: 413 });
    }
    const text = (name: string) => {
      const value = form.get(name);
      return typeof value === "string" && value.trim() ? value.trim() : null;
    };
    const kind = text("kind");
    const sent = addMessage(
      {
        kind: kind === "error" || kind === "idea" || kind === "broken" ? kind : "other",
        message: text("message")!,
        page: text("page"),
        url: text("url"),
        correction: text("correction"),
        source: text("source"),
        email: text("email"),
      },
      readerOf(request)?.id ?? null,
    );
    return HttpResponse.json(sent, { status: 201 });
  }),
];
