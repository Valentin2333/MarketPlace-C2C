# Copy and tone

> Voice rules come from the web's tone (frontend.md §9.5): friendly, short, second person. Strings marked *(web)* are kept verbatim or nearly so. Keys (`copy:…`) are what the other product docs reference.

## 1. Voice

| Do | Don't |
|---|---|
| Talk to "you". Keep it short: one idea per sentence. | Write passive, system-centred messages ("An error has occurred"). |
| Say what happened, then what to do ("Couldn't publish. Your photos are saved. Try again."). | Blame the user, or show codes and stack traces. |
| Use plain verbs: Log in, Sell, Message, Save, Report, Block. | Use marketing fluff or exclamation marks in errors. |
| Be calm and honest about limits ("This can take up to a minute"). | Over-promise ("instantly", "guaranteed"). |
| Use one friendly touch where it helps: success states, chat empty state. | Use emoji as icons. SF Symbols carry meaning. The only kept emoji is "Say hello 👋". |

## 2. Conventions

| Topic | Rule |
|---|---|
| **Spelling** | **US English** everywhere: favorites, color, canceled, behavior, license. The API and web already say "favorites"; the web's British strings ("licence", "organisational", "enquiries") are converted. The owner should apply the same rule to the legal pages. |
| **Capitalisation** | Sentence case for titles, buttons, menu items and toasts ("Message seller", "Delete account"). This matches the web. Tab labels are single words. |
| **Vocabulary** | **Log in / Log out / Create account** (not Sign in, Register or Sign up). **Continue with Apple / Continue with Google**. **Listing** (not ad or post). **List an item** (start) / **Publish** (finish). **Favorites** (the heart; "Add to favorites"). **Inbox** (tab) / **chat** (one conversation) / **message**. **Report**, **Block**. **Moderation** (not Admin Panel). Users see "suspended"; admins see "banned". |
| **Punctuation** | No dashes in short UI strings: use a period or comma instead (the web mixes "-" and "—"). Ellipsis "…" only for in-progress states ("Publishing…"). Curly apostrophes. |
| **Numbers** | Prices are always **EUR (€)**. The number format follows the device locale, so it's "€1,200.00" on en-US and "1.200,00 €" on bg/de (lead decision 11; the web keeps its forced de-DE). The field label is "Price (€)". |
| **Dates** | Device locale. Detail: "July 16, 2026" (en-US). Inbox: relative ("Now", "5m", "Yesterday", then the date). Chat: time per message group, day separators. |
| **Errors** | Show the server `error` text when it's human-readable (backend §9). Otherwise use `copy:error.generic`. Never show "Internal server error", HTML or a status code. |
| **Accessibility labels** | Describe the action, not the icon: "Add to favorites", "Remove from favorites", "Filters, 2 active", "Unread, 3 messages". Listing images: "Photo 2 of 5, {title}". |
| **Length** | Toasts ≤ 60 characters. Empty-state titles ≤ 40 characters. Body text ≤ 2 lines. Nav titles < 15 characters (HIG). |

## 3. Key strings

### Global states

| Key | Copy |
|---|---|
| `offline.banner` | You're offline. Showing what was loaded before. |
| `offline.full` | You're offline. Connect to the internet and try again. |
| `offline.action` | You're offline. Try again when you're connected. |
| `coldStart` | Waking up the server. This can take up to a minute. |
| `error.generic` | Something went wrong. Please try again. |
| `error.timeout` | The server is taking too long to respond. Please try again. |
| `error.loadMore` | Couldn't load more. Retry |
| `error.rateLimited` | {server message} Try again in {mm:ss}. |
| `gone.listing` | This listing is no longer available. It may have been sold or removed. |
| `gone.listingAlready` | This listing was already removed. |
| `gone.profile` | Profile not found. This user doesn't exist or has been removed. *(web)* |
| `notFound` | Page not found. There's nothing at this address. It might have been moved, deleted, or never existed. *(web)* |

### Session, auth and suspension

