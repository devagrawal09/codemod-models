# Writes in the pinned apps

Count method exports by route (not by operations hidden behind a catch-all).
Count file-scoped `"use server"` functions separately from calls available in
the UI. Server-only helper exports aren't another user flow. A directive in a
file-scoped exported function is not a closure action.

| Pin | Write-capable module-action exports | Actual inline closure actions | POST route exports | PUT/PATCH/DELETE route exports | tRPC mutations | Upload UI |
|---|---:|---:|---:|---:|---:|---:|
| PeaNUT `94d732112408` | 10 | 0 | 4 | 0 | 0 | 0 |
| Spliit `f293974bb3f0` | 1 persisted + 2 AI helpers | 0 | 2 | 0 | 7 | 2 entries, same S3 upload route |
| Morphic `3a25a3b2f24c` | 29 application exports + 19 DB helper exports | 0 | 7 | 0 | 0 | 2 entries, same upload route |

## PeaNUT

`src/app/actions.ts` (all module actions; settings get passed down as props
from `src/app/settings/page.tsx`):

| Action | Call path and argument |
|---|---|
| `authenticate` | `src/client/components/login-form.tsx`: `<form action={formAction}>` via `useActionState`, `(previousState, FormData)` |
| `logout` | client action, no arguments; clears auth cookie |
| `saveVar`, `runCommand` | client device controls; plain `(deviceId, name, value)` and `(deviceIdOrTarget, command)`; NUT SET/INSTCMD |
| `setSettings` | settings General/Influx/Dashboard `onClick`, plain key/value |
| `updateServers` | settings Servers apply, array of server objects |
| `importSettings` | settings config editor apply, YAML string (not a file upload) |
| `deleteSettings` | settings Influx clear, plain key |
| `disconnect` | no arguments; clears NUT and Influx settings; no current caller found (terminal Disconnect only changes client state) |
| `createInitialUser` (in `src/app/setup/actions.ts`) | `src/app/setup/setup-client.tsx`, `onSubmit` constructs `new FormData(form)` and calls action; writes `auth.yaml` then redirects to login |

Non-write action exports: `testConnection`, `testInfluxConnection`,
`getDevices`, `getDevice`, `getAllVarDescriptions`, `getAllCommands`,
`checkSettings`, `getSettings`, `exportSettings` (config text/download).
`src/instrumentation.ts` is server lifecycle, not a user submission. No bound
action or `formAction` attribute. Settings callbacks named `handleSave…` are
client-side functions, not inline Server Actions.

- POST `/api/auth/[...nextauth]`: NextAuth handlers (credentials callback,
  signout, related auth operations); POST `/api/auth/verify`: internal JSON
  credential check, no storage write.
- POST `/api/v1/devices/[device]/var/[param]` and
  `/api/v1/devices/[device]/command/[param]`: write to a NUT server.
- `/api/ws` has a custom Next-WS `UPGRADE`, not an HTTP POST export; terminal
  communicates with NUT. No write to real power equipment is included.

## Spliit

- `src/lib/locale.ts` → `setUserLocale(locale)` from
  `src/components/locale-switcher.tsx` calls the action directly, sets
  `NEXT_LOCALE`. `getUserLocale`, `getAnalyticsConfig` and
  `getRuntimeFeatureFlags` read only.
- `src/components/expense-form-actions.tsx` →
  `extractCategoryFromTitle(description: string)`; expense editor calls it if
  enabled. `src/app/groups/[groupId]/expenses/create-from-receipt-button-actions.ts` →
  `extractExpenseInformationFromImage(imageUrl: string)`; receipt flow uploads
  first then invokes the action. Both call AI, neither writes an expense.
  Their function-body directives are redundant with the module directive.
- POST `/api/trpc/[trpc]` hosts all seven procedures below. Group and expense
  React forms submit typed JSON via tRPC, not `FormData` Server Actions.
- GET `/api/cron/purge-deleted-groups` is also a write path despite its verb:
  authenticated with `CRON_SECRET`, it permanently purges expired groups.
  No scheduler is started for the browser run.
- POST `/api/s3-upload` issues a signed upload. Both
  `src/components/expense-documents-input.tsx` and
  `src/app/groups/[groupId]/expenses/create-from-receipt-button.tsx` hand a
  browser `File` to the SDK; the file goes direct to object storage. The DB
  mutation later takes document metadata, not a file. No S3/AI configured for
  this replay.
