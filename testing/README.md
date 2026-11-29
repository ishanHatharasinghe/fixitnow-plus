# Supabase Test Data

Generate 100 local test identities and 100 approved service posts, then optionally push them to Supabase.

## Generated data

- 80 service-provider accounts
- 20 seeker accounts
- Unique email and password for each account
- Random Sri Lankan names and profile details
- 100 posts distributed across the provider accounts
- Providers are set to `approved` and `isVerified=true`

Credentials are stored only in:

- `testing/accounts.md`
- `testing/accounts.json`
- `testing/test_accounts.csv`

Do not use these credentials outside local testing.

## Generate local files

```powershell
python testing/seed_test_data.py
```

## Push to Supabase

Add a service-role or secret key to `testing/.env.local`:

```env
SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

Never place this key in `VITE_` variables or browser code.

Then run:

```powershell
python testing/seed_test_data.py --push
```

The script creates authenticated users through the Supabase Auth Admin API and then updates their profiles, private records, and generated posts. Re-running `--push` updates existing generated emails and replaces generated posts for those provider IDs.