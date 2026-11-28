<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/507bb90a-920c-4700-80ef-ed1379eed4e8

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Deploy to Vercel

Import the project into Vercel and deploy with the repository's `vercel.json`
configuration. The Vite frontend is published from `dist`, and API requests are
handled by the catch-all function in `api/[...path].ts`.

Set any required server environment variables in the Vercel project settings,
including `QR_SIGNING_SECRET`, `SESSION_SECRET`, and `GOOGLE_MAPS_SERVER_KEY`
when those features are used. Set `VITE_GOOGLE_MAPS_API_KEY` as a build
environment variable when maps are used in the browser.

**Backend persistence limitation:** the current API stores accounts and
workspaces in `data/parksy-store.json` and keeps sessions and pending payments
in memory. Vercel functions have ephemeral instances and do not provide durable
writable project storage, so this backend state is not reliable across
deployments or function invocations. Use a persistent database and shared
session storage before relying on the deployed API for real accounts or
bookings.
