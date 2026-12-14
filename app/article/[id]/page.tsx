import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArticleDetail } from "@/components/ArticleDetail";
import { CommentSection } from "@/components/CommentSection";
import { CountRead } from "@/components/CountRead";
import {
  DebatePair,
  HowEachToldList,
  ImportaBox,
  StoryContextBox,
  StoryDevelopments,
  StoryUpdated,
  StoryVersions,
  FollowStoryBox,
} from "@/components/StoryParts";
import { MarkStoryRead } from "@/components/TodayInFive";
import { getStory } from "@/lib/api/stories";
import { FEATURES } from "@/lib/features";
import { ArticleSidebar, type ArticleContext } from "@/components/ArticleSidebar";
import type { MoreAboutGroup } from "@/components/MoreAbout";
import { ApiError, getArticle, getComments, getFeedPage, getInitiative, getInitiatives } from "@/lib/api/client";
import { SITE_URL } from "@/lib/site";
import { clip, OG_BASE, pageTitle } from "@/lib/seo";
import { articleComments, type Article } from "@/lib/types";

type Props = { params: Promise<{ id: string }> };

const MORE_COUNT = 3;

async function loadArticle(param: string) {
  if (!/^\d+$/.test(param)) notFound();
  try {
    return await getArticle(Number(param));
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}

/** Other news about each party the article mentions, up to three parties. A party that fails is left out. */
async function loadMore(article: Article): Promise<MoreAboutGroup[]> {
  const groups = await Promise.all(
    article.parties.slice(0, 3).map(async (party) => {
      try {
        const page = await getFeedPage({ party: party.slug, limit: 4 });
        return {
          slug: party.slug,
          acronym: party.acronym,
          articles: page.articles
            .filter((item) => item.id !== article.id)
            .slice(0, MORE_COUNT)
            .map(({ id, title, source, publishedAt }) => ({ id, title, source, publishedAt })),
        };
      } catch {
        return null;
      }
    }),
  );
  return groups.filter((group): group is MoreAboutGroup => group !== null);
}

/**
 * What is happening in Parliament on the article's subject: the topic of the first initiative it mentions and how
 * many initiatives share it. Without a topic, that initiative itself; without one, nothing.
 */
async function loadContext(article: Article): Promise<ArticleContext | null> {
  const first = article.initiatives[0];
  if (!first) return null;
  const fallback: ArticleContext = {
    kicker: "Contexto · No Parlamento",
    title: first.title,
    linkLabel: "Ver a iniciativa",
    href: `/iniciativas/${first.id}`,
  };
  try {
    const topic = (await getInitiative(first.id)).topics[0];
    if (!topic) return fallback;
    const total = (await getInitiatives({ topic: topic.slug, limit: 1 })).total;
    if (!total) return fallback;
    return {
      kicker: `Contexto · ${topic.label}`,
      title: `${total} ${total === 1 ? "iniciativa" : "iniciativas"} sobre ${topic.label.toLocaleLowerCase("pt")} no Parlamento`,
      linkLabel: "Ver o que está em discussão",
      href: `/iniciativas?tema=${encodeURIComponent(topic.slug)}`,
    };
  } catch {
    return fallback;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await loadArticle((await params).id);
  // Never undefined: that would drop the site's description too, leaving the page with none.
  const description =
    article.excerpt ||
    clip(`Notícia do ${article.source}: ${article.title}. Os partidos e as pessoas referidas, e o debate no Politicando.`);
  const path = `/article/${article.id}`;
  return {
    title: pageTitle(article.title),
    description,
    alternates: { canonical: path },
    // Only another outlet's headline and excerpt: kept out of search results (links are still followed), so search
    // engines judge the site by its own pages. Sharing still works.
    robots: { index: false, follow: true },
    openGraph: {
      ...OG_BASE,
      type: "article",
      title: article.title,
      description,
      url: path,
      publishedTime: article.publishedAt,
    },
  };
}

/** The request's time, for «Atualizado às» (today) or with the date (another day). */
const requestTime = () => Date.now();

export default async function ArticlePage({ params }: Props) {
  await connection();
  const article = await loadArticle((await params).id);
  // One outlet's version of a story: the others, the story's debate and its Importa (FEATURES.stories).
  // The boxes beside it don't depend on the story: they load while it does.
  const side = Promise.all([loadMore(article), loadContext(article)]);
  // Awaited below; this only keeps Node from reporting a failure before then.
  side.catch(() => {});
  const story = FEATURES.stories && article.storyId ? await getStory(article.storyId).catch(() => null) : null;
  const target = story ? `/stories/${story.id}` : articleComments(article.id);
  const [comments, [more, context]] = await Promise.all([
    // Comments are live: if they fail, the article still shows, without its comments (as on the blog).
    getComments(target).catch(() => null),
    side,
  ]);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: article.excerpt || undefined,
    datePublished: article.publishedAt,
    image: article.imageUrl ?? undefined,
    url: `${SITE_URL}/article/${article.id}`,
    isBasedOn: article.url ?? undefined,
    publisher: { "@type": "Organization", name: article.source },
  };

  return (
    <>
      <CountRead path={`/articles/${article.id}/view`} />
      <script
        type="application/ld+json"
        // "<" is escaped so a hostile title cannot close this script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      {/* The story's Importa and «Seguir» boxes are in the page once: on a phone between the article and the comments
          (the main column is `contents` there, so its parts are ordered with the boxes), on a wide screen at the top of the
          right column. */}
      <div data-wide className="grid gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_20rem] xl:grid-rows-[auto_1fr] xl:gap-y-4">
        <div className="contents min-w-0 xl:col-start-1 xl:row-span-2 xl:row-start-1 xl:block">
          <div className="order-1 min-w-0">
            {story && <MarkStoryRead id={story.id} />}
            <ArticleDetail
              // A story names everyone across its versions; one article alone may name fewer.
              article={story && story.people.length > 0 ? { ...article, people: story.people } : article}
              versions={
                story && (
                  <>
                    <StoryVersions story={story} current={article.id} />
                    <StoryDevelopments story={story} current={article.id} />
                  </>
                )
              }
              updated={story && <StoryUpdated story={story} current={article.id} now={requestTime()} />}
            />
            {story && <HowEachToldList story={story} current={article.id} />}
          </div>
          {comments && (
            <div className="order-3 min-w-0">
              <CommentSection
                target={target}
                initialComments={comments}
                title={story ? "Debate" : "Comentários"}
                stances={Boolean(story && story.initiatives.length > 0)}
                intro={
                  story && (
                    <>
                      {story.sourceCount > 1 && (
                        <p className="mb-4 rounded-xl bg-surface px-4 py-3 text-sm text-muted">
                          Há uma só conversa por história, seja qual for o jornal por onde chegaste.
                        </p>
                      )}
                      {story.debate && <DebatePair debate={story.debate} />}
                    </>
                  )
                }
              />
            </div>
          )}
        </div>
        {/* Before the comments on a phone, where a long thread would bury them; atop the column on a wide screen. */}
        {story && (
          <div className="order-2 flex min-w-0 flex-col gap-4 xl:col-start-2 xl:row-start-1">
            <ImportaBox story={story} />
            <FollowStoryBox story={story} />
          </div>
        )}
        <div className="order-4 min-w-0 xl:col-start-2 xl:row-start-2">
          <ArticleSidebar
            articleId={article.id}
            parties={article.parties}
            more={more}
            context={context}
            top={story && <StoryContextBox story={story} />}
          />
        </div>
      </div>
    </>
  );
}
