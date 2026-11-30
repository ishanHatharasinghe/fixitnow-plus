# Supabase setup

The app now uses Supabase Auth, Postgres, Realtime, and Storage. It starts with an empty Supabase database; Firebase data is not copied.

## 1. Create a Supabase project

Create a project in the Supabase dashboard and save the **database password** somewhere safe. This is separate from your Supabase account password. The app does not need the database password.

The free plan has storage, bandwidth, and database quotas, and inactive projects may pause. Check the current Supabase plan limits before uploading lots of media.

## 2. Create the tables and storage buckets

In the project dashboard, open **SQL Editor**, create a query, paste all of [`supabase/schema.sql`](./supabase/schema.sql), then run it. This creates the tables, row-level security policies, Realtime publication entries (including `profiles`, `profile_private`, and `posts` for Admin dashboard updates), and the `public-media` and `private-verification` storage buckets. Public browsing only exposes approved posts while their provider is currently approved; existing posts become visible again after provider re-approval. If you already ran an older version, run the current complete file again.

If SQL Editor reports `relation "public.profiles" does not exist`, make sure you are running the latest complete `supabase/schema.sql` from the top. The admin-check function depends on the profiles table, which is created earlier in the corrected script.

## 3. Add the browser-safe project settings

In **Project Settings → API**, copy the Project URL and the publishable key (or legacy `anon` key). In the project folder, make an ignored local environment file:

```powershell
Copy-Item .env.example .env.local
```

If `.env.local` already exists, edit it instead of copying over it.

Open `.env.local` and replace the example values:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
```

The publishable/anon key is intended for browser use; database access must still be protected by the schema's row-level security policies. Never put the database password or `service_role`/secret key in a `VITE_` variable or browser code. `.env.local` is ignored by Git; do not send its values in chat.

## 4. Configure email sign-in

In **Authentication → URL Configuration**, set the Site URL and add these Redirect URLs:

- `http://localhost:5173/**` for local development
- `https://fixitnowplus.netlify.app/**` for the deployed app

When email confirmation is enabled, the signup confirmation link returns the user to Edit Profile; if confirmation fails to arrive, use **Resend confirmation email** on the login page.

For development-only immediate login, open **Authentication → Sign In / Providers → Email** and turn off **Confirm email**. The app will then create a session and send the new provider to Edit Profile. Turn email confirmation back on before production.

Password recovery uses Supabase's default reset-link email template and redirects to `/reset-password`, where the user sets and confirms a new password. No custom email template or SMTP provider is required for this flow. If custom SMTP was enabled but is not working, disable it under **Authentication → Emails → SMTP Settings** to use Supabase's default email sender. The default sender has strict rate limits and is intended for testing; use a configured SMTP provider for production email delivery.

## 5. Run the app

From the project folder:

```powershell
npm run dev
```

Open the localhost URL printed by Vite. Verify signup/login, profile editing, a post with an image, bookings, messages, and reviews. For a production build, run `npm run build`.

Provider signup collects front and back ID images. When Supabase returns an authenticated session (for example, with **Confirm email** disabled during development), those files are uploaded to the private `private-verification` bucket. If email confirmation is enabled and signup does not return a session, sign in after confirming your email and upload the ID images from **Edit Profile → Personal Information**. Admins can review these private images from provider details; approval stays disabled until both images load and the admin confirms they reviewed them.

Profile pictures and cover images are stored in the public `public-media` bucket so they can be shown on public profiles. Providers can change them from **Edit Profile → Personal Information**.

## 6. Enable the first admin account

Sign up normally, then in **SQL Editor** promote only your own account, replacing the email below:

```sql
update public.profiles p
set role = 'admin'
from auth.users u
where p.id = u.id
  and lower(u.email) = lower('YOUR_EMAIL@example.com');
```

Do not add an admin role to signup form metadata; the database deliberately prevents self-assigning admin privileges.
