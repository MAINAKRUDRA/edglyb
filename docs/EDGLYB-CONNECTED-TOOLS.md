# Edglyb 0.2.0 connected business tools

Open the Connected business tools button in the left sidebar, or use the shortcut inside Business workspace. These are native Edglyb adapters inspired by FounderOS, not a bundled copy of its entire server application.

## Set up accounts

Expand Account setup. Enter credentials locally in Edglyb, never in chat, source code or a website. Saving does not prove a connection: run a read action to verify access. Each profile has separate credentials, workflows and history. The vault uses Electron safeStorage and refuses Linux's insecure basic_text fallback. Unlock the OS keychain before starting Edglyb. On Linux install and unlock a supported Secret Service/KWallet keyring. Do not bypass the keychain requirement.

- **Gmail/IMAP:** supply IMAP hostname, email username, app password and SMTP hostname. TLS-only IMAP 993 and SMTP 465. Gmail uses imap.gmail.com and smtp.gmail.com; Google app passwords require eligible accounts and two-step verification. This version reads the latest 25 message headers and sends plain-text email. It does not read full MIME bodies, manage attachments, or provide one-click Google OAuth sign-in.
- **Google Calendar:** enable Calendar API in your Google project and obtain your OAuth client ID, client secret and a refresh token with calendar.events permission through your own OAuth setup. Enter them locally. Reads up to 50 upcoming primary-calendar events and creates an event. Dates require ISO timestamps with timezone offsets. No invitations are sent. One-click OAuth enrollment remains unimplemented.
- **Attio:** API token with people records read/write. Lists 50 people and asserts a person by email.
- **HubSpot:** private app token with contacts read/write scope. Lists 50 contacts and creates contacts. Existing-email conflicts are shown as failures; this is not a two-way synchronization service.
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

This release does not provide the full FounderOS product: no full inbox client, one-click OAuth enrollment, continuous CRM sync, autonomous external writes, hosted background execution while the browser is closed, multi-user collaboration, trading, ad management, creative studio, full analytics or every upstream connector. See EDGLYB-FOUNDEROS-MAP.md.
