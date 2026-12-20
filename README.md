This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Shared playlists

Configure Upstash Redis with:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

Copy `.env.example` to `.env.local` and provide the values from your Upstash database.

API endpoints:

- `POST /api/playlists` - create a playlist
- `PUT /api/playlists/[id]` - replace or revive a playlist with `Authorization: Bearer <secret>`
- `DELETE /api/playlists/[id]` - revoke a playlist with `Authorization: Bearer <secret>`
- `GET /api/playlists/[id]` - read a public playlist

Playlist IDs must be exactly 10 base62 characters. Redis or rate-limiter
failures return `503` with `{ "error": "sharing_unavailable" }`; the endpoint's
own write limits return `429` instead.

Preview tests require Node.js 22.6 or newer.

## Share previews

Supported share links are:

- `/song/<ytId>?source=ytm&it=<itunesId>` (YouTube and iTunes)
- `/song/<ytId>?source=ytm` (YouTube only)
- `/song/<itunesId>?source=itunes` (iTunes only)
- `/collections/<itunesCollectionId>?isRemote=true` (remote album)
- `/p/<10-char shareId>?issuer=<server url>` (shared playlist)

Song and album previews use iTunes Lookup data or YouTube oEmbed data. Playlist
previews read their existing Redis-backed shared data. Metadata falls back to
generic app metadata when upstream data is unavailable or invalid; pages do not
set an Open Graph image when no allowlisted image is available, so Next.js's
existing app image is used. iTunes and oEmbed responses are cached/revalidated
for 24 hours.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
