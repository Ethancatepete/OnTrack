# INSPIRATION UI/UX revamp — completion pass

Date: 2026-07-30
Status: approved

## Context

`INSPIRATION/` holds five standalone HTML artifacts. Two drove this project's
visual language:

- `ora-landing.html` — light SaaS marketing page. Contributed the scroll-reveal
  pattern, section rhythm (eyebrow → heading → sub), segmented toggle, and the
  sticky translucent nav.
- `coding-tracker-dashboard.html` — dark LeetCode/Codeforces/GitHub tracker.
  Contributed the platform card, mini heatmap, streak header, animated numbers,
  and goal countdown.

The two disagree on palette (Ora is white/`#4e95ff`/Syne; the tracker is
`#0c0c0e` with orange/blue/lime). This project resolved that in favour of dark:
a brutalist obsidian/bone/blood/ash palette with Bebas display, keeping the
tracker's per-platform accent colours. **That decision stands and is not
revisited here.**

A prior session ported roughly 70% of the work:

- `src/app/globals.css` — Tailwind v4 `@theme` tokens, `.reveal` system,
  `prefers-reduced-motion` handling. Done.
- `/welcome` — committed across `bfbbc55`, `288925c`, `a12834a`. Done.
- `/` dashboard — `CodingTracker` and its sub-components ported. Uncommitted.
- `/inbox` — `EmailPanel`, `EmailStatsPanel`, `EmailList` rebuilt. Uncommitted.
- `src/components/ui/` — `Card`, `Reveal`, `AnimatedNumber`, `SegmentedToggle`.

`npx tsc --noEmit` passes against that state.

## Problem

Three gaps remain.

1. **Dashboard information architecture.** `src/app/page.tsx` renders eight flat
   stacked panels — roughly four screens of scroll. Per-platform content
   (contributions, rating, activity, connector config) is scattered rather than
   grouped.
2. **Form and connector components were never restyled.** `GitHubConfig` emits
   `<p role="status">PAT saved (encrypted).</p>` with no classes at all,
   rendering as unstyled browser default text. Input padding varies between
   files (`px-2 py-1`), and roughly six button class strings are hand-rolled
   copies of each other.
3. **Email page has minor inconsistencies** — hand-rolled buttons that predate
   the shared primitives.
4. **No page has an `<h1>`.** Both `/` and `/inbox` start their heading
   hierarchy at `<h2>`. `StreakHeader` renders `<h2>Coding Tracker</h2>` where
   the source artifact used `<h1>`. Screen-reader users get no document title
   and the outline is malformed on every authenticated page.
5. **One pre-existing test failure.** `tests/unit/app-shell.test.tsx` asserts
   `getByRole('heading', { name: 'ToWin' })`. The redesign correctly moved the
   logo from a heading to a `<Link>` — matching the Ora nav idiom, where the
   wordmark is an anchor and the `<h1>` belongs to page content — but the test
   was never updated. Baseline is 23 passing, 1 failing.

## Non-goals

- Changing the palette, typography, or token set.
- Touching `/welcome`.
- Restructuring `CodingTracker`, `EmailStatsPanel`, or `EmailList` internals.
- Adding framer-motion. The CSS `.reveal` + IntersectionObserver substitution
  is deliberate and stays.

## Design

### 1. Shared primitives

New files in `src/components/ui/`, following the conventions already set by
`card.tsx` and `segmented-toggle.tsx`: `cn()` for class joining, no external
deps, `focus-visible:outline-2 focus-visible:outline-offset-2
focus-visible:outline-blood` on every interactive element, and a JSDoc block
explaining why the component exists rather than what it does.

| File | Export | Responsibility |
| --- | --- | --- |
| `field.tsx` | `Field` | Wraps a control with an uppercase `text-ash` eyebrow label plus optional hint and error slots. Matches the existing `Panel` heading treatment on the dashboard. |
| `input.tsx` | `Input` | Single input style: `px-3 py-2`, `bg-white/[0.03]`, `border-[var(--border-subtle)]` moving to `--border-hover` on focus. `[color-scheme:dark]` so native date pickers render dark. |
| `button.tsx` | `Button` | Variants `primary` (bone on obsidian), `secondary` (bordered, transparent), `ghost`. Sizes `sm` and `md`. Handles `disabled` opacity. |
| `status-message.tsx` | `StatusMessage` | Tone `success` / `error` / `info`. Emits `role="alert"` for error and `role="status"` otherwise, so callers stop choosing wrong. |
| `disclosure.tsx` | `Disclosure` | Native `<details>`/`<summary>` collapsible. No JS state, no animation library, keyboard-accessible for free. |

`Button` and `Input` forward refs and spread the corresponding native prop
types, so they drop into existing `react-hook-form` and controlled-input call
sites without wrapper churn.

### 2. Dashboard restructure

`src/app/page.tsx` collapses from eight panels to three zones:

1. **Hero** — `CodingTracker`, unchanged.
2. **Triage row** — two columns: `AttentionList` plus the open-task list on the
   left, `ManualTaskForm` on the right.
