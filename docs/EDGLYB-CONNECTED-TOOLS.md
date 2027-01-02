# Edglyb 0.3.1 connected business tools

Open the Connected business tools button in the left sidebar, or use the shortcut inside Business workspace. These are native Edglyb adapters inspired by FounderOS, not a bundled copy of its entire server application.

## Set up accounts

Expand Account setup. Enter credentials locally in Edglyb, never in chat, source code or a website. Saving does not prove a connection: run a read action to verify access. Each profile has separate credentials, workflows and history. The vault uses Electron safeStorage and refuses Linux's insecure basic_text fallback. Unlock the OS keychain before starting Edglyb. On Linux install and unlock a supported Secret Service/KWallet keyring. Do not bypass the keychain requirement.

- **Gmail/IMAP:** supply IMAP hostname, email username, app password and SMTP hostname. TLS-only IMAP 993 and SMTP 465. Gmail uses imap.gmail.com and smtp.gmail.com; Google app passwords require eligible accounts and two-step verification. The Inbox reader lists folders and paginated messages, reads MIME bodies as text, saves attachments through a native save dialog, marks read/unread, moves messages, and sends plain-text replies. Messages are limited to 10 MB and body previews to 200,000 characters. UID validity protects against applying an action to an outdated mailbox selection. HTML is never rendered. Outgoing attachments, thread grouping and multiple accounts per provider remain unsupported.
- **Google Calendar:** enable Calendar API in your Google project and obtain your OAuth client ID, client secret and a refresh token with calendar.events permission through your own OAuth setup. Enter them locally. Reads up to 50 upcoming primary-calendar events and creates an event. Dates require ISO timestamps with timezone offsets. No invitations are sent. Use imported Google desktop-client configuration for system-browser OAuth enrollment as described below.
- **Attio:** API token with people records read/write. Lists 50 people and asserts a person by email.
- **HubSpot:** private app token with contacts read/write scope. Lists 50 contacts and creates contacts. Existing-email conflicts are shown as failures. The CRM view supports incoming snapshots and confirmed updates by remote record ID.
- **GoHighLevel:** sub-account private integration token and location ID, contacts read/write scope. Searches 50 contacts and upserts a contact using API version 2021-07-28.
- **Zernio:** API key with accounts/posts permissions. Connect your LinkedIn, Instagram or other supported social accounts in Zernio first. Read account IDs, then select platform and account ID when posting. This version supports LinkedIn, Instagram, Facebook, X, Threads and Bluesky; Instagram requires a public HTTPS image URL. Provider responses show publication state. An accepted request is not proof of publication; check social posts. No browser session cookies are copied.
- **Stripe:** use a restricted test key first with balance/charges read and payment-link write permissions. Read balances and recent payments; create a payment link for an existing price_ ID. No automatic card charging, refunds or card-data storage. Test and live behavior depends on the key you provide.
- **Ollama agents:** install Ollama separately, start its local server at 127.0.0.1:11434 and install the selected model. Run a prompt to generate an advisory draft. No tools, shell commands, browser control or automatic external actions are granted to the model.

Provider accounts, OAuth enrollment and paid provider plans are not supplied by Edglyb. Do not assume these integrations are free because the browser download is free.

## Actions and workflows

External writes display a native dialog containing the exact payload. Cancel is the default. Confirm only after reviewing the destination and content. Failures are not automatically retried; verify the provider after timeouts before retrying to avoid duplicate email, events or posts.

Add up to eight read/AI actions to a named workflow. Choose manual, every 15 minutes, hourly or daily. Each AI step receives the previous step's output as untrusted data. Schedules run only while that profile is open, at most one overdue execution per scheduler tick; closed-time runs are not replayed. Pause and delete controls are available. Workflows cannot send email, create events, mutate CRM, publish posts or create payment links unattended.

Run history is local plaintext application data, containing up to 50 bounded results. OS-protected credentials are stored separately. Provider secrets are scrubbed from returned and saved results. Protect your OS account and disk because business data is sensitive. The browser's website has no access to this vault.

## Verification and remaining scope