| Key | Copy |
|---|---|
| `auth.sessionExpired` | Your session expired. Log in again to continue. |
| `toast.loggedOut` | You're logged out. |
| `suspended.title` / `suspended.body` | Your account is suspended. / A moderator has banned this account, so you can't access MarketPlace right now. *(web)* |
| `suspended.contactSupport` | Contact support *(opens a mail to support@marketplace.bg; lead decision 15)* |
| `update.title` / `update.body` | Update required / Please update MarketPlace to keep using it. This version is no longer supported. |
| `update.bodyPreview` | This preview build is no longer supported. Install the latest preview build. |
| `update.action` / `update.reload` | Update / Reload *(Reload is the web preview only)* |
| `update.available` | A new version of MarketPlace is available. *(soft banner on PRO-01, dismissible)* |
| `auth.loginTitle` / `auth.loginSubtitle` | Welcome back / Log in to your account. *(web; "Sign in" → "Log in")* |
| `auth.registerTitle` / `auth.registerSubtitle` | Create an account / Buy and sell anything, locally. *(web)* |
| `auth.agree` | By creating an account, you agree to our Terms and Privacy Policy. |
| `auth.badCredentials` | Incorrect email or password. Please try again. *(web)* |
| `auth.googleHint` | Signed up with Google? Use Continue with Google, or reset your password. |
| `auth.notVerified` | Please verify your email before logging in. *(web)* |
| `auth.resent` | Verification email sent. Check your inbox. *(web)* |
| `auth.emailTaken` | An account with this email already exists. Try logging in instead. *(web)* |
| `auth.emailNotSent` | Your account was created, but we couldn't send the email. Tap Resend. |
| `auth.turnstileWait` | Please wait for the human verification to finish. *(web)* |
| `auth.turnstileFailed` | Verification failed. Please try again. *(web)* |
| `auth.turnstileUnreachable` | Couldn't reach the verification service. Please try again. *(backend)* |
| `auth.googleFailed` | Google sign-in didn't work. Please try again. |
| `auth.googleUnverified` | Your Google email isn't verified yet. Verify it with Google, then try again. |
| `auth.checkEmail` | Check your email. We sent a link to {email}. Open it on this iPhone to finish. |
| `verify.checking` / `verify.done` | Verifying your email… / Your email is verified. Taking you in… *(web)* |
| `verify.invalid` | This verification link is invalid or has expired. *(backend)* |
| `forgot.sent` | If an account exists for {email}, a password reset link is on its way. Check your inbox and spam folder. *(web)* |
| `forgot.sendFailed` | We couldn't send the email right now. Please try again later. |
| `reset.invalid` | This reset link is invalid or has expired. Request a new one to continue. *(web)* |
| `reset.done` | Your password has been updated. Log in with your new password. |
| `settings.changePasswordConfirm` | We'll email a secure link to {email} so you can set a new password. *(web)* |
| `toast.resetSent` | Check your email for a reset link. |

### Browse, listing and favorites

| Key | Copy |
|---|---|
| `browse.searchPlaceholder` | Search listings |
| `browse.empty` | No listings yet. Check back soon. |
| `browse.noResults` | No listings match your search. Try different words or clear the filters. |
| `browse.newListings` | New listings. Tap to refresh |
| `filters.minMax` | Min price can't be higher than max price. |
| `listing.deleteConfirm` | Delete this listing? This can't be undone. *(web)* |
| `listing.noPermission` | You can't change this listing. |
| `toast.ownListing` | This is your listing. |
| `profile.unnamed` / `profile.noCity` | Unnamed user / No location set *(web)* |
| `userListings.empty` | No listings yet. *(web)* |
| `fav.guest` | Log in to save and view your favorite listings. *(web, "Sign in" → "Log in")* |
| `fav.empty` | No favorites yet. Tap the heart on any listing to save it here. *(web)* |
| `toast.favAdded` / `toast.favRemoved` | Added to favorites. / Removed from favorites. Undo |
| `toast.favFailed` | Couldn't update favorites. *(web)* |

### Selling

| Key | Copy |
|---|---|
| `sell.guest` | Sell your stuff in minutes. Log in to list an item. |
| `sell.empty` | You haven't listed anything yet. |
| `sell.photoHint` | Up to 5 photos · {n}/5 added. Tap a photo to make it the main one. *(web, adapted)* |
| `sell.prohibitedNotice` | No weapons, drugs, tobacco or counterfeit goods. See what you can't sell. **(Proposed)** |
| `sell.progress` | Preparing photos… / Uploading photo {k} of {n}… / Publishing… |
| `sell.publishFailed` | Couldn't publish. Your photos are saved. Try again. |
| `sell.discard` | Discard this listing? Your photos and details will be lost. |
| `photo.unreadable` | We couldn't read this photo. Remove it or pick another. |
| `upload.failed` | Upload failed. Retry |
| `upload.storageFull` | Photo storage is full right now. Remove photos to publish, or try again later. |
| `content.rejected` | {server message} *(fallback: "This can't be posted. Please edit it and try again.")* **(Proposed)** |
| `categories.empty` | No categories available yet. Please try again later. |
| `toast.listingCreated` | Your listing is live. Share |
| `toast.listingUpdated` / `toast.listingDeleted` | Listing updated. / Listing deleted. *(web)* |

