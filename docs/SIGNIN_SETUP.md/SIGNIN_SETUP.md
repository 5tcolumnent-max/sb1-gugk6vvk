# Sign-in setup — Rex (5tcolumnent-max.github.io/sb1-gugk6vvk)

Setup guide for the sign-in upgrade: Google sign-in choices on the login page (Stage A), the Google provider enablement only Flip can do (Stage B), and the fingerprint second factor (Stage C).

## What is already built (code, on `main`)

Stage A — Google sign-in. The login page shows a "Continue with Google" button above the email/password form (src/components/GoogleSignInButton.tsx, wired into src/components/AuthPage.tsx). It uses Supabase signInWithOAuth({ provider: 'google' }) and returns to the site. Email/password sign-in is unchanged.

Stage C — Fingerprint second factor (passkey). Supabase's native passkeys are not available for this project, so the second factor is verified server-side by a Supabase Edge Function named passkey (supabase/functions/passkey/index.ts) using WebAuthn (@simplewebauthn/server).

After a successful first sign-in (Google or password), the app checks the Edge Function: if the user has enrolled a passkey, a fingerprint/face prompt must complete before the dashboard renders; if not enrolled, the app offers fingerprint setup. Client helpers are in src/lib/passkey.ts, the gate screen in src/components/PasskeyGate.tsx, and the state in src/lib/authContext.tsx and src/App.tsx.

The database tables (passkey_credentials, passkey_challenges, passkey_verifications) are in supabase/migrations/20261213054600_passkeys.sql and are already created in the Supabase project. The old client-only fingerprint sign-in (which stored tokens in the browser) was removed.

Tonight's rules still hold: sign-in is required on every launch and pre-existing sessions are voided.

## Stage B — Flip's steps (Google provider enablement)

Google sign-in will not work until Flip completes these steps himself. Flip types his own credentials and pastes the secret himself; nothing here needs a password or secret shared with anyone.

### Part 1 — Create the Google OAuth client (Google Cloud Console)

Step 1: Open https://console.cloud.google.com/ and sign in with Flip's Google account (5tcolumnent@gmail.com, his Fifth Column account).

Step 2: At the top, pick (or create) a Google Cloud project for this app.

Step 3: In the left menu, go to APIs & Services, then Credentials.

Step 4: Click + CREATE CREDENTIALS at the top, then OAuth client ID.

Step 5: If Google asks for the OAuth consent screen first, fill it in. User type: External. App name: Kingdom Guardian (or the app's name). User support email: 5tcolumnent@gmail.com. Developer contact information: 5tcolumnent@gmail.com. Save and continue through the scopes and test-users screens (no scopes or test users need to be added for this).

Step 6: Back at Create OAuth client ID, set Application type to Web application and Name to Kingdom Guardian (or the app's name).

Step 7: Under Authorized redirect URIs, click ADD URI and paste exactly: https://dmaydoibljhexcuimvzp.supabase.co/auth/v1/callback

Step 8: Click CREATE.

Step 9: Google shows a Client ID and a Client Secret. Copy both and keep the secret private; paste it only into the Supabase step below.

### Part 2 — Enable Google in Supabase (Supabase dashboard)

Step 1: Open https://supabase.com/dashboard/project/dmaydoibljhexcuimvzp/auth/providers and sign in to the Supabase dashboard if asked.

Step 2: Find Google in the provider list and click it to open its settings.

Step 3: Turn ON "Enable Sign in with Google".

Step 4: Paste the Client ID from Part 1 into the Client ID field.

Step 5: Paste the Client Secret from Part 1 into the Client Secret field.

Step 6: Leave the other options as they are. Click Save.

Step 7: Confirm the provider now shows as enabled.

### Part 3 — Try it

Step 1: Open https://5tcolumnent-max.github.io/sb1-gugk6vvk/ in a browser.

Step 2: On the login page, click Continue with Google.

Step 3: Choose Flip's Google account (5tcolumnent@gmail.com) and allow the sign-in when Google asks.

Step 4: The site signs in. If a fingerprint is enrolled, it asks for it (Stage C below). If none is enrolled yet, it offers setup.

## Stage C — Fingerprint enrollment (Flip's step, on his phone)

Enrollment is done by Flip himself, on his own phone, after the build is live. No one else can register his fingerprint.

Step 1: On his phone, open https://5tcolumnent-max.github.io/sb1-gugk6vvk/ and sign in (Google or email/password).

Step 2: After sign-in, the app shows a fingerprint setup screen. Tap the button to set up the fingerprint.

Step 3: The phone asks for the fingerprint (or face). Complete the phone's biometric prompt.

Step 4: Once enrolled, every later sign-in asks for the fingerprint as the second step before the dashboard opens. The fingerprint never leaves the phone; only a public key is stored in Supabase.

## If the fingerprint is lost or broken (recovery)

If Flip can still sign in but the fingerprint no longer works, he can remove the enrolled passkey from the app (the removal call exists in src/lib/passkey.ts) and re-enroll a new one.

If he is locked out entirely, a project admin can remove the row for his user from the passkey_credentials table in the Supabase dashboard (Table Editor), after which the next sign-in offers setup again. The email/password or Google first sign-in still works as the way back in.

## Verification (after Stage B is done)

Fresh visit to https://5tcolumnent-max.github.io/sb1-gugk6vvk/ shows the login page with both "Continue with Google" and the email/password form. Email/password sign-in still works exactly as before. Google sign-in works after Stage B is completed. The fingerprint prompt appears after the first sign-in once a passkey is enrolled.
