Check docs for project context.
Use the dedicated docs folder for storing ADRs and other pieces of knowledge instead of polluting the readme.

## Code quality and simplicity

- Trust internal TypeScript contracts.
- Validate data at external trust boundaries, not repeatedly
  throughout the application.
- Avoid redundant isRecord, isObject, typeof and null checks
  on already validated, correctly typed data.
- Do not use type assertions to bypass necessary validation.
- Do not add defensive try/catch blocks unless the error
  can be meaningfully handled.
- Let unexpected errors propagate to the appropriate
  error boundary.
- Do not silently swallow errors or invent fallback values.
- Do not write comments explaining self-explanatory code.
- Comments should explain why, not what.
- Avoid speculative abstractions and unnecessary wrappers.
- Inline trivial single-use helpers where appropriate.
- Prefer native Next.js and React patterns.
- Do not implement hypothetical edge cases.
- Delete unused code, imports, types and dependencies.
- Prefer simplicity over theoretical extensibility.

## Data returned to views

- Pages validate route inputs and pass them to the feature's server view. The
  view calls the data layer directly.
- The server-side data layer enforces access and returns a DTO containing only
  the fields the view needs. Select those fields at query time where possible,
  and map the result to the DTO before returning it.
- When a server view passes data to a Client Component, pass only the fields
  that component needs. Take a narrower subset of the view DTO when needed.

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
