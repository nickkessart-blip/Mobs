# Test plan

## Automated rules
- [ ] deterministic priority order: enemy hero threat > fortified > ranged creep > melee creep
- [ ] retreat below 30%, resume above 65%
- [ ] structure is not target without allied creep support
- [ ] neutral camp selected only outside combat
- [ ] wave has 3 melee + 1 ranged per side
- [ ] every fourth run wave adds fortified minion
- [ ] boss cursor damage is capped
- [ ] cursor last hit awards creep gold; autonomous kill does not
- [ ] 50/50 guarantee survives banner type change
- [ ] hard pity on 80th pull, soft pity from 70th
- [ ] reward for defeat includes depth and partial wave progress
- [ ] upgrade cost grows 1.5x and effects remain bounded

## Browser flow
1. Fresh profile → hub fortress → open a building sub-menu.
2. Barracks → verify all 26 roster entries → select unlocked and locked heroes → open dossiers with unique history, Q/W, stats and awakening.
3. Confirm exactly three unique allied heroes and three enemy heroes from the shared pool appear at battle start, including after loading a legacy save with duplicate/invalid team keys.
4. Confirm boss and enemy throne are absent before the first enemy tower falls.
5. Hover/tap a visible enemy sprite → verify cursor selection and at least one damage tick.
6. Confirm waves spawn, allied creeps support tower attack, and the tower is the first structure target.
7. Destroy the first tower, clear remaining enemy heroes/creeps and waves → boss appears and begins its mechanics; the unlock gate is checked deterministically.
8. Buy an item for one hero; verify gold decreases and the selected hero receives it.
9. Exercise the transition contract for stages 1–4 and the prestige completion modal.
10. Reload in hub and arena; verify safe localStorage restore.

## Mobile landscape
- [ ] 852×393 and 915×412 viewports
- [ ] portrait overlay blocks play and says rotate
- [ ] touch target selection holds for 3 seconds
- [ ] boss zone / spark can be tapped
- [ ] shop items are at least 44 CSS px high
- [ ] no horizontal page scroll or browser context menu
- [ ] canvas remains visible when safe-area insets are present
- [ ] in-game cursor marker remains within canvas bounds

## Regression fixes
- Coincident heroes now separate to the full 36-unit collision radius. The zero-distance solver runs multiple passes for converging groups.
- Save migration repairs invalid or duplicated hero keys and always fills the first-prestige team to exactly three unique owned heroes.
- Team editing replaces a slot rather than reducing the team below three.
- The barracks archive displays all 26 heroes, both locked and unlocked, with individual dossier content.
- The Pages workflow no longer cancels an active build on later pushes; static assets and Service Worker cache are versioned.

## Acceptance limitations
Automated logic tests do not prove match balance or hardware FPS. Physical Android testing remains a separate acceptance step. The OS/browser pointer itself is not programmatically trapped; the game only clamps its in-arena marker and ignores movement outside the arena.