3. **Platform detail** — a new client component,
   `src/components/dashboard/platform-detail.tsx`.

`PlatformDetail` owns a `SegmentedToggle` over `github | codeforces | leetcode`
and renders, for the active platform, its chart(s), activity feed, and a
`Disclosure`-wrapped connector config.

| Platform | Contents |
| --- | --- |
| GitHub | `ContributionGraph`, `GitHubConfig` |
| Codeforces | `RatingChart`, `CodeforcesActivitySection`, `CodeforcesUpcomingContests`, `CodeforcesConfig` |
| LeetCode | `LeetcodeRatingChart`, `LeetcodeActivitySection`, `LeetcodeConfig` |

**Visibility, not conditional mounting.** Each chart component fetches on mount
inside a `useEffect`. Conditionally mounting the active tab would refire those
requests on every switch. All three panels therefore render once and inactive
ones are hidden with the `hidden` attribute. Network cost is unchanged from
today (where all eight panels mount anyway); tab switching becomes free and
component state survives.

**Semantics.** `PlatformDetail` reuses `SegmentedToggle`, which is a
`role="radiogroup"`. Strict ARIA would prefer `tablist` with `aria-controls`
and roving tabindex. `/inbox` already uses `radiogroup` for the identical
"swap the content below" interaction, and matching it is worth more than
textbook correctness on one surface. Inactive panels use the `hidden`
attribute, which removes them from the accessibility tree, so the radiogroup
does not orphan focusable content.

### 3. Form and connector components

`github-config.tsx`, `codeforces-config.tsx`, `leetcode-config.tsx`, and
`manual-task-form.tsx` are rewritten against the primitives. Behaviour, fetch
calls, state machines, and `aria-label`s are preserved exactly — this is a
presentation change. The visible outcome is that every status and error message
gains styling, and input and button sizing become uniform.

### 4. Email page

`email-panel.tsx` swaps its hand-rolled retry and "Connect Gmail" buttons for
`Button`. `EmailStatsPanel` and `EmailList` are untouched.

### 5. Heading hierarchy

Each authenticated page gains exactly one `<h1>`.

- `StreakHeader` is promoted from `<h2>` to `<h1>`, restoring what the source
  artifact had and giving `/` a document title. Its visual styling does not
  change — `font-display text-3xl` already reads as a page title.
- `/inbox` gains an `<h1>Inbox</h1>` above the email panel. The existing
  `<h2>Notifications</h2>` then sits correctly beneath it, and `EmailPanel`'s
  internal `<h2>Connect Gmail</h2>` stops being an orphan top-level heading.
- The wordmark in `DashboardHeader` stays a `<Link>`. A logo that navigates
  home is a link, not a heading; making it an `<h1>` would give every page the
  same useless title and displace the real one.

`tests/unit/app-shell.test.tsx` is updated to assert
`getByRole('link', { name: 'ToWin' })`, matching the corrected semantics. This
is a fix to the assertion, not a loosening of it — the test still pins the
wordmark's accessible name.

## Toolchain note

`npm` and `npx` are broken in this environment. `/home/ec/.USB_files/Node_Linux/bin/npm`
is a plain file containing `require('../lib/cli.js')`, which resolves to a path
that does not exist; it should be a symlink to
`lib/node_modules/npm/bin/npm-cli.js`. The `drwxrwxrwx` permissions on that
tree indicate Node was copied onto a filesystem without symlink support, which
flattened the symlink into a stub.

Run project tooling through the local binaries instead, and never through a
pipe that swallows the exit code:

```
./node_modules/.bin/tsc --noEmit
./node_modules/.bin/vitest run tests/unit
./node_modules/.bin/next build
./node_modules/.bin/eslint .
```

Fixing the Node installation is out of scope for this change.

## Files

**New (6)**

- `src/components/ui/field.tsx`
- `src/components/ui/input.tsx`
- `src/components/ui/button.tsx`
- `src/components/ui/status-message.tsx`
- `src/components/ui/disclosure.tsx`
- `src/components/dashboard/platform-detail.tsx`

**Modified (6)**

- `src/app/page.tsx`
- `src/components/connectors/github-config.tsx`
- `src/components/connectors/codeforces-config.tsx`
- `src/components/connectors/leetcode-config.tsx`
- `src/components/tasks/manual-task-form.tsx`
- `src/components/connectors/email-panel.tsx`

**Modified for heading hierarchy (3)**

- `src/components/connectors/tracker/streak-header.tsx`
- `src/app/inbox/page.tsx`
- `tests/unit/app-shell.test.tsx`

## Verification

- `./node_modules/.bin/tsc --noEmit` clean.
- `./node_modules/.bin/next build` succeeds.
- `./node_modules/.bin/eslint .` clean.
- `./node_modules/.bin/vitest run tests/unit` — 24 passing, 0 failing. The
  baseline is 23 passing with 1 failing, so the count must rise by one and the
  failure must disappear.
- Every interactive element retains a visible focus ring.
- Existing `aria-label` values on inputs are preserved, since tests query by
  accessible name.
- `/` and `/inbox` each expose exactly one `<h1>`.
