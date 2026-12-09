# 0017. Sign in with Apple

| Field | Value |
|---|---|
| Status | **Accepted** (owner approved MIGRATION_PLAN D1–D14 on 2026-12-09) |
| Date | 2026-12-09 |
| Deciders | Tech lead + product owner |
| Related | [auth.md](../architecture/auth.md), [backend-changes.md](../architecture/backend-changes.md) BC-25, [0006](0006-auth-token-storage-and-web-fallback.md) |

## Context

- **Guideline 4.8** ([apple-policy-and-hig.md](../research/apple-policy-and-hig.md) §1a):
  - It applies because Google Sign-In sets up and authenticates the primary account. None of the exceptions apply.
  - The app "must also offer as an equivalent option another login service" that:
    - limits data to name and email
    - allows a private email
    - doesn't track for ads
  - In practice that service is Sign in with Apple. Google can't hide the email.
- **Requirements** (§8):
  - A **paid** Apple Developer Program membership, which we don't have yet.
  - `expo-apple-authentication` with `ios.usesAppleSignIn: true`.
  - Server-side JWS (ES256) verification of `iss`, `aud`, `exp` and `nonce`.
  - Name only on the **first** authorization.
  - Private-relay emails that need registered sender sources (SPF/DKIM).
  - Token revocation (`POST https://appleid.apple.com/auth/revoke`) on account deletion.
  - The button must be **no smaller than** the Google button and visible without scrolling.
  - Web support needs a Services ID.
- **Guideline 5.1.1(v):** account deletion in-app. Apple accounts need revocation (§1c, §8).

## Options considered

| | A. Add Sign in with Apple (proposed) | B. Drop Google sign-in on iOS | C. Ship without Sign in with Apple |
|---|---|---|---|
| Passes 4.8 | Yes | Yes (exception 1) | **No**: rejection |
| Users who signed up with Google on the web | Use Google on iOS | **Locked out** unless they set a password through reset | n/a |
| Backend work | BC-25 (endpoint, keys, encrypted Apple refresh token, revoke) | None | None |
| Needs a paid account | Yes | No | No |

## Decision (proposed)

Option **A**, built and kept **behind flags** until the paid account exists (lead decision 5).
- **Build-time client flag:** `EXPO_PUBLIC_APPLE_SIGN_IN`. It is **on in every App Review build** and hidden in the web preview until a paid account exists.
- **Server flag:** `APPLE_SIGN_IN_ENABLED` (endpoint and keys live).
- **`/config.features.appleSignIn`** is only the server's "endpoint is live" signal. The button shows when the build flag is on **and** the server does not say `false`.
- **At submission the flag must be ON**, so the reviewed build shows the feature. Hiding it at review would breach 2.5.19 ([0016](0016-eas-update-runtime-version-policy.md)).
- Together with Block (BC-22), this is a **launch blocker for the store**, not for the demo.

| Area | Rule |
|---|---|
| Client | `expo-apple-authentication`. Render `AppleAuthenticationButton` only when `isAvailableAsync()` is true. Same height as, and placed above or beside, the Google button on login and register |
| Nonce | Generate a random raw nonce; pass its SHA-256 to Apple; send the raw nonce to the API |
| API call | `POST /auth/apple {identityToken, authorizationCode, nonce, fullName?}` → 200 `{ user, accessToken, refreshToken }`, the same shape as `/auth/google` (BC-25) |
| Verification | Apple JWKS via `jose`. Check `iss = https://appleid.apple.com`, `aud ∈ APPLE_BUNDLE_IDS`, `exp` and `nonce` |
| Apple refresh token | Exchange `authorizationCode` using a `client_secret` JWT (`APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`). Store it encrypted with `APPLE_CREDENTIALS_ENC_KEY` (migration 0009) |
| Name | Saved on first authorization only, because Apple won't send it again |
| Relay email | Accept `@privaterelay.appleid.com`. Register the outbound sender in Apple's relay settings. **Unconfirmed** whether a Gmail API sender on `gmail.com` can be registered and pass SPF/DKIM |
| Account deletion | Revoke the Apple token **before** deleting the user (5.1.1(v)) |
| Notifications | Optional `POST /auth/apple/notifications` for `consent-revoked` / `account-deleted` |
| Web | Later. Needs a Services ID and return URLs |

## Consequences

**Positive**
- Unblocks App Store submission under 4.8.
- Gives privacy-conscious users a login.

**Negative**
- **Backend secrets:** four new secrets, an encrypted credential table, and token revocation in the deletion path. All of it is behind approval (BC-25).
- **Account mismatch:** relay emails won't match existing accounts, so a user may end up with two accounts. BC-25 links by email only when the existing account is verified (the same rule as BC-20); otherwise it creates a new account.
- **Web gap:** Apple-created accounts can't sign in on the web until web Sign in with Apple ships. Password reset is the workaround.

**Open questions for the owner**
- Approve BC-25, including its verified-email linking rule.
- Choice of transactional email sender for the relay: the Gmail API sender may not pass relay SPF/DKIM (unconfirmed).

## Links

- [apple-policy-and-hig.md](../research/apple-policy-and-hig.md) §1a, §1c, §8
- [stack-and-hosting.md](../research/stack-and-hosting.md) §0 H, §10
- https://developer.apple.com/app-store/review/guidelines/ (4.8) (checked 2026-12-09)
- https://docs.expo.dev/versions/latest/sdk/apple-authentication/ (checked 2026-12-09)
- https://developer.apple.com/documentation/signinwithapple/verifying-a-user (checked 2026-12-09)
- https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens (checked 2026-12-09)
- https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service (checked 2026-12-09)
- https://developer.apple.com/help/account/reference/supported-capabilities-ios/ (checked 2026-12-09)
