# AGENTS.md — Instructions for AI coding agents (Claude Code, Cursor, aider, etc.)

> `CLAUDE.md` is a symlink to this file. Keep this as the canonical source.

## Project Overview

This is the web UI for [jupyter-k8s](https://github.com/jupyter-infra/jupyter-k8s). It's a standalone repo with a React + Vite frontend and a Bun TypeScript backend that talks to the Kubernetes API server using the user's OIDC token.

The only coupling to the main repo is the `workspace.jupyter.org/v1alpha1` CRD API contract. There is no compile-time or runtime dependency on the Go controller.

## Tech Stack

- Frontend: React 19, Vite, MUI v7, React Query (TanStack), React Router v7, CSS Modules
- Backend: Bun, TypeScript, @kubernetes/client-node
- Build: `bun run build:full` (tsc + vite build)
- Lint: `bun run lint` (eslint)
- Format: `bun run format` (prettier)
- Container: `make docker-build` (finch/docker)
- Pre-commit: husky + lint-staged (auto-formats and lints staged files)

## Common Commands

```bash
bun install              # Install dependencies
bun run dev:full         # Start both frontend (:5173) and backend (:8090)
bun run dev              # Frontend only (Vite)
bun run dev:server       # Backend only (Bun --watch)
bun run build:full       # Full build (tsc + vite)
bun run gen:crd          # Regenerate vendored CRDs as installed in a cluster (via kubeconfig)
bun run lint             # ESLint
bun run format           # Prettier (write)
bun run format:check     # Prettier (check only)
make refresh-token       # Fetch OIDC token for local dev (creates .env)
make deploy-kind         # Build + deploy to local Kind cluster
make deploy-aws          # Build + push to ECR + deploy to EKS
make help                # Show all Makefile targets
```

## Automated code review

Open PRs are reviewed automatically in CI by [roborev](https://roborev.io) (policy in [`.roborev.toml`](.roborev.toml)). Run the same review locally with `make review`; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Makefile Targets

```bash
make build               # Build frontend + server (bun run build:full)
make docker-build        # Build container image
make docker-push         # Push container image
make deploy-kind         # Build + load image into Kind cluster + restart
make deploy-aws          # Build + push to ECR + restart deployment
make load-image-aws      # Build + push to ECR (no restart)
make kubectl-aws         # Switch kubectl to EKS context
make refresh-token       # Fetch fresh OIDC token for local dev
make serve-host          # Build + serve UI+API on all interfaces
make test-e2e            # Run Playwright E2E tests (sets up cluster + server automatically)
make cleanup-e2e         # Delete the E2E Kind cluster
make clean               # Remove build artifacts
make info                # Show current configuration
make help                # Show all targets
```

## Project Structure

```
server/                    # Backend (Bun + TypeScript)
  __tests__/               # Server unit tests
  handlers/                # Route handlers (workspaces, templates, me)
  index.ts                 # Server entry point
  router.ts                # Route dispatcher
  auth.ts                  # JWT extraction, session cookie auth
  k8s.ts                   # K8s client factory, response mappers
  session.ts               # Session cookie create/validate
  crypto.ts                # AES-256-GCM encryption, HMAC signing, HKDF key derivation
  secret-watcher.ts        # K8s secret informer for key rotation
  types.ts                 # CRD type definitions
  responses.ts             # JSON response helpers, K8s error mapping

src/                       # Frontend (React + Vite)
  api/                     # API client, React Query hooks, auth interceptor
  components/              # UI components (layout, workspace cards, dialogs)
  context/                 # React contexts (auth, theme)
  pages/                   # Route pages (list, create, detail)
  constants/               # UI strings, resource bounds
  types/                   # Frontend TypeScript types
  utils/                   # Status helpers, validation, K8s quantity parsing
```

## API Endpoints

| Method    | Path                          | Auth | Description                                                                                                |
| --------- | ----------------------------- | ---- | ---------------------------------------------------------------------------------------------------------- |
| GET       | /api/v1/health                | No   | Health check                                                                                               |
| GET       | /api/v1/me                    | No   | Current user info from JWT                                                                                 |
| GET       | /api/v1/workspaces            | Yes  | List user's workspaces                                                                                     |
| POST      | /api/v1/workspaces            | Yes  | Create workspace (`?dryRun=All` validates)                                                                 |
| GET       | /api/v1/workspaces/:name      | Yes  | Get workspace details                                                                                      |
| PUT/PATCH | /api/v1/workspaces/:name      | Yes  | Update workspace (`?dryRun=All` validates)                                                                 |
| DELETE    | /api/v1/workspaces/:name      | Yes  | Delete workspace                                                                                           |
| GET       | /api/v1/templates             | Yes  | List templates (user ∪ shared ns)                                                                          |
| GET       | /api/v1/access-strategies     | Yes  | List access strategies (user ∪ shared ns)                                                                  |
| GET       | /api/v1/crd-schema/:crd       | Yes  | CRD spec JSON Schema for the YAML editor                                                                   |
| GET       | /api/v1/my-namespace          | Yes  | Cheap bootstrap: resolved active ns (no SSAR, no cookie write)                                             |
| PATCH     | /api/v1/my-namespace          | Yes  | Persist the active-ns switch (writes `activeNs`; no SSAR)                                                  |
| GET       | /api/v1/namespaces            | Yes  | Switcher list, paged (`?offset=`; SSAR fan-out → `visible` snapshot cookie; `?refresh=1` forces recompute) |
| GET       | /api/v1/namespaces/:ns/access | Yes  | Find-by-name: one live SSAR `{ namespace, allowed }`                                                       |

The workspace create/update endpoints accept **two body shapes**: the simple form's
field body, and the advanced editor's `{ name, templateRef?, spec }` raw-spec body
(detected by presence of `spec`). Advanced update does a **full spec replace**; the
form/PATCH path does selective field merge. `?dryRun=All` runs the operator's
admission webhooks without persisting — the advanced editor's authoritative
validation layer.

## Key Conventions

- All server code lives in `server/`, all frontend code in `src/`
- TypeScript strict mode everywhere — avoid `any`, use proper types
- CSS Modules for component styles (`.module.css`)
- React Query for server state, React Context for UI state (auth, theme)
- K8s types in `server/types.ts` mirror the CRD spec — update these if the CRD changes
- Frontend types in `src/types/workspace.ts` — keep in sync with server types
- UI strings centralized in `src/constants/strings.ts`
- Never log tokens or sensitive data
- `.env` is gitignored and must never be committed
- K8s resource names: lowercase alphanumeric + hyphens, 1-253 chars
- Commit prefixes: `feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `test:`, `chore:`
- Branch naming: `feature/`, `fix/`, `docs/`, `refactor/`

## Architecture Notes

- Auth flow: Browser -> Traefik -> OAuth2 Proxy -> Web App (Bun) -> K8s API Server. This Traefik/OAuth2-Proxy/Dex stack (the `jupyter-k8s-aws` aws-oidc chart) is only **one** possible integration. Don't bake it into code or comments; reason in terms of generic authenticated/unauthenticated request paths and an optional auth proxy that may route on session-cookie presence.
- In dev mode, backend reads `DEV_ACCESS_TOKEN` from `.env` instead of OAuth2 Proxy header
- K8s clients are cached per JWT hash (10min TTL, max 100 clients)
- React Query polls the workspace list every 60s, or every 3s while a workspace this viewer could open (owner or Public) or asked to start or stop is transitioning. `isWorkspaceTransitioning` in `src/api/hooks.ts` is a pure check: an active Progressing or Deleting condition dated by its `lastTransitionTime`, a Start or Stop this tab requested, or a workspace not yet reconciled, each counting for 15 minutes. A request is forgotten when the API rejects it, or once a fetch shows the workspace settled or an active condition recorded after the request; while it stands it also keeps the fast rate on a stalled start whose condition has aged past the bound. The detail page uses the same two rates for the workspace it shows.
- Workspace ownership tracked via `workspace.jupyter.org/created-by` annotation
- **Open controls** (`src/components/workspace/RemoteAccess.tsx` and `remoteAccessMenu.tsx`): a workspace opens in the browser, in a desktop editor, or both. The web `Open` in the card footer and `Open workspace` in the detail page header share one rule (`canOpenInBrowser` in `src/components/workspace/browserOpen.ts`), which includes that the `appType` serves a browser UI (a property in the app-type registry `src/components/icons/appTypeLogo.tsx`; `vscode` is the one type without). The editors show as one button each, with logo and name, under the caption "Open in": as the first line of the card footer (`OpenInEditors`) and in the detail page's "Remote access" panel (`RemoteAccessControls`). A button is the editor's Remote-SSH link to the alias `<workspace>.<namespace>.<cluster>.jk8s` that the `kubectl workspace` plugin routes, `<cluster>` being `CLUSTER_NAME`, which the server requires to be a lowercase DNS name and which the Kubectl Access script sets as the kubectl context name. The buttons show when the workspace is Running, the viewer may open it (owner or Public), `status.connectionTypes` lists `ssh-over-websocket` and `GET /cluster-access` answers with a name no longer than a DNS label (`useRemoteAccess` in `src/api/hooks.ts`). The editors come from `src/constants/editors.ts` (keyed by URL scheme; name, download page, Remote-SSH extension); adding an editor is one entry there and its logo in `src/components/icons/editorIcon.tsx`. An editor button also opens the setup dialog, since a page cannot tell what the computer has installed; opened from `Setup instructions`, the dialog ends with every editor's button, and a click on one leaves it as it is. The card's "More options" menu has a "Remote access" section with `Copy SSH command` and `Setup instructions`. On the detail page everything about remote access sits in one "Remote access" panel, first in the main column: the editor buttons, the ssh command and, under them, the `Setup instructions` link; the header keeps the lifecycle actions and the web open. Without the SSH route the panel is absent. A running workspace that has no browser UI either then gets a "Remote access" row in the Information table that says why there is no way in (`remoteAccessReason.ts`): a private workspace that lists a route is the owner's, an `{ide}-remote` type without the SSH route is reached through the platform's own tools, anything else is not enabled. A workspace that is not running shows neither, since the operator clears the field when the workspace stops. Without the cluster access configuration, or when that request fails, the panel shows the `kubectl workspace open` command with a copy button instead; while the answer is on its way there is no panel. A status without the field gets no SSH controls: the workspace has no access strategy, or the operator is older than v0.5.0.
- Vite proxies `/api` to `http://localhost:8090` in dev mode
- **Multi-namespace:** The app presents one namespace at a time but lets the user switch.
  A `NamespaceContext` holds the active namespace; query keys include it so caches never leak.
- **Default namespace:** Every namespaced endpoint (workspaces / templates /
  access-strategies) takes an optional `?namespace=<ns>`. Defaults to the configured web-app default (`NAMESPACE`) without using SSAR.
- **Other namespace:** The web-app 1/ uses its own SA to retrieve the universe of namespaces flagged as workspace-eligible in the cluster (with a dedicated label), then 2/ uses the user's k8s token to filter namespaces where the user has `list workspaces` RBAC permission using a `SelfSubjectAccessReview`.
- **Namespace cookie:** The web-app saves the `visible` namespaces in a signed `workspace_console_ns` cookie. It holds two values with different lifecycles: a/ `activeNs` (durable preference, cookie Max-Age), b/ the RBAC-visible set (`visible` list, `checkedUpTo`, `universeFp`, `visibleExp`), a 30-min freshness snapshot. Dedicated server routes update the cookie: A/ `PATCH /my-namespace` writes `activeNs` (no SSAR), B/ `GET /namespaces` writes the visible-set fields (its SSAR fan-out).
- **Namespace pagination:** `GET /namespaces` is **paged** by `?offset=` over a stable ordering (declared namespaces, then the alphabetical tail). `checkedUpTo` is a high-water mark into that order so each page SSARs only its own slice; `universeFp` invalidates the cache if the ordering changed. The cookie persists at most `NAMESPACE_VISIBLE_PERSIST_CAP` visible names.
- **Template-aware simple form** — turns a template (or null = no-template) into concrete
  slider bounds/defaults, image mode, idle state, access seed, and a per-resource requests policy.
  - if there is only one template, flagged as default, auto select it
  - if there are several templates available, expose them as cards for the user to select.
  - if there exists a default template, pre-select it and hide the no-template card (respecting the ws namespace default template, shared-namespace precedence)
- **Advanced YAML editor** — a Monaco + monaco-yaml editor over the `Workspace` CR
  `spec` (shared `WorkspaceSpecEditor` component). `name`, `displayName`,
  and `templateRef` are structured controls above the buffer, not in the YAML. Four
  validation layers — YAML syntax, CRD schema (from `GET /crd-schema/workspaces`),
  advisory template bounds/allowed-images, and authoritative `?dryRun=All`.
- The **edit route** (`/workspace/:name/edit`) defaults to simple editor, with a button to access the YAML editor. If the workspace references a template, the simple editor locks it.
- **Optional HTTPS** (`server/tls.ts`, `server/listener.ts`): off unless `TLS_CERT_FILE` + `TLS_KEY_FILE`
  are set. The keypair is re-read on a poll; because `server.reload()` can't change the cert, a
  rotation starts a second `Bun.serve` on the same port (`reusePort`) and gracefully stops the old
  one. One fixed policy, `TLS_POLICY` (TLS 1.3 only, pinned groups). Its options are undocumented in Bun and silently ignored before 1.4.4, so
  TLS refuses to start on older Bun. Bun is not pinned (`oven/bun:1`): the release smoke test
  (`scripts/smoke-tls.ts`) checks the policy on each staged image, and
  `tls-listener.test.ts` checks it with an OpenSSL >= 3.5 client. Locally the TLS tests need
  Bun >= 1.4.4 and OpenSSL >= 3.5 (on macOS, Homebrew's `openssl` ahead of LibreSSL in `PATH`);
  without them they skip with the reason printed. Under `CI` they never skip, they fail.
- CRD spec schemas are read **once at startup** into an in-memory singleton
  (`server/schema/store.ts`): live cluster read via the service account, falling back
  to vendored `server/schema/vendored/*.json` (regenerate with `bun run gen:crd`).

### Callouts

- **The advanced editor requires a real cluster** (Validate/Save call the operator's
  webhooks). Develop/demo it against Kind (`make deploy-kind` + `make refresh-token`),
  not the no-cluster mock — the mock can't run dry-run and we don't fake it.
- `monaco-editor` is pinned to `~0.54.x`: 0.55 changed the worker protocol and breaks
  monaco-yaml's language worker ("Missing method: doValidation"). Don't bump to 0.55+
  until monaco-yaml supports it.

## Testing

### Commands

```bash
bun run test             # Full unit suite (server + client)
bun run test:server      # Server tests only
bun run test:client      # Frontend tests only
```

### Two environments, two bunfigs

The repo deliberately splits test environments:

- **`bunfig.toml`** (root) — no preload. Server tests use Bun's native `Request`/`Response`. happy-dom strips forbidden headers like `Origin` and `Referer`, which the CSRF layer depends on, so we do **not** register happy-dom for server tests.
- **`src/bunfig.toml`** — preloads `src/test-dom-setup.ts`, which registers happy-dom globals so React components can render. `screen` from `@testing-library/react` binds to `document.body` at module-load time, so the preload must run before any test imports.

When adding a new test:

- Server test → put it in `server/__tests__/` — no DOM, no React imports
- Frontend test → colocate next to the source (`src/**/*.test.ts` or `*.test.tsx`) — DOM is auto-available via preload
- E2E test → goes in `e2e/` (Playwright, see E2E section below)

**Adding an export to `server/k8s/client.ts`? Stub it in every `mock.module('../k8s/client', …)`** `mock.module` is process-global, so each factory must export every name. A missing one is silently tolerated on Linux but hard-errors on macOS, dropping those files from the suite.

### Writing tests that earn their keep

**Rule: each test should fail for a distinct reason.** If two tests would fail from the same bug, one is redundant. Aim for breadth across failure modes, not depth on one.

- Test each branch of a lookup table / status-code mapping (each is a separate contract)
- Test defensive defaults where `undefined` would cause a runtime `TypeError` downstream
- Test suffix-matching, ordering, and timing invariants (non-obvious logic)
- Use `test.each` for parameterized cases that truly differ in input
- Don't test `JSON.stringify` / `new Response` — that's testing the stdlib
- Don't write "accepts X" + "accepts Y" + "accepts Z" if they all hit the same branch
- Don't test presentational components (layout, static text, icons) — E2E covers these
- Don't add a test that would still pass if you deleted the body of the function being tested

**For React component tests:** always call `cleanup()` in `beforeEach` — happy-dom's `document.body` persists across tests and `screen.getBy*` will find duplicate elements otherwise. `renderHook` doesn't need this; `render` does.

### What to test when making changes

- Server handler → distinct error paths + response shape
- Pure utility (`parseQuantity`, `getWorkspaceState`, etc.) → the new branch you just added
- React Query hook → optimistic update + rollback on error
- Auth/session/CSRF logic → these are the highest-value tests; cover failure modes, not just happy path
- CRD type in `server/types.ts` → update `server/__tests__/k8s.test.ts` mappers

### What NOT to bother testing

- Layout/presentational React components (`Layout`, `ThemeSwitcher`, `ConfirmDialog`, `TemplateCard`)
- Thin wrappers over framework primitives
- Getters that return a field directly
- Code paths the type system already guarantees

## E2E Testing (Playwright)

E2E tests use Playwright against a real K8s cluster (Kind) with the jupyter-k8s operator. Tests interact with the actual UI and verify workspace CRUD against the real K8s API.

### Prerequisites

Same as local development: a Kind cluster with the operator deployed. If the cluster doesn't exist, `test-e2e` will create one automatically using the public GHCR images (no controller source checkout needed).

### Running

```bash
make test-e2e             # Sets up cluster (if needed), starts server, runs Playwright, stops server
make cleanup-e2e          # Delete the Kind cluster when done
```

**Stale-cluster gotcha:** `test-e2e` reuses an existing Kind cluster, and `setup-e2e`
no-ops when one is already running. A cluster that has been up for a long time may return 401s on all calls. Recreate the cluster first: `make cleanup-e2e && make test-e2e`.

### Writing E2E tests

- Files go in `e2e/` with `.spec.ts` suffix
- Tests run serially (CRUD tests share workspace state within a describe block)
- Use accessibility selectors: `getByRole`, `getByText`, `getByLabel` — never CSS selectors
- Each test run uses a unique name prefix (`e2e-<timestamp>`) to avoid collisions
- Use 30s timeouts for K8s assertions — the operator reconciles in seconds

### What to E2E test

- Full user flows: create workspace, wait for Running, stop, start, delete
- Form validation visible in the UI
- Status badge transitions (Starting -> Running, Stopped)
- Button visibility based on workspace state

### What NOT to E2E test

- API payload shapes (unit tests cover this)
- Auth/OAuth flows (bypassed with dev token in E2E)
- Operator internals (tested in jupyter-k8s repo)

## Project Links

- GitHub Project Board: https://github.com/orgs/jupyter-infra/projects/3

## Local Development Setup

1. `make refresh-token` (creates `.env` and fetches a fresh OIDC token via browser auth)
2. `bun install`
3. `bun run dev:full` (starts both Vite on :5173 and Bun server on :8090)

If API calls return 401, the token has expired — re-run `make refresh-token`.

### Testing the namespace switcher locally against a real cluster

Namespace discovery uses a ServiceAccount in-cluster, but there's no SA locally.

- **ask the user to generate a cluster admin token**
- run `make dev-sa-kubeconfig` to mint a web-app SA token
- start the server with `KUBECONFIG=/tmp/jupyter-k8s-ui-dev-sa.kubeconfig bun run dev:full`

This ships only the SA (poll) identity; the per-user token can't be minted by the admin kubeconfig.

- **ask the user to generate their token**
- run `make refresh-token` to populate `DEV_ACCESS_TOKEN`
