# Availability Planner client

This repository contains the React, TypeScript, and Vite frontend. The API runs as a Cloudflare Worker and stores data in Cloudflare D1; the frontend does not connect directly to D1.

## Run locally

1. From the backend repository, follow its README to install dependencies, configure `server/.dev.vars`, and apply the local D1 migration.
2. Start the API from the backend repository:
   ```bash
   npm run dev
   ```
   Wrangler serves it at `http://localhost:8787`.
3. In this repository, install dependencies and start Vite:
   ```bash
   npm install
   npm run dev
   ```
4. Open `http://localhost:5173`.

Leave `VITE_API_BASE_URL` unset for local development. Vite proxies `/api` requests to the local Worker. Production builds use the Worker HTTPS origin configured in `.env.production`; if deploying to a different API, override `VITE_API_BASE_URL` in the deployment environment. Do not add a trailing slash or `/api` suffix.

The production env file is tracked because its API origin is public and is required by automated builds. Do not put secrets in it: Vite includes these values in the browser bundle. Without this origin, login requests go to the static frontend and fail with HTTP 405.

## Deploy to Cloudflare Pages

Connect this repository to Cloudflare Pages and configure:

- **Framework preset:** Vite
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Root directory:** repository root
- **Environment variable (optional override):** `VITE_API_BASE_URL` = the API address, `https://commontime-api.voedgoem.app`

Set the Worker’s `CORS_ORIGINS` to the exact Pages origin. The site and the API must both be on `voedgoem.app` subdomains, because the login cookie is shared with Voedgoem there. The browser API client sends credentials for cookie-based sessions.

Deploying this frontend does not deploy the Worker or migrate data; see the backend README for those steps.

## Accounts

Accounts are shared with Voedgoem: one username and password, and signing in or out on one site does so on both. Signup requires only a username and a 6–128 character password. A one-time recovery key is displayed after signup; save it securely because it is needed to reset a forgotten password and cannot be retrieved later. An administrator can also supply a recovery key.

## Group calendars

On **Schedule**, search for a username to view their availability, or select **Your schedule** to return to your own. Group member names also open their profiles on this page.

The top half of a calendar slot shows group availability. The bottom half shows scheduled groups, sharing the space when several overlap. Hover over a slot to see each group's name and the members scheduled there; a member booked in another group is unavailable even when the selected group is also scheduled.

Group owners can add members, change the group colour, transfer ownership, or delete the group from its **Group settings** tab.

Owners schedule a group from **Edit schedule** by selecting it in the schedule dropdown. Group schedules support weekly, alternating-week, and specific-week edits. The availability colours reflect the selected week, even when editing a recurring schedule; scheduled groups share the bottom half of each slot. Green means everyone is free, yellow means one person is unavailable, and grey means multiple people are unavailable.

Specific-week schedule edits have a light green border; alternating-week edits have a yellow border. Slot fill colours continue to show availability and group reservations.
