## Important CLI Tools (use these, not the defaults)

- `bun` instead of `npm`
- `vp install` instead of `npm install`
- `vp check` instead of `npm run lint`
- `vp build` instead of `npm run build`
- no prettier in the project

## Important to Follow always

- make sure to follow the below guidelines for any code generated

| Task                     | Reference                                            |
| ------------------------ | ---------------------------------------------------- |
| Vue best practices       | `~/.claude/skills/vue-best-practices/SKILL.md`       |
| vue-pinia-best-practices | `~/.claude/skills/vue-pinia-best-practices/SKILL.md` |

---

# context-mode — MANDATORY routing rules

You have context-mode MCP tools available. These rules are NOT optional — they protect your context window from flooding. A single unrouted command can dump 56 KB into context and waste the entire session.

## BLOCKED commands — do NOT attempt these

### curl / wget — BLOCKED

Any Bash command containing `curl` or `wget` is intercepted and replaced with an error message. Do NOT retry.
Instead use:

- `ctx_fetch_and_index(url, source)` to fetch and index web pages
- `ctx_execute(language: "javascript", code: "const r = await fetch(...)")` to run HTTP calls in sandbox

### Inline HTTP — BLOCKED

Any Bash command containing `fetch('http`, `requests.get(`, `requests.post(`, `http.get(`, or `http.request(` is intercepted and replaced with an error message. Do NOT retry with Bash.
Instead use:

- `ctx_execute(language, code)` to run HTTP calls in sandbox — only stdout enters context

### WebFetch — BLOCKED

WebFetch calls are denied entirely. The URL is extracted and you are told to use `ctx_fetch_and_index` instead.
Instead use:

- `ctx_fetch_and_index(url, source)` then `ctx_search(queries)` to query the indexed content

## REDIRECTED tools — use sandbox equivalents

### Bash (>20 lines output)

Bash is ONLY for: `git`, `mkdir`, `rm`, `mv`, `cd`, `ls`, `npm install`, `pip install`, and other short-output commands.
For everything else, use:

- `ctx_batch_execute(commands, queries)` — run multiple commands + search in ONE call
- `ctx_execute(language: "shell", code: "...")` — run in sandbox, only stdout enters context

### Read (for analysis)

If you are reading a file to **Edit** it → Read is correct (Edit needs content in context).
If you are reading to **analyze, explore, or summarize** → use `ctx_execute_file(path, language, code)` instead. Only your printed summary enters context. The raw file content stays in the sandbox.

### Grep (large results)

Grep results can flood context. Use `ctx_execute(language: "shell", code: "grep ...")` to run searches in sandbox. Only your printed summary enters context.

## Tool selection hierarchy

1. **GATHER**: `ctx_batch_execute(commands, queries)` — Primary tool. Runs all commands, auto-indexes output, returns search results. ONE call replaces 30+ individual calls.
2. **FOLLOW-UP**: `ctx_search(queries: ["q1", "q2", ...])` — Query indexed content. Pass ALL questions as array in ONE call.
3. **PROCESSING**: `ctx_execute(language, code)` | `ctx_execute_file(path, language, code)` — Sandbox execution. Only stdout enters context.
4. **WEB**: `ctx_fetch_and_index(url, source)` then `ctx_search(queries)` — Fetch, chunk, index, query. Raw HTML never enters context.
5. **INDEX**: `ctx_index(content, source)` — Store content in FTS5 knowledge base for later search.

## Subagent routing

When spawning subagents (Agent/Task tool), the routing block is automatically injected into their prompt. Bash-type subagents are upgraded to general-purpose so they have access to MCP tools. You do NOT need to manually instruct subagents about context-mode.

## Output constraints

- Keep responses under 500 words.
- Write artifacts (code, configs, PRDs) to FILES — never return them as inline text. Return only: file path + 1-line description.
- When indexing content, use descriptive source labels so others can `ctx_search(source: "label")` later.

## ctx commands

| Command       | Action                                                                                |
| ------------- | ------------------------------------------------------------------------------------- |
| `ctx stats`   | Call the `ctx_stats` MCP tool and display the full output verbatim                    |
| `ctx doctor`  | Call the `ctx_doctor` MCP tool, run the returned shell command, display as checklist  |
| `ctx upgrade` | Call the `ctx_upgrade` MCP tool, run the returned shell command, display as checklist |

## Authenticated testing (Playwright E2E + agent-browser)

The dashboard needs a Clerk session. Playwright signs in as the existing Google-signed-up E2E user via a Clerk sign-in token (no OAuth, no password) and saves the session to `playwright/.auth/user.json` (gitignored).

- One-time setup: copy `.env.e2e.example` to `.env.e2e.local` (gitignored) and fill `CLERK_SECRET_KEY` (must be `sk_test_`), `E2E_CLERK_USER_ID`, `E2E_CLERK_USER_EMAIL`. Ensure the user has a Mongo doc: `cd apps/api && bun run seed:e2e-user` (insert-only, safe to re-run).
- Save/refresh the session: `bun run auth:state` (from `apps/web`).
- Run specs: `bun run test:e2e` (generation is stubbed; other API calls hit the real local API, so this is a real account).
- agent-browser: `agent-browser --state playwright/.auth/user.json open https://visual-ai.localhost/create/image`
- Automation must only ever use this e2e session. The web app sends `X-Automated-Browser` when `navigator.webdriver` is set, and the API (`blockAutomatedRealUser`, active when `E2E_USER_IDS` is set) returns 403 for any other account. The e2e user is in `E2E_USER_IDS` (fake Replicate) and `ADMIN_USER_IDS`; your personal account must be in neither `E2E_USER_IDS` nor an automated session.
- If you land on `/signin`, the Clerk session expired: re-run `bun run auth:state`.
- Dev URLs: `https://visual-ai.localhost` (web), `https://api.visual-ai.localhost` (API) via portless; override e2e with `E2E_WEB_URL` / `E2E_API_URL`. Servers are never started by the tests.
