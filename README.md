# Commontime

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

## How it works

- Every time on the site is **Dutch time**, whatever the device is set to. Somebody whose device is set to another time zone sees a notice.
- **Schedule** shows your week, or that of somebody else. **Edit schedule** changes it for every week, every other week or only one week. Hours that differ from every week are striped (only this week) or have dots (every other week): mostly white when added, mostly black when removed.
- **Finished / Unfinished** on *Edit schedule* tells your groups whether your week is right. A finished week has a yellow frame.
- **Groups** shows when a group can: white is everyone, striped is one person who cannot. Only the owner plans sessions. Only administrators see *New group* and *New folder*. They can also drag a group to another folder, and remove a folder with the bin next to it; its groups stay.
- **Admin** puts groups in folders and gives out recovery keys.
- **Quests of Urchin** arrive by themselves in the folder *Urchin*. Urchin links here with `/?quest=<its group>&week=<Monday>`: the GM then lands on the group, a player on their own hours.

The code: `src/App.tsx` (bar and pages), one file for each page, `src/parts.tsx` (the grid and other shared parts), `src/schedule.ts` (all calculations, tested by `node --test --experimental-strip-types src/schedule.test.mjs`).

The look comes from Urchin: `src/worn.js` gives the borders their worn print, and `src/assets/OFL.txt` is the licence of the title font. This repository is public, so nothing secret from that campaign belongs here.
