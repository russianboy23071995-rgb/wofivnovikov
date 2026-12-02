# AGENTS
- Orders stored in Cloud table `auftraege` (JSON `data` = ProjectState), accessed via browser client + RLS; why: single-user CRUD, no server logic needed.
- Excel update merges rooms in src/lib/woflv/merge.ts: unchanged = same number + calc lines + area; why: keep manual declarations.
- Invoice numbers RE-YY-NNNN assigned only by DB function assign_invoice_number (counter table invoice_counters, 2026 starts at 0016); trigger blocks client edits, invoiced orders undeletable; why: gapless numbering for tax office.
- Invoice content stored in `auftraege.invoice` jsonb (src/lib/invoice/invoice.ts), edited at /rechnung/$id, printed via browser like the calculation; why: one row per order, no extra table.
- Offer and invoice item totals use the shared positionTotal helper, with optional flags persisted in document JSON; why: keep editors, printouts, and overview totals consistent without a schema change.
- Reusable services catalog in table `leistungen` (per user, RLS); why: pick recurring invoice positions by click.
- App shell: sidebar (src/components/app/AppShell.tsx) for list pages; editors /auftrag/$id and /rechnung/$id stay full-width; home = /dashboard; design tokens from project 'Pixel Perfect Display' (monochrome glass, Inter/DM Sans); why: user wanted that look + navigator.
- Documents in private storage bucket `unterlagen`, path <user_id>/<ts>_<name>; why: per-user file archive.
- User settings (deduction name list) in table user_settings, one row per user, read via src/lib/settings.ts; why: editable in Einstellungen.
