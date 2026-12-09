## Summary

<!-- What changes and why. Link the issue, ADR or plan section. -->

## Screenshots

<!-- UI changes only. Show both themes; delete this section otherwise. -->

| Light | Dark |
| --- | --- |
|  |  |

## Test plan

<!-- The commands you ran and what you checked by hand. -->

- [ ] `pnpm check`
- [ ] `pnpm --filter @marketplace/api test:local` (when `apps/api` changed)

## Checklist

- [ ] The PR title is a Conventional Commit (`feat(web): …`, `fix(api): …`, `chore: …`)
- [ ] One concern per PR. No unrelated formatting or refactors
- [ ] Web app unaffected, or the change to it is the point of this PR and is described above
- [ ] No secrets, tokens or `.env` files committed; new env vars are added to the `.env.example` files and the READMEs
- [ ] Migrations reviewed: new numbered files only, no edits to merged migrations, effect on existing rows described (or no migrations)
- [ ] No comments in code (`pnpm lint:comments`) and no `biome-ignore` suppressions
- [ ] Tests added or updated for the behaviour that changed
- [ ] Docs, ADRs and `CONTRIBUTING.md` updated where needed
- [ ] CI is green: `Lint & typecheck`, `Frontend (test · build)`, `Backend (test · build)`
