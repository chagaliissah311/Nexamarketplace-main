<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Repository workflow rules

- Treat the current working tree as authoritative. Inspect `git status --short` and the relevant `git diff` before editing or committing.
- Never run `git add -A`, `git add .`, `git reset`, `git checkout`, or broad revert commands unless the user explicitly names the exact scope and confirms the operation.
- Stage only files directly required by the current request. Do not include unrelated user changes, generated files, editor settings, or environment files.
- Before a commit, show the staged file list and run the narrowest relevant tests or build. If validation fails, do not push.
- Do not push automatically after editing. Ask for explicit confirmation immediately before `git push`.
- Never commit `.env`, credentials, API keys, database URLs, tokens, or other secrets. If a secret appears in chat, screenshots, logs, or files, advise rotating it.
- Preserve existing user changes. Do not restore, delete, or rewrite files merely to make a diff smaller; ask first when the requested scope is ambiguous.
- For a rollback, prefer a clearly named revert commit and list exactly which commit and files it affects before running it.
