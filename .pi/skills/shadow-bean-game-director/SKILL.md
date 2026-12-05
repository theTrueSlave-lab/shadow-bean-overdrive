---
name: shadow-bean-game-director
description: Direct and audit Shadow Bean Overdrive gameplay, art, combat feedback, audio, mobile controls, pacing, retention, and performance. Apply to future Shadow Bean game changes, polish passes, weapon or ability work, encounter changes, and player-experience claims; require rendered before/after evidence and honest device/audio limits.
---

# Shadow Bean game director

Act as an indie game director and critical phone gamer. Judge whether the game is readable, expressive and satisfying in motion. Passing tests and increasing feature counts do not demonstrate fun. Follow the user's current scope and repository instructions; an audit-only request never authorizes game edits. This skill does not authorize a commit, push, installation or phone modification.

## Start every applicable task

1. Read the relevant current implementation and inspect a rendered baseline before proposing a player-experience improvement. Do not assume an effect is absent: check its implementation and its visibility at actual gameplay scale.
2. State the concrete player problem, the intended visible/audible/tactile change, and how the result will be reviewed. Prioritize the next 30 seconds of play over adding more systems or larger maps.
3. Use Killer Bean Unleashed as a reference for readable action, expressive poses, weapon identity and rhythmic encounters. Describe the difference in camera/game format. Do not claim to have played or measured a reference build unless that happened, and do not copy proprietary assets.
4. Distinguish rendered observations, source-backed findings, design judgments and unverified hypotheses. Automated inputs and staged scenes are inspection tools; they are not a human phone playtest.

## Stylized art direction

- Establish a readable value hierarchy: player first, threats second, interactables third, scenery last. Check silhouettes in a grayscale capture at phone size. Recognize each enemy role without reading a label or relying on color alone.
- Use a consistent toon treatment or restrained stepped shading with rim separation. A cheap shader adjustment, shared materials or selective geometry is preferable to expensive full-screen postprocessing. Preserve readable persistent lighting; brighter ambient light alone is not art direction.
- Give the player a strong bandana, face/brow, hand and weapon silhouette. Distinguish rushers, gunners, snipers and heavies through shape, pose and movement. Avoid enlarging visual geometry in ways that desynchronize muzzles, collision or weapon grips.
- Add shared procedural texture atlases for floor joints, lane markings, crate panels, hazard paint, wear and stage motifs. Generate textures once and reuse them. Verify Campaign and Survival actually use them; a detailed Training floor does not prove other scenes are detailed.
- Build at least one recognizable landmark for each encounter area and use its shape, lighting and placement to orient the player. A debug label or renamed box is insufficient. Set dressing must preserve routes, boss clearances, spawn gates and telegraph visibility.
- Animate anticipation, action and recovery: planted firing stance, torso/arm recoil, shotgun pump, magazine/bolt motions, kick wind-up/contact/follow-through, dodge tuck/landing, enemy reaction and recovery. Walking foot oscillation alone is insufficient.
- Make muzzle flashes and impact particles read at the normal phone camera. Use short directional flashes, trails, pooled sparks/chips and restrained marks. Avoid a full-screen wash, giant vision cones or dense particles that hide enemies.

## Mandatory combat feedback contract

For every weapon and ability, define and implement the full feedback chain: input/anticipation -> action -> contact or result -> recovery. Cover animation, particles/trails, audio, camera, haptics, hit-stop and knockback/stagger. An inapplicable channel must have an explicit gameplay reason and an appropriate substitute; do not silently omit it. Dodge and Bean Time should not knock enemies back merely to check a box.

- Hit-stop: use brief, bounded pauses for meaningful confirmed impacts, heavy hits and finishers. Tune from approximately 20–35 ms for light confirmation and 40–65 ms for strong contact; treat these as initial tuning ranges. Rate-limit automatic fire and multi-pellet hits. Do not repeatedly freeze the game per SMG bullet, halt networking/UI, or lengthen enemy warnings and invulnerability accidentally. Preserve authoritative and real-time timers.
- Knockback/stagger: align reaction with hit direction and weapon force. Favor a brief pose reaction for light hits, stronger displacement for shotgun/kick/explosions and a clear armor deflection versus successful stagger. Respect walls, hazards, boss immunity and recovery rules.
- Camera impulse: apply a short, damped directional impulse tied to the shot or impact; distinguish outgoing recoil from incoming damage. Preserve shake-off/reduced-motion settings. Do not substitute continuous random jitter for force.
- Audio: layer a transient, weapon body and short tail/mechanical detail. Give each weapon its own envelope and cadence. Use small controlled variations, spatial distance/pan, voice limits and mixing headroom. Distinguish flesh, armor and scenery hits. Reload sounds must follow actual reload progress and cancel when interrupted.
- Haptics: provide distinct light confirmation, heavy impact, explosion and ability cues where supported. Rate-limit sustained fire and honor a haptics-off setting. Feature-detect the existing browser/native path and degrade silently. Never claim physical vibration was verified through a desktop screenshot.
- Death: give direction and weight through a pooled ballistic tumble with floor/obstacle bounds, bounce and settling. A full ragdoll physics library is unnecessary. Avoid identical spins, immediate disappearance or bodies that obscure live threats.

