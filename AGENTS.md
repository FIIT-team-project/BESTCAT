Check docs for project context.
Use the dedicated docs folder for storing ADRs and other pieces of knowledge instead of polluting the readme.

# Testing

Run a smaller relevant set of tests and checks for the change. Avoid running the
full test suite by default, especially the end-to-end suite: it starts a Next.js
development server and Chromium and can be slow and resource intensive. Run the full
suite when explicitly requested or when the scope or risk of the change warrants it.

# Agents

This project uses the Payload CMS skill at `.agents/skills/payload/`.
Start with `.agents/skills/payload/SKILL.md` for a quick reference, then see `.agents/skills/payload/reference/` for detailed docs.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