- Browser-only writes include recent groups, active participant and default
  splits via localStorage; these do not pass through the migration's action
  or route transports.

| `src/trpc/routers/groups/` procedure | Caller / persisted operation |
|---|---|
| `create.procedure.ts` `groups.create` | Create group; `groupFormValues` with participants and currency |
| `update.procedure.ts` `groups.update` | Edit group, adds/removes/renames participants via full group form |
| `delete.procedure.ts` `groups.delete` | Delete Group button (flagged); schedules deletion |
| `restore.procedure.ts` `groups.restore` | Restore Group button for pending deletion |
| `expenses/create.procedure.ts` | New Expense; title, amount, payer, shares, etc. |
| `expenses/update.procedure.ts` | Save Expense; same shape plus expense ID |
| `expenses/delete.procedure.ts` | Confirm Delete Expense; group ID/expense ID/optional acting participant |

## Morphic

Application actions are in `lib/actions/`. Auth and chat controls call them
directly with plain serializable values; the auth forms use client
`onSubmit`, not React `<form action>`. No bound action, `FormData` server
action, `useActionState` or action taking `File` found.
Theme and panel-width preferences use localStorage, and sidebar visibility
uses a browser-written cookie.

| Module | Write-capable exports / arguments / caller |
|---|---|
| `auth.ts` | `signIn({email,password})`, `signUp({email,password,token?})`, `signInWithGoogle()`, `signInWithOidc()`, `signOut()`, `requestPasswordReset(email)`, `updatePassword(password,token?)` — auth pages, user menu; local credentials via Better Auth, other providers require configuration |
| `chat.ts` | `createChat(id?,title?,userId,spaceId?)`, `createChatAndSaveMessage(message,title?)`, `createChatWithFirstMessage(chatId,message,userId,title?,spaceId?)`, `upsertMessage(chatId,message,userId)`, `deleteChat(chatId)`, `clearChats()`, `deleteMessagesAfter(chatId,messageId)`, `shareChat(chatId)`, `deleteMessagesFromIndex(chatId,messageId,userIdOverride?)`, `saveChatTitle(chat,chatId,message,modelId)` — chat route/streaming, history and sharing controls |
| `site-feedback.ts` | `submitFeedback({sentiment,message,pageUrl})` — Feedback modal; DB, Slack optional |
| `feedback.ts` | `updateMessageFeedback(messageId,score,userId?)` — message feedback |
| `files.ts` | `deleteFile(fileId)` — library file menu, DB + object storage |
| `notes.ts` | `saveNote({content,title?,chatId?,sourceMessageId?})`, `deleteNote(noteId)` — notes UI |
| `spaces.ts` | `saveSpace({color,name?,about?,style?})`, `deleteSpace(color)` — space UI |
| `account.ts` | `deleteAccount()` — account UI; auth, DB and storage cleanup |
| `admin.ts` | `createInvitationAction({email?})`, `revokeInvitationAction(id)`, `resetMemberPasswordAction({userId,newPassword})`, `promoteMemberAction({userId})` — admin UI |

`lib/db/actions.ts` also declares module-scoped writes used by the server
callers: `createChat`, `upsertMessage`, `deleteMessagesAfter`,
`deleteMessagesFromIndex`, `deleteChat`, `deleteUserChats`, `createNote`,
`deleteNote`, `deleteUserNotes`, `upsertSpace`, `deleteSpace`,
`deleteUserSpaces`, `createLibraryFile`, `deleteLibraryFile`,
`deleteUserLibraryFiles`, `anonymizeUserFeedback`, `updateChatVisibility`,
`updateChatTitle`, `createChatWithFirstMessageTransaction`. This is 19
exports, not 19 independent form paths.

| POST route | Input and dependency |
|---|---|
| `/api/chat` | JSON `message(s)`, `chatId`, trigger, etc.; saves chat/usage for authenticated users and streams a configured model |
| `/api/upload` | multipart `file`, optional `chatId` — chat attachment and library file button; R2/S3 and auth |
| `/api/advanced-search` | JSON search, SearXNG, optional cache; no local app persistence |
| `/api/feedback` | JSON trace/message score and comment, Langfuse and optional DB feedback |
| `/api/usage/interest` | usage limit dialog; auth + usage DB |
| `/api/auth/[...all]` | configured OAuth/OIDC callback path |
| `/relay/[...path]` | analytics relay, forwards to a configured external service |
