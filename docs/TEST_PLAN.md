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
1. Fresh profile → tutorial → scripted defeat → hub.
2. Hub → team, verify exactly 3 slots and no fourth selection.
3. Portal: pull once, ten-pull, featured 50/50, duplicate dust, hard pity.
4. Meta: upgrade base, heroes, cursor; reload and confirm persistence.
5. Start Stage 1 → waves → buy an item for one hero → destroy enemy tower → boss.
6. Repeat for stages 2, 3 and 4; defeat and victory paths.
7. Reload during hub and arena; verify safe localStorage restore.
8. Wait in background; verify offline reward is capped at 8 hours.

## Mobile landscape
- [ ] 852×393 and 915×412 viewports
- [ ] portrait overlay blocks play and says rotate
- [ ] touch target selection holds for 3 seconds
- [ ] boss zone / spark can be tapped
- [ ] shop items are at least 44 CSS px high
- [ ] no horizontal page scroll or browser context menu
- [ ] canvas remains visible when safe-area insets are present

## Acceptance limitations
Automated logic tests do not prove match balance or hardware FPS. Physical Android testing remains a separate acceptance step.
