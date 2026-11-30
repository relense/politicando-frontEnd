# Politicando

News about Portuguese political parties, with per-party feeds and anonymous threaded comments. Built with Next.js, TypeScript and Tailwind CSS.

## Run locally
```sh
cp .env.example .env.local
npm install
npm run dev:mock   # site on :3000, mock API on :4000
```
Use `npm run dev` instead to run against a real API set in `NEXT_PUBLIC_API_URL`, including `/api/v2`.

If you switch between the mock and the real API on port 4000, delete `.next` first: Next caches API responses by URL, so mock data can otherwise reappear.

## Checks
```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium   # first run only
npm run test:e2e
```

## Production settings
Set `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`. `INTERNAL_API_URL` (server only, optional) is the API's private address on Render, with `/api/v2` (e.g. `http://politicando-api:<port>/api/v2`, from the API's Connect panel; both services in the same region): the site's server then calls the API there instead of through its public address, which is billed as bandwidth. The browser keeps using `NEXT_PUBLIC_API_URL`. `NEXT_PUBLIC_UMAMI_WEBSITE_ID` (statistics) is optional, with `UMAMI_HOST` when Umami's tracking code names another address than `https://cloud.umami.is`. Leave `NEXT_PUBLIC_CAPTCHA_MODE` empty. On a develop/testing deployment you can set it to `off` to hide the captcha, as long as that API uses Google's test `RECAPTCHA_SECRET`.

Set `REVALIDATE_SECRET` (server only, `openssl rand -hex 32`) to the same value as the backend's: after each job the backend calls `POST /api/revalidate` (`lib/revalidate.ts`) and the site drops its copy of what changed at once.

What the API serves, what is being deployed and what is still open is in [docs/api-handoff.md](docs/api-handoff.md).
