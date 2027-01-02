# FounderOS to Edglyb feature map

Source: MAINAKRUDRA/os at 3af01e72685476c8ef12756a4e848fffc247201d. MIT license, copyright 2026 FounderOS. The source has 44 page entrypoints and 184 API route files. This inventory is not a claim of complete code or security review. No upstream code is copied in this change; the native workspace is an original adaptation of its business organization concepts.

## Implemented in Edglyb

Local, per-profile task records, client records, searchable knowledge notes, workflow checklists and campaign plans. Each record supports create, edit, delete with confirmation, planned/active/done status and Markdown export. This is a lightweight organizer, not a CRM sync service or workflow execution engine.

## Added in Edglyb 0.2.0

Connected business tools provide native adapters for IMAP/SMTP, Google Calendar, Attio, HubSpot, GoHighLevel, Zernio and Stripe; local Ollama drafts; and scheduled multi-step read/AI workflows. Credentials use the per-profile OS vault. External writes require review in a native confirmation dialog. See EDGLYB-CONNECTED-TOOLS.md for exact operations and account setup.

These adapters are implemented and tested with mock provider transports. Authenticated production tests are pending user credentials. This is not full FounderOS parity.

## Added in Edglyb 0.3.0

An IMAP/Gmail inbox reader with text bodies, bounded attachment downloads, mailbox pagination, read/unread controls, moves and plain-text replies; Google Desktop OAuth client import and system-browser enrollment; paginated incoming CRM snapshots plus confirmed outgoing contact updates; optional hourly GitHub Actions read-only account monitoring. These are native subsets. OAuth registration, consent-screen verification, account credentials and authenticated end-to-end tests remain required.

## Not yet implemented

Full inbox parity (outgoing attachments, thread grouping, multiple accounts), bundled public OAuth registration, continuous bidirectional CRM synchronization with conflict resolution, autonomous external writes, hosted scheduling while Edglyb is closed, financial feeds/trading, paid advertising, creative studio, full analytics, knowledge-folder indexing, multi-user collaboration and server authentication. The remaining source connectors below are not included.

## Source page inventory

- `/.`
- `/adpilot`
- `/agents`
- `/agents/setup/[id]`
- `/analytics`
- `/blueprint`
- `/brain`
- `/brand-deals`
- `/chats`
- `/clients`
- `/compute`
- `/creative-engine`
- `/database`
- `/dev/g-kit`
- `/dev/l-kit`
- `/drift`
- `/finances`
- `/funnel`
- `/inbox`
- `/integrations`
- `/integrations/whatsapp`
- `/knowledge`
- `/lab`
- `/lab-frames/[state]`
- `/lab/breakouts`
- `/lab/creatorverse`
- `/lab/ledger`
- `/lab/playbook`
- `/lab/radar`
- `/lab/studio`
- `/lead-magnets`
- `/login`
- `/org`
- `/roadmap`
- `/setup`
- `/skills`
- `/social`
- `/social/[platform]`
- `/social/beehiiv`
- `/tasks`
- `/trading`
- `/usage`
- `/wizard`
- `/workflows`

## Source connector inventory

- `apify` — not integrated into Edglyb
- `arcads` — not integrated into Edglyb
- `attio` — native subset implemented; see connected-tools guide; live account verification pending
- `beehiiv` — not integrated into Edglyb
- `email` — native subset implemented; see connected-tools guide; live account verification pending
- `fathom` — not integrated into Edglyb
- `foreplay` — not integrated into Edglyb
- `gbrain` — not integrated into Edglyb
- `gcal` — native subset implemented; see connected-tools guide; live account verification pending
- `ghl` — native subset implemented; see connected-tools guide; live account verification pending
- `llm` — local Ollama drafts only; no general autonomous tool execution
- `local-stack` — not integrated into Edglyb
- `manychat` — not integrated into Edglyb
- `manychat-webhook` — not integrated into Edglyb
- `meta-ads` — not integrated into Edglyb
- `miro` — not integrated into Edglyb
- `notion` — not integrated into Edglyb
- `obsidian` — not integrated into Edglyb
- `openai-stt` — not integrated into Edglyb
- `payments` — native subset implemented; see connected-tools guide; live account verification pending
- `phantom` — not integrated into Edglyb
- `plaud` — not integrated into Edglyb
- `robinhood` — not integrated into Edglyb
- `slack` — not integrated into Edglyb
- `superset` — not integrated into Edglyb
- `trakyo` — not integrated into Edglyb
- `webinarjam` — not integrated into Edglyb
- `whatsapp` — not integrated into Edglyb
- `whatsapp-send` — not integrated into Edglyb
- `wispr` — not integrated into Edglyb
- `zernio` — native subset implemented; see connected-tools guide; live account verification pending
