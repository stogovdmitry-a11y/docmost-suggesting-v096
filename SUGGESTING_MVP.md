# Suggesting MVP (Docmost 0.96.0)

Based on upstream release `v0.96.0` (`9b3e5dd3dc21588fa20c02c5b8646d2f46ee73af`).

## Architecture and scope

The client uses Tiptap over a Yjs document. Hocuspocus authenticates each page socket and makes reader connections read-only. HTTP page access combines space roles with inherited page restrictions. Suggestions are separate from page content. A signed-in user with page view access can propose a replacement; only the page creator, while still holding edit access, can review it. A successful acceptance uses a server-side Yjs transaction attributed to the reviewer. Rejection changes only suggestion status.

The first slice supports a selection inside one text run, including removal. It preserves the run's marks. It rejects stale, moved, or multi-run selections without touching the page. Rich-text replacements and a cross-paragraph selection are outside this MVP. A pending proposal remains readable when application fails. Polling updates the review list within ten seconds.

The new migration only creates `page_suggestions` and an index. It does not rewrite existing pages. On restart, an in-flight `applying` record should be checked against page history and handled manually; there is no automatic replay, since that could apply a replacement twice.

## Isolated test deployment

Use a machine with Docker Compose and a clean copy of this branch. Do not point these containers at any existing database, Redis, or storage path. The compose file uses separate named volumes and exposes the app on `127.0.0.1:3200`.

Create a local `.env.suggesting-test` (excluded by `.gitignore`) containing two unique random secrets. `SUGGESTING_APP_SECRET` must contain at least 32 characters:

```text
SUGGESTING_APP_SECRET=<long random value>
SUGGESTING_DB_PASSWORD=<long random value without URL punctuation>
```

Then run:

```powershell
docker compose --env-file .env.suggesting-test -f compose.suggesting-test.yml up --build -d
docker compose --env-file .env.suggesting-test -f compose.suggesting-test.yml ps
```

Open `http://localhost:3200`, create a disposable workspace, make one reader and one page creator, and verify: reader can select one text run and propose; reader cannot edit page; creator can reject without changing content; creator can accept and see the replacement; changing the selected text before acceptance leaves the proposal pending. Check server logs and page history before any production planning.

Stop without deleting test data:

```powershell
docker compose --env-file .env.suggesting-test -f compose.suggesting-test.yml down
```

Never reuse production volumes or secrets. Roll back the test by returning to the upstream image against a *separate copy* of the test database; the additive table can remain unused. Dropping the table destroys suggestions and requires a separate decision.

## AGPL and updates

Keep the AGPL-3.0 license, notices, and this modified source available to users of the network service. Verify obligations before publication. Track this fork against the pinned upstream commit, rebase on a fresh branch for each Docmost update, rerun migrations and focused tests against a disposable database, then review collaboration and permission changes before rollout. This branch is a local fork, not a published remote fork or a production deployment.
