# Write paths at the two pinned revisions

| Source shape | workout-cool `960055dc09a2` | nodejs.org `41d716f0c7d9` |
|---|---:|---:|
| Module-level `"use server"` files / exported functions | 40 / 43 | 0 / 0 |
| Exported mutations in those files | 24 (23 client-callable in this inventory, 1 route-only helper) | 0 |
| Inline actions, JSX `action`/`formAction`, `useActionState`, binding a server action with `.bind` | 0 each | 0 each |
| FormData-consuming actions, File-taking actions, file upload UI | 0 each | 0 each |
| Explicit POST / PUT / PATCH / DELETE route handlers | 16 / 3 / 0 / 1 | 0 / 0 / 0 / 0 |
| Client-only persisted settings | See storage list below | 2 (banner dismissal, theme) |

Counts are exports, not call sites. `POST /api/auth/[...all]` counts once, even though Better Auth dispatches to multiple endpoints. Exercise-shuffle POST is included in the HTTP count but is a read operation. For the provider ecosystem only the app's own entry points are counted.

## workout-cool server action writes

All form-based rows below use client `onSubmit`, not React's server action form protocol. `next-safe-action` receives plain serializable values (or a boolean); none receives native `FormData`. `*FormData` types in this app are Zod-inferred object types, not web `FormData`.

| File (relative to `src/` unless noted) | Export | Caller and argument |
|---|---|---|
| `entities/user/model/update-user.action.ts` | `updateUserAction` | `LanguageSelector` (`useAction`) and `update-user-locale.ts` (direct safe-action call); `{ locale }` |
| `features/auth/signup/model/signup.action.ts` | `signUpAction` | `SignUpForm` → `useSignUp` → TanStack Query mutation → safe action; sign-up fields object |
| `features/consent-banner/model/tracking-consent.action.ts` | `trackingConsentAction` | Consent banner click → `useAction`; boolean → `tracking-consent` cookie |
| `features/contact-feedback/model/contact-feedback.action.ts` | `contactFeedbackAction` | `contact-feedback-popover.tsx` submit → safe action; feedback object → DB **and** Resend |
| `features/contact/support/contact-support.action.ts` | `contactSupportAction` | `ContactSupportDialog` submit → safe action; support object → Resend |
| `features/sponsor/onboarding/sponsor-onboarding.action.ts` | `sponsorOnboardingAction` | `SponsorOnboardingForm` submit → `useAction`; sponsor details/URL object → Resend |
| `features/update-password/model/update-password.action.ts` | `updatePasswordAction` | `PasswordForm` submit → safe action; current/new/confirm password object. The component isn't mounted by the pinned app. |
| same | `updateUserPassword` | Route-only password helper (also used by the action); four strings |
| `features/workout-builder/actions/sync-favorite-exercises.action.ts` | `syncFavoriteExercisesAction` | `use-favorite-exercises.service.ts`, `use-sync-favorite-exercises.ts`; safe-action payload with exercise IDs |
| `features/workout-session/actions/delete-workout-session.action.ts` | `deleteWorkoutSessionAction` | `use-workout-session.service.ts`; safe-action `{ id }` |
| `features/workout-session/actions/sync-workout-sessions.action.ts` | `syncWorkoutSessionAction` | Finish/synchronizer → `use-sync-workout-sessions.ts`; safe-action `{ session }` plain nested record |
| `features/programs/actions/complete-program-session.action.ts` | `completeProgramSession` | `ProgramSessionClient`; direct call with progress and workout IDs |
| `features/programs/actions/enroll-program.action.ts` | `enrollInProgram` | `ProgramSessionClient`; direct call with program ID |
| `features/programs/actions/start-program-session.action.ts` | `startProgramSession` | `ProgramSessionClient`; direct call with enrollment and session IDs |
| `features/admin/programs/actions/add-exercise.action.ts` | `addExerciseToSession` | `add-exercise-modal.tsx` submit; exercise data object |
| `features/admin/programs/actions/add-session.action.ts` | `addSessionToWeek` | `add-session-modal.tsx` submit; session data object |
| `features/admin/programs/actions/add-week.action.ts` | `addWeekToProgram` | `add-week-modal.tsx` submit; week data object |
| `features/admin/programs/actions/create-program.action.ts` | `createProgram` | `create-program-form.tsx` submit; program object including image URLs (not files) |
| `features/admin/programs/actions/delete-program.action.ts` | `deleteProgram` | `delete-program-button.tsx` click; program ID |
| `features/admin/programs/actions/update-exercise-sets.action.ts` | `updateExerciseSets` | `edit-sets-modal.tsx`; exercise ID and array of set objects |
| `features/admin/programs/actions/update-program-visibility.action.ts` | `updateProgramVisibility` | `visibility-badge.tsx` click; program ID and enum |
| `features/admin/programs/actions/update-program.action.ts` | `updateProgram` | `edit-program-modal.tsx`; program ID and data object |
| `features/admin/programs/actions/update-session.action.ts` | `updateSession` | `edit-session-modal.tsx` submit; session data object |
| `features/admin/programs/actions/update-week.action.ts` | `updateWeek` | `edit-week-modal.tsx` submit; week ID and data object |

