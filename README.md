# OpenGate — refreshed connected version

## What this package does
- Preserves the existing visual design.
- Connects the site to your Supabase project using the publishable key.
- Uses Supabase Auth for sign-up/sign-in.
- Stores community listings, posts, saved listings, and reports in Supabase.
- Keeps new submissions pending until moderator review.
- Shows a small set of official external opportunity links in `feeds.json`.

## Install (replace these files in the root of your GitHub repository)
1. `index.html`
2. `styles.css`
3. `app.js`
4. `supabase.js`
5. `feeds.json`

Keep your repository's other files if you have them. Do not upload the ZIP as a ZIP file; extract it first and upload the five files.

## Supabase setup
1. Open your Supabase project → SQL Editor → New query.
2. Open `schema.sql` from this package, copy all of it, paste into SQL Editor, and Run.
3. In Supabase → Authentication → URL Configuration, add your GitHub Pages site URL to Site URL / Redirect URLs.
4. In Authentication settings, choose whether email confirmation is enabled. If enabled, users must confirm their email before signing in.

## Make yourself a moderator (after creating your account)
Run this in SQL Editor, replacing the email with the email you used to create your account:

`update public.profiles p set role='admin' from auth.users u where p.id=u.id and u.email='YOUR-EMAIL-HERE';`

If no profile row exists yet, sign in once and then rerun the query.

## External listings: do you need to scrape?
No. Do not scrape sites or bypass their terms. OpenGate currently uses official links that send visitors to the original organization. `feeds.json` can display manually verified official links. Automatic imports require a public feed/API or written permission from the provider; no feed endpoints are invented or assumed.

## Important limitations
- This is a first connected baseline, not a fully production-audited marketplace.
- Moderation UI uses role checks, but admin/moderator database update policies and secure moderation workflows should be added before public launch.
- Saved external items are not yet saved to the database.
- No private/service-role key belongs in browser files.
