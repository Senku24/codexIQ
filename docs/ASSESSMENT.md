# CodexIQ engineering review

Baseline [0a1a426](https://github.com/Senku24/codexIQ/tree/0a1a4266179ab5cc1c5f59dd91d77950fdfa39ce) · 19 December 2026

## Product direction

A developer joining a project needs to answer three questions quickly. Where does a feature start? Which files cooperate to implement it? What might break if I edit one? Build one connected workflow around those questions. For example, select RepoBrowser, inspect the page importing it, open its component definition, then inspect the other files depending on its API client. Make every AI claim checkable at the revision that supplied the evidence.

The original design is a Next.js client and Express API. A shallow clone feeds the walker, ts-morph parser, Prisma tables, symbol chunks and optional vector embeddings. Hybrid retrieval feeds the configured LLM or a local excerpt response. The graph, route list, documentation and unused-code estimates all depend on that shared index. A missing import affects several screens.

## Findings and changes

| Area | Evidence in the original | Preview behavior |
|---|---|---|
| Build | Two TS2349 errors at simple-git calls in pipeline.ts | Named import compiles. The web build uses system fonts. |
| Import resolution | resolve.ts appended extensions to literal specifiers and skipped bare aliases. parse.ts omitted re-exports. | In-memory TypeScript resolution using the nearest tsconfig/jsconfig paths and baseUrl. Re-exports, ESM and directory imports covered by tests. No code from the target is executed. |
| Visualization | Fixed-radius circular layout overlapped nodes. No edges meant no viewer. | Search by file or component. Follow incoming and outgoing links, jump to a declaration and inspect transitive importers. Five neighbors per page. All indexed files selectable. |
| Index state | JobProgress called the ready callback on failure and kept polling. Simultaneous imports could share a working directory. | Terminal status is propagated. Active requests are bounded. Startup marks interrupted jobs failed. Disposable clones are removed after completion. |
| Source navigation | RepoBrowser discarded the requested line. Leaving Chat unmounted the conversation. | The highlighted line scrolls into view and chat stays mounted while browsing. |
| Answer quality | Chat stored history without sending it to the model. A second regex duplicated range citations. Long symbols lost their tails. | Six prior messages are bounded and included. Linked ranges are filtered against retrieval hits. Long symbols are split into line windows. The model can still be wrong. |
| Dead code | Both app pages in this source fixture appeared unused. | Common Next entry points are exempt. Other results remain review candidates, especially public packages, tests, generated routes and runtime loading. |
| Security review | No report intake or revision provenance. | The browser reads local SARIF 2.1.0 reports up to 5 MB, shows up to 200 results and links matching relative paths. Check the scanner revision against the displayed SHA. No automatic vulnerability discovery or clean bill of health. |
| Operations | No schema migration or private deployment recipe. 1,234 tracked cache entries. | Initial migration, private gateway, loopback defaults, test command and deployment guide. Cache entries removed from the new tree. Git history stays intact. |

## Evidence and limits

The fixture held 37 JS/TS files and three other files from the original source and configuration. No parse exceptions occurred. The original resolver found 11 edges. The revised resolver found 60 with 128 symbols, 267 searchable chunks and 17 route declarations. This measures recovered relationships on one project. It does not establish universal graph accuracy. The route parser counts declarations including USE and does not combine router mount prefixes.

A local Git fixture, Prisma and a PGlite PostgreSQL-compatible socket with vector enabled exercised the import, job state, graph, overview, routes, dead-code, search, files and retrieval-only chat paths. Browser checks used Chromium. Live provider calls, a hosted clone through the deployed API, Docker startup, managed PostgreSQL, native builds and customer isolation remain unverified.

Files other than JS/TS can be indexed and searched as text. The graph expresses file imports. A component badge locates a definition. It does not establish that one component renders another. Computed imports, inherited path configs, custom bundler loaders and cross-workspace package exports need additional fixtures. Static impact includes type-only imports. Large single lines and some non-symbol text windows can still be truncated. Reindex before trusting old graph results.

## Release priorities

| Priority | Deliverable | Acceptance gate |
|---|---|---|
| P0 | Identity, organizations and repository permissions | Verify user sessions on every request. Scope files, chats, search, jobs and reports to workspace and repository. Cross-workspace tests must deny access even with an exact object ID. |
| P0 | Snapshot indexing and isolation | Use an independent worker, durable queue and immutable snapshots keyed by repository, SHA and indexer version. Enforce time, disk, memory and provider budgets. Kill a worker mid-job and verify that readers retain the last good index. |
| P0 | Data controls and reliability | Redact secrets before storage and provider calls. Allow per-workspace provider opt-out and purge. Add quotas, audit events, readiness checks, error tracking and tested backup restores. |

Status on branch `v3` (2026-12-21): GitHub sign-in, per-user ownership (404 for other users' repositories), per-user limits, 24 h retention with a visible deadline, and AI call caps are implemented (see `docs/V3-PLAN.md`). Still open: independent worker and snapshots, secret redaction before storage, audit events, error tracking, tested backup restores.
| P1 | GitHub App with selected repositories | Request read-only source access, verify webhook signatures, deduplicate deliveries, reindex changed files and invalidate affected edges. Revoke access immediately on uninstall. |
| P1 | Change-impact review | For each PR show changed exports, affected routes, components and relevant tests. Explain each link with a source line. Compare against manually reviewed PRs before publishing confidence scores. |
| P1 | Security inbox | Ingest existing code-scanning, dependency and secret alerts with authorization. Match repository and SHA, normalize rule ID and location, deduplicate, track owner and remediation, verify closure on the next scan. Never expose raw secret values to chat. |
| P1 | Grounded onboarding | Generate a short architecture tour from entry points, APIs and high-connectivity modules. Add folder aggregation, symbol references, JSX render edges, and an Ask about selection action. Measure answer correctness and citation support on a fixed question set. |
| P2 | Team product and editor extensions | Saved tours, shared annotations and PR summaries with deep links. VS Code and Cursor extensions follow the web app, see MVP-SCOPE. Add billing after repeat team use. Track cost per indexed change and per answered question. |
| P2 | Language expansion | Prioritize Python next. Add one parser and resolver pair at a time with fixtures for packages, cycles and aliases. Surface unresolved relationships explicitly. |

## Suggested pilot

Start with five TypeScript teams. Ask each to trace one feature and assess one change in a repository unfamiliar to them. Compare time and missed dependencies against their normal workflow. Review every unsupported citation. Advance to a paid pilot only when teams return for a second real change and the isolation gates pass.

References for the next implementation include [OWASP multi-tenant guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html) and [GitHub SARIF support](https://docs.github.com/en/code-security/reference/code-scanning/sarif-files/sarif-support).