### Chat

| Key | Copy |
|---|---|
| `inbox.guest` | Log in to see your messages. |
| `inbox.empty` | You don't have any conversations yet. *(web)* |
| `chat.empty` | No messages yet. Say hello 👋 *(web)* |
| `chat.composerPlaceholder` | Message… *(web)* |
| `chat.sent` / `chat.seen` | Sent / Seen *(web)* |
| `chat.notSent` | Not sent. Tap to retry. |
| `chat.listingGone` | This listing was removed, so you can't send new messages here. |
| `chat.userGone` | This person's account no longer exists. |
| `chat.deleteConfirm` | Delete your chat with {name}? It will stay in their inbox unless they delete it too. *(web)* |
| `toast.chatDeleted` | Chat deleted. *(web)* |
| `toast.newMessage` | {name}: {preview} |

### Reports, blocking and moderation

| Key | Copy |
|---|---|
| `report.thanksListing` / `report.thanksUser` / `report.thanksMessage` | Thanks. We'll review this listing. / …this profile. / …this message. *(web, dash removed)* |
| `report.already` | You've already reported this. *(backend 409)* |
| `block.confirm` | Block {name}? They won't be able to message you, and you won't see their listings or messages. **(Proposed)** |
| `toast.blocked` / `toast.unblocked` | {name} is blocked. / {name} is unblocked. **(Proposed)** |
| `block.youBlocked` | You blocked {name}. Unblock them to see this. **(Proposed)** |
| `block.cantMessage` | You can't message this person. **(Proposed)** |
| `block.empty` | You haven't blocked anyone. **(Proposed)** |
| `admin.noAccess` | You don't have access to that page. |
| `admin.banConfirm` | Ban {name}? They'll see a suspended screen the next time their app checks in (within about 15 minutes). |
| `toast.banned` / `toast.unbanned` | {name} has been banned. / {name} has been unbanned. *(web)* |
| `admin.dismissListingConfirm` | Delete all reports for this listing? The users who reported it won't be able to report it again. *(web)* |
| `admin.dismissUserConfirm` | Delete all reports for this user? The users who reported them won't be able to report them again. *(web)* |
| `toast.reportsDismissed` | Reports dismissed. |
| `admin.targetGone` | This listing is no longer available. / This user is no longer available. *(web)* |
| `admin.searchMin` | Type at least 2 characters. |
| `admin.noReportedListings` / `admin.noReportedUsers` / `admin.noReportedMessages` | No reported listings. / No reported users. / No reported messages. *(web; messages Proposed)* |
| `admin.noUsers` / `admin.noBanned` | No users found. / No banned users. *(web)* |
| `admin.noReportsListing` | No reports for this listing. *(web)* |

### Account and permissions

| Key | Copy |
|---|---|
| `toast.profileUpdated` / `toast.avatarUpdated` | Profile updated. / Photo updated. *(web)* |
| `account.deleteExplainer` | Deleting your account permanently removes your profile, listings, photos and messages right away. This can't be undone. *(web, + timing)* |
| `account.deleteConfirm` | To confirm, type DELETE below. This can't be undone. *(type-to-confirm field label, lead decision)* |
| `account.deleteFailed` | We couldn't delete your account. Please try again, or email support@marketplace.bg. |
| `toast.accountDeleted` | Your account has been deleted. *(web)* |
| `perm.cameraPrimer` | Take photos of your item. MarketPlace uses the camera only when you tap Take photo. |
| `perm.cameraDenied` | Camera access is off. Turn it on in Settings, or choose photos from your library instead. |
| `perm.cameraRestricted` | The camera isn't available on this device. You can choose photos from your library instead. |
| `perm.pushPrimer` | Get notified when someone messages you about a listing. You can change this anytime in Settings. **(Roadmap)** |

Info.plist usage strings are in [permissions.md](permissions.md).
