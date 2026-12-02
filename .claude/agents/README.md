# NU Exchange Claude Code agents

These are project subagents for Claude Code. Claude picks one automatically when your request matches its description, or you can call one by name.

| Agent | Use it for |
| --- | --- |
| supabase-db | Migrations, RLS, indexes, full-text search, storage policies |
| security-reviewer | Read-only review before merging (auth, RLS, secrets, uploads, admin) |
| ui-builder | React pages and components (Tailwind + shadcn, mobile-first) |
| jira-sync | Match commits to KAN tickets and propose status updates |
| qa-demo | Vitest / Playwright tests and the pre-demo check |
| content-writer | Help, safety, prohibited items, Terms, About copy |
| ai-features | AI search (F5.5) and campus map (F12) |

## How to use
From the repo root, run `claude`, then:

- Natural language: `Use the supabase-db agent to add the full-text search migration for F5.1`
- @-mention: type `@` and pick the agent, or type `@agent-security-reviewer review my changes`
- Whole session as one agent: `claude --agent security-reviewer`
- See running agents: `/tasks`

jira-sync connects to Atlassian on first use. If it says the tools are unavailable, run `/mcp` and sign in.
