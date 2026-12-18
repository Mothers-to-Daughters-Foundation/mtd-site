# M2D site: rules for contributors and coding agents

## Writing rules (apply to all site copy, UI text, docs, comments and commits)
- The organization is **Mothers to Daughters**, abbreviated **M2D**. Never write "MTD".
- No em dashes. Use a comma, colon, period or "to" for ranges. The only exception is
  text inside quote boxes (testimonials and pull quotes), which keeps the speaker's punctuation.

## Stack
- Next.js 14 App Router, React 18, CSS Modules with tokens in `src/styles/tokens.css`.
- Supabase (auth, Postgres, RLS). Server-only writes use `createAdminClient()`.
- Stripe for memberships, Zeffy for donations.
- Database changes go in a new numbered file in `supabase/migrations/`, written to be safe to run twice.

## Checks before pushing
`npx tsc --noEmit`, `npm run lint`, `npm test`, and a production build
(`NEXT_PUBLIC_SUPABASE_URL=https://x.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=x npx next build`).
