# Changelog

## [0.5.1](https://github.com/9087/dsh-shortcut/compare/v0.5.0...v0.5.1) (2026-12-21)

### Bug Fixes

* **sidebar:** match the shortcut button to the More row ([90ede3d](https://github.com/9087/dsh-shortcut/commit/90ede3de6a942124c3df113071d0d404ea57c845))

## [0.5.0](https://github.com/9087/dsh-shortcut/compare/v0.4.1...v0.5.0) (2026-12-17)

### Features

* add agent tools for the shortcut store, and anchor the menu on DSH 0.3 ([872471c](https://github.com/9087/dsh-shortcut/commit/872471cacb5b9b88f6b641b3c7fe06ce7199a46c))

## [0.4.1](https://github.com/9087/dsh-shortcut/compare/v0.4.0...v0.4.1) (2026-10-22)

### Bug Fixes

* keep the card title bridge headless-safe. ([a455022](https://github.com/9087/dsh-shortcut/commit/a45502235cdbaac6852c115b3a210e30229ad707))

## [0.4.0](https://github.com/9087/dsh-shortcut/compare/v0.3.1...v0.4.0) (2026-10-22)

### Features

* deliver a shortcut as the shell's waking card, titled with its record. ([ac5c523](https://github.com/9087/dsh-shortcut/commit/ac5c52370f31735b3161538b3357064ba4b78d4b))
* name a shortcut from its prompt with the default model. ([399b4c5](https://github.com/9087/dsh-shortcut/commit/399b4c550eef38eb24ed08ad0e1dc5df829e4b73))

### Bug Fixes

* drop the text length cap, matching the host reminder prompt rule. ([d392176](https://github.com/9087/dsh-shortcut/commit/d3921765379fd705a13a1659d1293a26fa64ee59))
* make the generated name formal, and keep it in the prompt's language. ([d8fae49](https://github.com/9087/dsh-shortcut/commit/d8fae49a2d6e26d6996fd84f4ef84b64ee1168b2))
* stop the model answer being counted twice when naming. ([da49245](https://github.com/9087/dsh-shortcut/commit/da492451bb508422bc6932ed62c45cb38ddd96d1))

## [0.3.1](https://github.com/9087/dsh-shortcut/compare/v0.3.0...v0.3.1) (2026-10-19)

### Bug Fixes

* send any-session shortcuts to the conversation that is open. ([0db5939](https://github.com/9087/dsh-shortcut/commit/0db5939d12020d1681836d8604972385fe6aa03e))

## [0.3.0](https://github.com/9087/dsh-shortcut/compare/v0.2.1...v0.3.0) (2026-10-19)

### Features

* group the shortcut menu by session, and add any-session shortcuts. ([af01006](https://github.com/9087/dsh-shortcut/commit/af01006f2caa2a68e716eac3d37d9c86003595fb))

## [0.2.1](https://github.com/9087/dsh-shortcut/compare/v0.2.0...v0.2.1) (2026-10-19)

### Bug Fixes

* correct the sidebar-foot menu layer and its position requirement. ([d178c92](https://github.com/9087/dsh-shortcut/commit/d178c92f6d6b698e1bbeb9fcc64b6022b5b31300))

## 0.2.0 — 2026-10-19

Tested against `@deepseek-ai/dsh` 0.2.0-rc.2.

- **A "Jump to the session" switch in the add/edit dialog**, on by default: triggering a shortcut now delivers its text and then opens the target session in the shell, so the result is visible instead of only toasted. Turning the switch off restores background-only delivery and keeps the current conversation. The choice is stored per record (`navigate`, missing/legacy records read as on), the edit dialog reopens with its stored state, and E2E covers both a default jump and an off record that stays put.
- Documentation refresh: both READMEs are aligned and shortened, and they now use two cropped screenshots (the add-shortcut dialog and the opened sidebar menu) taken from a realistic workspace/session fixture. The old full-shell screenshots were removed.

## 0.1.0 — 2026-10-19

First release. Tested against `@deepseek-ai/dsh` 0.2.0-rc.2.

- **A target is a session, or one agent inside it.** The add/edit dialog and the Settings "Add shortcut" flow use a tree picker: workspace → session, expanded on demand. Pressing a session row targets its **main agent** — there is no redundant "main agent" child row. A session that really has child agents gets an expand chevron (never drawn for a leaf, and only after its catalog is known): expanding it lists its continuable subagents (labelled by the delegation's work description) and agent-team members (by member name), and a subagent that delegates further becomes a branch. One-shot/unknown-mode subagents and non-active team members are shown but greyed out with the reason, and a search box filters the tree.
- **Two delivery paths.** Main agents still go through the host Session Controller; subagents and team members go through the host subagent runtime (`ctx.subagents.prompt`, `mode: 'continuable'`, `delivery: 'queue'`), which is the only supported way to address a child session. New classified failures: `target-not-resumable` (one-shot child), `parent-unavailable` (child's parent session is not running), `target-unavailable` (unreachable/invalid child); `session/agent-busy` with the subagent-routing reason is no longer misreported as "busy".
- **Store schema version 2.** Records now carry `{ kind: 'main' | 'subagent' | 'member', childSessionId?, leafLabel?, path? }`. Version 1 files are read as main-agent targets and rewritten as version 2 on the next save; no user action needed.
- **The editor dialog is wide and two-column**: name + inline target tree on the left, the message body on the right, so the dialog no longer grows tall for the tree (the tree list scrolls at ~200px).
- **The target tree is inline in the dialog, not a dropdown.** A read-only full-path line sits above the tree; the tree (search + expandable workspace/session rows) is always visible. Workspace rows only group — they wear the native folder icon and are never selectable; a session row is its main-agent target, and an expand chevron appears only for sessions/branches that really have child agents. The hint text says so.
- **Reopening a stored shortcut reveals its target**: the editor selects the saved session/agent, expands its workspace plus every ancestor session in the stored chain, and centers the selected row once. Pressing a session/agent row yourself never scrolls the list — only the reopen path does. The chain is persisted as the optional `target.ancestors` field (records written before it still open at their session; new ones get the full path).
- **Settings rows show the target path** (`<workspace> / <session>`, plus the leaf for a subagent/team member), resolved live with the saved path as fallback when the session is gone; the delivery toast names the same leaf.
- The target picker's data comes from the client `workspaces`/`sessions` stores; a session's `subagentCatalog`/`agentTeam` projections are requested with `sessions.refreshProjections` on first expansion (they are not persisted by DSH). Child rows whose own catalog is not loaded yet are prefetched in the background (bounded concurrency), and an expand chevron is drawn only for a **known non-empty branch** — a leaf never looks expandable just because its read has not landed.
- **The shortcut menu opens to the right of its sidebar trigger**, into the content area instead of above the sidebar foot, with its **bottom edge lined up with the button's bottom edge** (taught through `Menu`'s `getAnchorRect`: the synthetic anchor's top is `button.bottom − menuHeight`, re-measured each frame). It stays close to the shell's own menu scale — a ~260px card, 32px rows, 13px labels — just a touch roomier (E2E checks right-side placement, ≥240px width, ≥30px rows and ≤12px bottom-edge offset).
- **The Settings header action is placed between the description and the list**: on every width it sits directly under the intro (so it never squeezes the title or overlaps the text) and just above the records list. On wide screens it keeps its natural single-line width with a plus icon; only on narrow screens (≤640px) does it stretch to the full row.
- New docs screenshot `shortcut-picker{,.en}.png`; both READMEs and the "About this menu" dialog describe agent targets.
- **Baseline surface:** sidebar-foot "快捷方式" entry above Settings, per-bubble "加入快捷方式" capture left of the copy control, Settings tab with list/edit/delete/manual create, a success/failure banner for every delivery, zh/en dictionaries, and a durable atomic store at `$DSH_HOME/shortcut/entries.json` served through a host RPC channel.
