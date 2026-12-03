# SnapWorth Backend

`Backend/` is the single shared backend for SnapWorth's web, Android and iOS apps: Supabase Auth, PostgreSQL with Row Level Security (RLS), Storage, Realtime, and Edge Functions. Provider secrets (AI moderation and pricing keys) stay here, server-side, and never ship in an app.

## What is built

| Area                 | Where                                                  | What it does                                                                                                       |
| -------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Feed discussion      | `supabase/migrations/20261005000000_feed_comments.sql` | Profiles, feed posts, comments with one level of replies, reports, and the RLS policies that decide who sees what. |
| Chats                | `supabase/migrations/20261029*_chat*.sql`              | Listings (the minimum a chat needs), conversations, messages, offers, pickups, blocks, reports, and their RLS.     |
| Photos               | `supabase/migrations/20261110000000_photo_storage.sql` | Storage buckets for scan photos (private, signed links) and profile photos (public), and who may write where.       |
| Flips, collections   | `supabase/migrations/20261110000100_flips_and_collections.sql` | What an owner paid for each scan (`scan_history.paid_php`), and their collections of scans. Owner-only. |
| Moderation           | `supabase/functions/moderate-content/`                 | Screens each new comment and approves or holds it. Fail-closed: nothing is public until it has been screened.      |
| Moderation providers | `supabase/functions/_shared/providers/moderation.ts`   | `openai` (OpenAI's free moderation endpoint) for real use; `rules` (a fixed word list) for local development.      |
| Deleting accounts    | `supabase/functions/delete-account/`                   | Deletes the caller's account for good: their Storage files, then their Auth user, which every table cascades from. |
| Development data     | `supabase/seed/`                                       | The demo accounts, the two feed posts the app ships with and their comments, and the market listings.              |
| Tests                | `supabase/tests/`, `scripts/`                          | Database behaviour tests and Edge Function tests, run in CI on every push.                                         |

### How comments work

- **Posting:** the app inserts the comment (it starts `pending`), then calls `moderate-content`. The function sets it to `approved` or `held` using the service role, which is the only way those fields can change.
- **Who sees what:** everyone sees approved comments on approved posts. An author also sees their own `pending` or `held` comment, labelled as such in the app. Nobody else does.
- **Replies:** a reply points at a top-level comment on the same post. Replying to a reply joins the same thread, so threads stay one level deep.
- **Deleting:** only your own, through `delete_own_comment`. It is a soft delete; replies stay under a "removed" placeholder.
- **Reporting:** only other people's comments, once each. Three reports hold an approved comment for review automatically.
- **Limits:** 1 to 280 characters (trimmed), at most 10 comments a minute per account.
- **Fail-closed moderation:** with no provider configured, comments are held for review. If the provider is temporarily down, the comment stays pending and the call can be retried.

### How chats work

- **Starting:** `start_conversation(listing_slug)` opens the caller's conversation with the listing's seller, or returns the one they already have. One conversation per buyer and listing; nobody can message themselves.
- **Who sees what:** only the buyer and the seller see a conversation or its messages. Realtime applies the same rule, so new messages and answers stream only to those two.
- **Messages:** text (1 to 1,000 characters, trimmed), a price offer with an optional note, or a proposed pickup (where and when). The device picks each message's id, so a resend after a dropped connection lands once.
- **Meetups on the map:** a pickup, or a viewing for someone who wants to see the item in person first, carries a pin anywhere in the Philippines (`meetup_lat`, `meetup_lng`, held to that box) and the name its sender gave it. The busy public places in `meetup_spots` are offered as suggestions; a meetup that names one by key gets that place's name and pin from the table, whatever the app sent, so a suggested place always shows where it really is. Keep the list in step with `Frontend/shared/src/types/meetup-spots.ts`; a unit test compares them.
- **Offers and pickups:** a new offer from either side counters the one still open. Only the other person can answer, through `respond_to_offer` and `confirm_meetup`; a client can never write a status directly.
- **Reading:** `mark_conversation_read`; `conversation_list()` counts what the caller hasn't read.
- **Closing:** once a listing sells, its conversations are read-only and list under Past.
- **Safety:** `set_block` stops messages both ways in every conversation between two people; the blocked person can't see who blocked them. Either person can report a conversation, once. Private messages are not put through moderation.
- **Limits:** at most 30 messages a minute per account.

The client's errors map from the database's codes: `SWCLO` (closed), `SWBLK` (blocked) and `SWOLD` (offer no longer open).

### How photos work

- **Scan photos** (`scan-photos`, private): after a scan is saved, the app uploads its photo to `<user id>/<scan id>.jpg` and records it in `scan_history.photo_path`. Only the owner can read it, through signed links that last 12 hours. A photo can only be uploaded for a scan its owner has saved, so the scan limit (60 an hour) limits photos too. Listing or posting a scan will add a read policy for its photo (see the migration's comment).
- **Profile photos** (`avatars`, public): one per person, `<user id>/avatar.<jpg|png|webp>`. The owner sets `profiles.avatar_url` to its public URL; the database refuses any other URL, including the same path on another host (it compares with the sign-in token's issuer, so locally the app must use the address the CLI prints).
- **Writing:** each person adds, replaces and deletes only in their own folder.

## Setting up a Supabase project

You need the [Supabase CLI](https://supabase.com/docs/guides/cli) (`npx supabase` works) and a project from [supabase.com](https://supabase.com).

1. **Link and migrate** (from `Backend/`):

   ```sh
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push --include-seed   # leave out --include-seed for production
   ```

2. **Anonymous sign-ins are not used.** The app never signs a device in anonymously: looking around works signed out, and posting, voting, saving, messaging and snapping need a real (email or Google) account. The setting can stay off.

3. **Deploy moderation** and choose its provider:

   ```sh
   npx supabase functions deploy moderate-content
   npx supabase secrets set MODERATION_PROVIDER=openai OPENAI_API_KEY=<key>
   # or, for development only:
   npx supabase secrets set MODERATION_PROVIDER=rules
   ```

4. **Point the apps at the project:** copy `Frontend/web/.env.example` to `Frontend/web/.env.local` (and the same for `Frontend/mobile/`) and fill in the project URL and **anon** key from Dashboard → Project Settings → API. Never put the service-role key in an app. Expo loads `.env.local` on `expo start`. Restart the dev server after changing these values.

Without step 4 the apps still work: comments are kept on the device, under the same rules, so the UI can be built and tested before a project exists.

## Camera price estimation

`supabase/functions/estimate-price/` implements the camera-only Gemini prototype. It validates
the caller's Supabase session, accepts a JPEG/PNG/WebP up to 4 MiB, sends image bytes to Gemini,
and validates a PHP estimate/range/explanation or an explicit unable-to-estimate result. The
key is never sent to the app. The function keeps nothing: the app saves a successful estimate to
`scan_history` and uploads its photo to Storage afterwards (see "How photos work").

The function uses the existing `AI_PROVIDER=gemini` and `AI_API_KEY` Edge Function secrets.
`AI_MODEL` optionally overrides the default `gemini-3.6-flash`; use a model available on your
free tier. When the model is overloaded (500/503) or a try runs out of time, the call moves on to
lighter models (`AI_FALLBACK_MODELS`, comma-separated; by default `gemini-3.5-flash-lite` then
`gemini-3.1-flash-lite`), all within the same overall time limit. An optional second key,
`AI_API_KEY_2`, takes over when the first one answers 429 (its quota is spent) and hands back when
the second runs out; with neither key left, the app gets an explicit retry error. The prototype also has a per-instance guard of two requests/minute and ten/day per
user; this is not a durable project-wide quota across multiple Edge instances. Before a public
launch, add a shared persistent quota and abuse controls for anonymous signups.

The default uses medium reasoning, a 4,096-token budget shared by reasoning and output,
a concise explanation, and up to three assumptions. Other model overrides use low reasoning.
`AI_THINKING_LEVEL` optionally overrides reasoning (`minimal`, `low`, `medium`, `high`); choose a
level supported by the selected model (3.8 Flash does not support minimal). Keep these settings
on the server. The prompt checks identification, visible condition and completeness, and asks
for missing details when necessary rather than inventing an exact model or functionality.
The user's selected deployment configuration is `AI_MODEL=gemini-3.6-flash` and
`AI_THINKING_LEVEL=medium`. Worthy's chat (`worthy-chat`) uses its own, lighter model,
`AI_CHAT_MODEL` (default `gemini-3.5-flash-lite`), since it writes a few sentences from data the
app sends rather than reading a photo; `AI_MODEL` is the pricing model. Timing varies, and the
free-tier quota can block estimates until its applicable limit resets. The five-photo
[3.6 comparison](../docs/benchmarks/gemini-3.6-comparison.md) records provider errors and
timings for low and medium reasoning. These tests do not establish pricing accuracy.

The camera needs a signed-in account (the app asks for one before Snap); it no longer makes an
anonymous session for it, so Anonymous Sign-Ins can stay off.

After signing into the Supabase CLI with `supabase login`, deploy from `Backend/`:

```sh
supabase functions deploy estimate-price --project-ref ofnkthxiexmbmyhjevbm --use-api
```

The function intentionally disables gateway JWT verification because it validates the bearer
token itself with Supabase Auth. It rejects unauthenticated callers before any Gemini call.
Never remove the function's session validation.

Run isolated handler tests from the repository root:

```sh
node --experimental-strip-types --test Backend/supabase/functions/estimate-price/pricing_test.mjs
```

For one real Gemini call using a non-sensitive repository image, fill in the ignored
`Backend/supabase/.env.local`, then run:

```sh
node --experimental-strip-types Backend/scripts/check-pricing.mjs
```

This smoke test exercises pricing logic and the Gemini API; it does not test deployed
Supabase authentication. Actual private photos should not be used in development because
Google's unpaid API terms permit product-improvement use of inputs and outputs.

## Email codes: signing up and resetting a password

Both emails carry a 6-digit code the phone app asks for: a new account enters it to finish signing
up, and a forgotten password is reset with it (the reset email keeps a link too, for another
device). The emails are designed in the app's look: `supabase/templates/confirm-signup.html` and
`supabase/templates/reset-password.html`. In the Supabase dashboard:

1. **Authentication → Emails → SMTP Settings**: set up a sender (Resend, Brevo, Postmark…).
   Supabase's built-in sender only reaches the project team's own addresses, and only a few emails
   an hour for the whole project: past that it refuses (`over_email_send_rate_limit`) and the app
   says to wait. With your own sender, raise the limit under **Authentication → Rate Limits**.
2. **Authentication → Emails → Templates**: paste each file's HTML into its template, with
   subjects "Your SnapWorth code" (Confirm signup) and "Your SnapWorth reset code" (Reset
   password).
3. **Authentication → Sign In / Providers → Email**: turn on **Confirm email** for sign-up codes.

The app's side: `VerifyEmailView` and `features/auth/email-code.ts`. Logging in to an account that
never entered its sign-up code sends a fresh one and asks for it. With **Confirm email** off,
accounts are signed in at once. Google sign-in never asks for a code: Google has already confirmed
the address. Sign-up, log in and reset also catch common email typos (`gmail.con`, `gmial.com`)
and offer the fix.

## Deleting an account

`supabase/functions/delete-account/` is what Profile → Delete account calls. It checks the
caller's session with Supabase Auth (gateway JWT verification is off, as for `estimate-price`),
requires `{ "confirm": "DELETE" }`, removes everything under the caller's folder (`<user id>/…`)
in the `avatars` and `scan-photos` buckets (a bucket that doesn't exist yet is skipped), then
deletes the Auth user with the service role. Every table that refers to a person cascades from
that; `supabase/tests/account_deletion_test.sql` fails if a table is added that doesn't, or that
would block the delete. A bucket that keeps people's files under another name must be added to
`accountBuckets` in `account.ts`. Deploy it from `Backend/`:

```sh
npx supabase functions deploy delete-account
node --test supabase/functions/delete-account/account_test.mjs   # the handler's tests, without Deno
```

## Running the tests

```sh
Backend/scripts/test-db.sh         # migrations, RLS, seed: a throwaway local Postgres, no Docker
Backend/scripts/test-db.sh --upgrade  # the same migrations on top of rows like the live project's
Backend/scripts/test-functions.sh  # Edge Function typecheck and unit tests (needs Deno)
Backend/scripts/chat-sim/run.sh    # two phones chatting, and a third trying to get in (needs Frontend's npm deps)
```

`test-db.sh` needs Postgres 15+ server binaries (`initdb`, `pg_ctl`, `psql`). It applies a small stand-in for Supabase's `auth` schema and roles (`supabase/tests/support/supabase_stub.sql`), then the migrations, the seed, and every `*_test.sql`, acting as anonymous visitors, different signed-in users, and the server.

`test-db.sh --upgrade` rehearses a deploy. It applies the migrations the live project already has (`live_through` in the script: move it forward after each deploy), loads rows like the live project's (`supabase/tests/upgrade/01_live_data.sql`: the demo seed, plus real accounts with chats, offers, a meetup, comments, reports, Hanap and a suki), applies the newer migrations over them, and checks that the rows survived, that the backfills keep old listings public, and that what the current app does still works (`after_migrations_test.sql`). It then runs the seeds again over the result and checks that nothing real was overwritten (`after_reseed_test.sql`). Add a row to `01_live_data.sql` and a check whenever a migration changes how old data behaves.

### Chat on two devices

`scripts/chat-sim/run.sh` checks chat end to end without Docker or a Supabase project. It starts Postgres with every migration and seed, puts `chat-sim/gateway.cjs` in front of it, and runs `two-devices.ts`. In that scenario, two phones (each its own Supabase client and account, running the app's real chat adapter and service) message, make and answer offers, and arrange a pickup. A third account, forged and edited tokens, and a signed-out visitor try to read, write, change and listen in on the conversation, through the app and through raw API calls.

The gateway is a stand-in, not Supabase. It does what Supabase's gateway does for security: it checks the JWT, then runs each query in Postgres as that caller (`set local role` plus `request.jwt.claims`), so the database's row-level security, grants and functions decide everything, as they do behind PostgREST. Its Realtime stand-in reads each changed row again as each subscriber and sends it only if their select policy allows, which is the check Supabase Realtime makes. It covers only what the chat uses. To see the apps against it, run `scripts/chat-sim/start.sh` and set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` to the URL and key it prints.

## Directory map

```text
Backend/
├── README.md
├── scripts/
│   ├── chat-sim/            (local two-device chat check)
│   ├── test-db.sh
│   └── test-functions.sh
└── supabase/
    ├── config.toml
    ├── migrations/
    ├── seed/
    ├── tests/
    │   └── support/
    └── functions/
        ├── _shared/providers/
        ├── estimate-price/        (planned)
        └── moderate-content/
```
