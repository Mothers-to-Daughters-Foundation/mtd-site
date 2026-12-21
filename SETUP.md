# Setup Instructions

## Prerequisites

- Node.js 18+ 
- npm or yarn

## Installation

1. Install dependencies:
```bash
npm install
```

## Environment Variables

Create a `.env.local` file in the root directory with the following variables:

```bash
# Analytics - Google Tag Manager
NEXT_PUBLIC_GTM_ID=GTM-XXXXXXX

# Forms (if using Formspree)
NEXT_PUBLIC_FORMSPREE_ID=xxxxx

# Zeffy (if needed)
NEXT_PUBLIC_ZEFFY_URL=https://...

# Site URL (for sitemap)
NEXT_PUBLIC_SITE_URL=https://yourdomain.com

# Authentication & Database: Supabase
# Get these from https://app.supabase.com → your project → Settings → API
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Service role key: NEVER expose this in the browser.
# Used server-side only (user registration, admin operations).
# Get it from Settings → API → service_role key (keep it secret).
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

**Note:** See `docs/GTM_SETUP.md` for detailed instructions on setting up Google Tag Manager with GA4 and Microsoft Clarity.


## Test & Admin Accounts

To create test users, run `supabase/seed-users.sql` in the **Supabase SQL editor**
(https://app.supabase.com → your project → SQL editor → paste & run).

This creates:

| Role   | Email              | Password    |
|--------|--------------------|-------------|
| Mentee | test@m2d.test       | Test1234!   |
| Mentor | mentor@m2d.test     | Test1234!   |
| Admin  | admin@m2d.test      | Admin1234!  |

> ⚠️ Change these passwords immediately after first login in production.

## Sign-in links (no passwords)

Members sign in with a link emailed to them. In the Supabase dashboard:

1. **Authentication > URL Configuration:** set Site URL to the live site (for example `https://motherstodaughters.org`) and add `https://motherstodaughters.org/**` and `http://localhost:3000/**` to Redirect URLs.
2. **Authentication > Emails > Templates > Magic Link:** paste `supabase/templates/magic-link.html`. Its link opens `/auth/confirm` and works on any device. The default template also works, but only in the browser that asked for the link.
3. **Authentication > Emails > SMTP Settings:** connect a real email sender. Supabase's built-in sender only delivers to your own team's addresses and a few emails an hour.
4. **Authentication > Sign In / Providers:** keep Email on, and turn off "Allow new users to sign up". Accounts are created only through a join code.

## Development

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Building

Build for production:

```bash
npm run build
```

Start production server:

```bash
npm start
```

## Project Structure

- `src/app/` - Next.js App Router pages
- `src/components/` - React components
- `src/lib/` - Utility functions
- `src/styles/` - Global styles and design tokens
- `content/` - MDX content files (blog, events, news, pages)
- `public/` - Static assets (images, icons, PDFs)
- `docs/` - Documentation and migration files

## Content Management

Content is stored as MDX files in the `content/` directory:
- `content/blog/` - Blog posts
- `content/events/` - Events
- `content/news/` - News items
- `content/pages/` - Static pages

Each MDX file should include frontmatter with metadata.

## Redirects

Redirects are configured in `docs/migration/urls.csv`. The format is:
```
old_url,type,title,new_url,notes
```

Update this file with your Wix URL mappings, and they will be automatically loaded by Next.js.

## Forms

Forms are configured to use Formspree by default. Update `NEXT_PUBLIC_FORMSPREE_ID` in `.env.local` with your Formspree form ID.

Alternatively, you can modify the form components to use a different service or custom API routes.
