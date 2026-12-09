# 0010. Biome replaces ESLint (one root config)

| Field | Value |
|---|---|
| Status | Accepted |
| Date | 2026-12-09 |
| Deciders | Tech lead |
| Related | [0007](0007-monorepo-pnpm-turborepo.md), [mobile-layers.md](../architecture/mobile-layers.md), [monorepo.md](../architecture/monorepo.md) |

## Context

- **Repo today** ([data-and-tooling.md](../discovery/data-and-tooling.md) §7, §9):
  - Both apps use ESLint 10 flat config, without type-aware rules. The web adds `eslint-plugin-react-hooks` and `eslint-plugin-react-refresh`.
  - There is no formatter.
  - CI doesn't run lint.
- **Org standard:** Biome, not ESLint/Prettier.
- **Expo template** lints with `expo lint` (`eslint-config-expo`), which brings the React Compiler and hooks rules and needs typescript-eslint, and therefore TS 6 ([stack-and-hosting.md](../research/stack-and-hosting.md) §0 E).
- The mobile layer rules need import restrictions ([mobile-layers.md](../architecture/mobile-layers.md)). Biome rules checked 2026-12-09:
  - `noRestrictedImports` (style; `patterns` with gitignore-style `group` since v2.2.0; options `paths`, `importNames`, `allowImportNames`, `message`) — https://biomejs.dev/linter/rules/no-restricted-imports/
  - `noPrivateImports` (correctness, v2.0.0; `@public` / `@package` / `@private` JSDoc tags; formerly `useImportRestrictions`) — https://biomejs.dev/linter/rules/no-private-imports/

## Options considered

| | A. Biome 2.6.10 only (chosen) | B. ESLint everywhere (+ Prettier) | C. Biome for format/lint + ESLint only for React Compiler rules on mobile |
|---|---|---|---|
| Org standard | Yes | No | Partly |
| React Compiler / hooks lint | Hooks rules only (`useExhaustiveDependencies`, `useHookAtTopLevel`); compiler rules lost | Full (`eslint-config-expo`) | Full |
| Tools to maintain | One | ESLint + plugins + Prettier | Two |
| Speed | Fast | Slower | Mixed |
| Type-aware rules | Biome's own inference | Needs typescript-eslint (pins TS `<6.1`) | Mixed |

## Decision

1. **Biome 2.6.10** with **one root `biome.json`**:
   - `vcs.enabled: true`, `clientKind: "git"`, `useIgnoreFile: true`.
   - Per-area `overrides[].includes` for apps and packages. Nested configs are used only if needed (`root: false`, `extends: "//"`).
2. **Migration:**
   - Run `biome migrate eslint --write` to carry over the existing rules (for example `no-empty` with `allowEmptyCatch`, and unused-vars with `^_` ignore patterns).
   - Then delete `eslint.config.js`, `eslint`, `typescript-eslint`, `@eslint/js`, `globals`, `eslint-plugin-react-hooks` and `eslint-plugin-react-refresh` from both apps.
   - The Expo app never gets ESLint: no `expo lint`.
3. **Formatting the legacy code:**
   - Land it as **one mechanical commit** (`chore: format with biome`) with no logic changes.
   - Add its hash to `.git-blame-ignore-revs`.
   - Web and API tests and builds must pass on that commit.
4. **CI:** a `lint` job runs `pnpm biome ci .`.
5. **Layer boundaries:**
   - `noRestrictedImports` with `patterns` in `overrides` for `apps/mobile/src/**`.
   - `noPrivateImports` for package internals.
   - A small `tsx` script (`tooling/scripts/check-imports.ts`) for any rule Biome can't express, such as relative-path escapes.
   - Whether `@/` aliases match `patterns` is unverified. The script covers it if not.

## Consequences

**Positive**
- One fast tool for lint and format across all apps and packages.
- The org standard is met, and lint runs in CI for the first time.

**Negative**
- **React Compiler lint coverage from `eslint-config-expo` is lost.** The compiler bails out silently on rule-breaking components. Mitigations:
  - Biome hooks rules are on as errors.
  - Code review watches for mutation during render.
  - Profile hot screens ([performance.md](../architecture/performance.md)).
- **Parity gap:** `react-refresh/only-export-components` has no verified Biome equivalent. Fast Refresh in Vite and Metro degrades only to a full reload.
- **History noise:** the formatting commit touches most web and API files. `.git-blame-ignore-revs` keeps blame useful.

**Follow-ups**
- Re-check Biome releases for React Compiler-aware rules at each Biome upgrade.

## Links

- [data-and-tooling.md](../discovery/data-and-tooling.md) §7, §9, §13 #11
- [stack-and-hosting.md](../research/stack-and-hosting.md) §0 E, §2 (Biome has no `typescript` peer)
- https://biomejs.dev/linter/rules/no-restricted-imports/ (checked 2026-12-09)
- https://biomejs.dev/linter/rules/no-private-imports/ (checked 2026-12-09)
- https://biomejs.dev/blog/biome-v2/ (checked 2026-12-09)
