# HoopSchemes

Draw basketball plays, animate them, and send a team one link to the whole playbook. Coaches sign in with Google;
players and parents never need to.

## Develop

Needs Node 22 or newer.

```
npm install
npm run dev         # http://localhost:5199
npm run dev:phone   # also reachable from phones on the same Wi-Fi
npm test
npm run typecheck
```

Development uses a pretend sign-in and saves plays to `.local-plays/db.json`. Nothing goes online.

## How it works

- `src/types.ts`, `src/engine.ts`: a play stores starting spots and actions; positions and timing are worked out from them.
- `src/shapes.ts`: court and arrow geometry, shared by the screen (`Court.tsx`) and exports (`draw.ts`, `gif.ts`, `pdf.ts`).
- `src/store.ts`: the one place pages read and save through. It uses `backend-local.ts` in development and
  `backend-firebase.ts` in production.
- `firestore.rules`: who can read and write, plus the limits (3 playbooks per coach, 30 plays each). The limits are also
  in `src/types.ts`; change both together.

## Deploy

`.github/workflows/deploy.yml` checks every push and pull request, including the database rules. Pushes to `main` then go
live on Firebase Hosting. Deploys are skipped until the setup below is done.

### One-time setup

1. In the [Firebase console](https://console.firebase.google.com), create a project and stay on the free Spark plan.
2. **Authentication → Sign-in method**: enable Google.
3. **Firestore Database**: create a database in production mode (Standard edition, `(default)`).
4. **Hosting**: click **Get started** and go through to the end, or the first deploy fails. Then, in **Project settings →
   Your apps**, add a web app and fill in these lines from its settings:

   ```
   VITE_BACKEND=firebase
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_APP_ID=...
   ```

   In the GitHub repo, under Settings → Secrets and variables → Actions, save all five lines as one secret named
   `ENV_PRODUCTION`. (To build on your own computer, put them in `.env.production`, which git ignores.)
5. Publish the database rules: `npx firebase-tools login`, then `npm run deploy:rules -- --project <project-id>`.
   Do this again whenever `firestore.rules` changes; the workflow tests the rules but doesn't publish them.
6. **Project settings → Service accounts**: generate a key. In the same place on GitHub, save the whole file as the
   secret `FIREBASE_SERVICE_ACCOUNT`, and add `FIREBASE_PROJECT_ID` under the Variables tab. Then delete the downloaded
   file. It gives full access to the project, so never commit or share it.
7. For hoopschemes.com (registered at GoDaddy): after the first deploy, choose **Hosting → Add custom domain**, and add
   `www.hoopschemes.com` too, redirecting to it. Copy the records Firebase shows into GoDaddy's DNS page, replacing the
   parking `A` record. Then add both names under **Authentication → Settings → Authorized domains**, or sign-in fails.

### Removing a playbook

Find it in the Firebase console under Firestore → `playbooks`, by the `id` in its link, and delete it. Also remove that id
from the owner's `books` list under `coaches`, or it keeps counting toward their limit.
