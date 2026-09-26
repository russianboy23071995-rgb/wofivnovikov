# AGENTS
- Orders stored in Cloud table `auftraege` (JSON `data` = ProjectState), accessed via browser client + RLS; why: single-user CRUD, no server logic needed.
- Excel update merges rooms in src/lib/woflv/merge.ts: unchanged = same number + calc lines + area; why: keep manual declarations.