The other 19 exports are read/no-op: `getUsersAction`, admin `getExercises`, `getPrograms`, `getProgramById`, `getTopWorkoutUsersAction`, `getUserPositionAction`, `getProgramBySlug`, `getProgramProgressBySlug`, `getProgramProgress`, `getPublicPrograms`, `getSessionBySlug`, `getSitemapData`, `getExercisesByMuscleAction`, `getExercisesAction`, `getFavoriteExercises`, `pickExerciseAction`, `shuffleExerciseAction`, `getWorkoutSessionsAction`, and `addEmailAction`. The latter echoes the supplied email; the DB/Resend implementation is commented out.

## workout-cool HTTP writes

Paths below correspond to `app/api/<path>/route.ts`.

| Method | Paths | Kind |
|---|---|---|
| POST | `auth/[...all]` | Better Auth credentials sign-in (`useSignIn`), sign-out (`useLogout`), verification/forgot/reset, Google OAuth and callback dispatch (also GET) |
| POST | `auth/signup` | Explicit mobile/JSON sign-up API; not the website sign-up form |
| POST | `programs/[slug]/enroll`, `programs/session-progress/start`, `programs/session-progress/[progressId]/complete` | JSON program writes, distinct from site's actions |
| POST | `workout-sessions/sync`, `workout-sessions/[sessionId]/feedback`, `workout-sessions/[sessionId]/rating` | JSON workout sync, rating/comment writes |
| DELETE | `workout-sessions/[sessionId]` | JSON session delete, distinct from site's action |
| PUT | `user/password`, `user/preferences`, `user/profile` | JSON mobile/profile/password updates; language picker calls `updateUserAction` instead |
| POST | `analytics/premium`, `premium/billing-portal`, `premium/checkout` | Analytics/Stripe |
| POST | `revenuecat/sync-status`, `revenuecat/webhook`, `webhooks/revenuecat`, `webhooks/stripe` | Billing sync / incoming provider notifications |
| POST | `exercises/shuffle` | Read-only exercise selection, with JSON request |

`revenuecat/link-user` is a GET premium-status alias despite its name. Browser storage includes workout records/current session, favorite exercise IDs, release-note dismissal, `volumeUnit`, the pending checkout flag, theme via `next-themes`, and `detected-locale` cookie. Share/export actions create files or copy/share locally; they don't upload to the app. Supplied exercise CSV is a maintainer-side importer, not an upload flow.

## nodejs.org source evidence

The only three route modules in the site App Router are `[locale]/feed/[feed]/route.ts`, `[locale]/next-data/og/[category]/[title]/route.tsx` and `site.json/route.ts`; each exports only `GET` as an HTTP verb. There is no `pages/api` in the tracked site tree. The UI links out to a survey and GitHub edit/contribution pages, but those writes don't belong to this service. `next-data/generators/supportersData.mjs` sends a GitHub GraphQL POST for a read-only sponsors query; it isn't an app mutation. `components/WebsiteBanner/Banner.tsx` is the sole production caller of `hooks/useLocalStorage.ts`: clicking close stores `banner-dismissal` and the banner remains hidden after reload. At the pinned date window the banner is active December 9–16 UTC; the runner freezes browser time inside the window rather than editing the app. `NavBar/ThemeToggle.tsx` delegates `setTheme` to `next-themes` with the `theme` storage key from `next.constants.mjs`.

### Rechecking from source

Use `git -C _battle/apps/<app>-next grep -n '<pattern>' <pin> -- app src` (or `apps/site` for nodejs.org) for directives, exported verbs, inputs, `localStorage`/cookies and the caller of each action. Use `git ls-tree -r --name-only <pin> -- app` for candidate route files; read `route.tsx` and destructured exports too, since filename and function-declaration searches alone miss Better Auth.