Automated tests cover provider request construction using mock transports, credential isolation, insecure-keychain rejection, approval cancellation, validation, scheduling, failures, IMAP cleanup, SMTP acceptance, and browser UI/profile isolation. These tests do not prove authenticated production compatibility. Live account testing remains blocked until the operator configures accounts. Windows, Linux and macOS packaging are separate release gates.

This release does not provide the full FounderOS product: no complete inbox parity, bundled public Google OAuth registration, continuous two-way CRM conflict resolution, autonomous external writes, always-on hosted execution, multi-user collaboration, trading, ad management, creative studio, full analytics or every upstream connector. See EDGLYB-FOUNDEROS-MAP.md.


## Google sign-in setup

1. In your Google Cloud project, enable Gmail API and Google Calendar API. Configure the OAuth consent screen, add required users while in testing, and create an OAuth client of type **Desktop app**. Public distribution with restricted Gmail permissions may require Google verification; Edglyb cannot grant itself that approval.
2. Download the desktop client JSON. In Edglyb, expand Account setup and choose **Import Google Desktop client JSON**. The file is validated and its client configuration is saved in the OS vault. No client credentials are bundled in this release.
3. Choose **Connect Gmail with Google** or **Connect Calendar with Google**. Edglyb opens the system browser, uses an ephemeral loopback callback bound to 127.0.0.1, validates state and uses PKCE. The callback closes after completion or a three-minute timeout. Tokens never pass through the renderer.
4. Complete Google's consent screen. Gmail requests mail access for IMAP/SMTP plus email identity; Calendar requests calendar.events. Edglyb stores the refresh token in the profile vault. Run a read action to verify access. The callback and token exchange have mock tests; real Google consent has not been tested without your registered client.

Removing local credentials does not revoke Google authorization. Revoke Edglyb access through your Google account when disconnecting permanently.

## CRM synchronization

Open **Synced CRM contacts**, select Attio, HubSpot or GoHighLevel, and choose **Sync contacts now**. Up to 1,000 contacts per provider are fetched with pagination. Complete snapshots replace that provider's cached contacts. Partial snapshots merge without inferring deletions. Filter the local list, edit a contact and confirm the outgoing update. Sync again to verify the remote result.

Add a provider's **Sync contacts to this profile** action to a scheduled workflow for automatic incoming synchronization while this profile is open. There is no background sync while the desktop is closed and no automatic three-way conflict resolution. An outgoing update can replace remote fields that changed since the snapshot; review before confirming.

## Free hosted monitoring

The repository includes `.github/workflows/edglyb-hosted-monitor.yml`. It runs hourly at minute 17 and can run manually. It is disabled by default. It uses standard GitHub-hosted Ubuntu runners and publishes only pass/fail counts, not account data. It does not provide persistent cloud storage, remote AI, email sending, social posting, CRM writes or an always-on backend.

To enable it in your own repository:

- Set the Actions secret `EDGLYB_CONNECTIONS_JSON` to an object whose keys are provider IDs and values are their credential fields listed in Account setup. Configure only providers the monitor needs. Never commit this JSON. For example, the shape for Stripe is `{"stripe":{"token":"YOUR_RESTRICTED_KEY"}}`; this is a placeholder, not a working credential.
- Set the Actions secret `EDGLYB_HOSTED_ACTIONS_JSON` to supported read actions, for example `["stripe.balance","calendar.list"]`. Limit: ten actions. Email/Gmail list, calendar list, CRM list, social accounts/posts, and Stripe balance/charges are supported.
- Set the repository Actions variable `EDGLYB_HOSTED_ENABLED` to `true`. Run the workflow manually and inspect its result. Failure notifications depend on your GitHub notification settings.

Standard hosted runners are free for public repositories under GitHub's current policy. Private repositories have usage quotas. Scheduled runs may be delayed or dropped and public-repository schedules can be disabled after 60 days of inactivity. No paid Render resource is created. No live scheduled account checks are claimed until secrets are configured and a run succeeds.

References: https://developers.google.com/identity/protocols/oauth2/native-app ; https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows ; https://docs.github.com/en/billing/concepts/product-billing/github-actions