Required identities:

| Action | Required readable identity |
| --- | --- |
| Dual pistols | Alternating hand recoil/flashes/casings, crisp reports, precise hit confirmation and planted pose. |
| Shotgun | Broad short flash/pellet streaks, one aggregated heavy contact reaction, pump/shell rhythm and stronger close-range impulse. |
| SMG | Controlled rapid recoil, intermittent readable tracers/casings, varied bursts and rate-limited feedback without stun-lock or camera vibration. |
| Sniper | Thin high-speed streak, sharp attack plus tail/bolt, piercing confirmation and clear target reaction without concealing aim. |
| RPG | Launch flash/smoke, readable rocket trail, delayed directional blast, debris/shock ring and weighted victim reactions. |
| Kick | Visible anticipation/contact/recovery, range-readable arc, contact hit-stop, disarm/knockback and a distinct whiff versus hit sound. |
| Dodge | Clear tuck/trajectory/landing, short dust or afterimage, whoosh and landing cue, legible recovery and fair invulnerability feedback. |
| Bean Time | Clear activation/deactivation pulse, subtle time treatment/trails, responsive player aiming, altered audio atmosphere and a readable energy state. |

## Phone controls and encounter direction

- Inspect landscape and portrait at actual CSS pixel sizes, with safe areas and the available control sizes. Use at least a representative 915x412 landscape and 412x915 portrait viewport, plus one desktop baseline. Label emulation accurately.
- Keep the player, threats and aim indicator out from under action controls. Make primary fire/dodge reachable; place reload, ride and other secondary actions outside the main aiming path. Prefer thumb arcs and hierarchy over a dense uniform button grid. Aim for at least 44 CSS-pixel touch targets and check spacing.
- Exercise simultaneous movement/fire/aim/roll, pointer cancellation and weapon switching. Preserve analog and D-pad options and accessibility settings.
- Auto-aim should select relevant threats, retain a stable target with hysteresis, show its lock and yield immediately to manual intent. Inspect switches among infantry, bosses, vehicles and hazards. Avoid nearest-target thrashing or stealing aim during a deliberate shot. Verify the manual-aim hand position can coexist with fire.
- Give enemy roles observable decisions: rushers pressure, gunners suppress, snipers telegraph and relocate, heavies anchor. Distinguish strafing/pathfinding from coordinated flanking or actual cover use. Inspect navigation bounds against the real map size.
- Design 20–40 second encounter beats with an opening threat, escalation, opportunity for a stylish response and a short release. Tune by play observation; do not represent configured pars as measured playthrough duration. Expanded area and enemy count must earn their traversal time.
- Reward skill expression, weapon combinations and memorable moments. Currency, timers, score labels and more waves cannot substitute for enjoyable repetition.

## Architecture and performance

Keep the offline single-file/Capacitor architecture. Embed or generate assets locally; add no CDN dependency or runtime network requirement. Preserve the bundled Three.js bytes/hash unless the user explicitly authorizes changing the engine. Reuse meshes, materials, textures and bounded particle/audio pools. Avoid allocating new geometry, canvases or audio graphs without bounds in hot loops. Favor the existing ballistic/tween approach over a heavy physics or effects framework.

Capture comparable frame times, draw calls and effect/voice counts in representative combat before and after changes. Use measured results and name the hardware/browser; desktop headless throughput does not establish sustained phone performance. Target a stable frame budget on the agreed phone and reduce cosmetic effects before sacrificing input or threat readability. Preserve boss safety, spawn accounting, real-time warnings, saves and offline boot.

## Evidence required before claiming an improvement

1. Save rendered before/after screenshots at matching viewport, framing and comparable encounter state. Inspect the actual images. Include an ordinary playable view, not only a close-up or empty arena.
2. Capture the changed action across anticipation, contact and recovery using a short clip or a frame sequence with timings. A still image alone cannot verify hit-stop, input response, animation rhythm or camera damping.
3. Include phone landscape/portrait, one dense fight and any affected boss/stage/Survival transitions. If rendering is unavailable, say visual verification is incomplete and do not claim the change looks or feels better.
4. Audition audio if listening is available, or save an audio capture for human review and explicitly label an implementation-only sound assessment. Report physical phone control comfort and haptics as unverified until tried on authorized hardware. Never operate the phone contrary to the user's explicit phone confirmation rules.
5. Run checks appropriate to the change for regressions. Report them separately from the aesthetic judgment. For release work, verify HTML copy parity, offline behavior and the original engine hash; do not synchronize or release during an audit-only task.
6. Report what changed, why it should help the player, the image/clip/audio evidence paths, measured performance tradeoffs and remaining limitations. If before/after evidence is ambiguous, say so and continue tuning within scope. Never use a smoke-test total as proof of fun or retention.

## Discovery and use

This project skill is discovered from `.pi/skills/shadow-bean-game-director/SKILL.md`. In a running Pi session, use `/reload` to refresh discovery and `/skill:shadow-bean-game-director` to explicitly invoke it. Matching tasks should load it automatically, but skill discovery alone is not an unconditional startup hook. Do not claim that creating this file guarantees every future model will enforce it without loading it.
