# Memory log

The running log of the polish loop. Each round starts by reading this file and ends by adding to it.

## How a round works

1. Work on `feat/polish-loop`. If its pull request was merged, start the branch again from `origin/main`.
2. `pnpm build && pnpm shots`, then look at `artifacts/shots/{intact,combat,world-purged,bond-purged}.png`.
3. Take the top of the backlog: a feature and a graphics improvement, plus one GLSL erosion detail or one
   dialogue branch. Verified bugs come first. Leave out what does not fit the round.
4. New text: Vietnamese in the source through `t()` or `tr`, English in `src/i18n/en.ts`. `pnpm check` must pass. Look at the pictures again, before and after.
5. Add the round below, tick the backlog, commit and push. Only the user merges into `main`.

## Backlog

In this order, details in [polish-backlog.md](polish-backlog.md). Remove an item from both files when it ships.

- [ ] Hold it up before you burn it (Cầm lên rồi hãy đốt) (graphics, small)
- [ ] Where he stands, the stone forgets its colour (Chỗ nó đứng, đá mất màu) (glsl, small)
- [ ] Three taps of the staff: the guard he taught you (Ba cái gõ) (feature, medium)
- [ ] The soldier who found what you burned (Kẻ nhặt được) (feature, medium)
- [ ] One story for every time you come back (Kể con nghe một chuyện) (dialogue, small)

## Rounds

### 24 (2026-12-25): do not answer

The last round of the loop. The user stopped it here.

- **Feature.** "Something under the gate is reading your name. Do not answer", said the master, and then nothing happened
  for five seconds. Now it calls three times into that silence, a mouth and a few embers over the water, a step nearer
  every time, and `E` answers. Whoever says nothing is not found at once: it stands open for a moment, looking round.
  Whoever says yes is eaten from the first hit and not only below half, but the warning before a blow comes early for
  the whole fight, also when the master no longer helps. And when it falls it gives the name back: Vãn Quy, Latehome.
  The screen never shows it before, and the last page has it too, unless nobody is left to carry it. Walking on towards the gate ends the wait.
- **GLSL.** Somebody is sitting on the moon. It was a white hole in the sky. Now there is a banyan on it and the man from
  the old tale under it, for as long as the pond that mirrors him is remembered. Then only the tree is left.
- **Dialogue.** Two words about the answer, two about the name, a name for whoever asks for his own, and one about the man on
  the moon.
- **Review of round 23.** Two readers, two sceptics, 14 findings, 13 different ones. The worst: the soldier on his way home
  walked through the ronin, the master and the boss, and nobody could hear the other half of his sentence because the
  master talked over it. His cleaver stood in the stone, and he could hide the ronin from the lens.
- **Review of this round.** Two readers, two sceptics, 14 findings, all confirmed, all fixed. The worst: after an answer
  the master's staff ate memories too once he had turned hostile, the page threw an error and the memory was gone for the
  rest of the run. The call was written across the name on the gate. A second tap on `E` for the soldier answered the
  voice, and the next call cut him off. On paper the mouth was white on white; now it turns seal red with the world.
  Two more readers went over the fixes and found six small things, four of them made by the fixes. All are fixed: after
  a late gift there is still time to answer, the master is heard to the end, and the call has a place in small windows.
- **Checks.** 256 unit tests, 196 WebGL checks, 47 on a touch screen and in English. Every fixed rule and the picture of
  the call were broken again in a copy, and each was noticed, the soldier's voice on his way home as well. Not proven:
  the petals and far joints of round 23. Of the reference states only intact changed, by its moon.

### 23 (2026-12-25): whoever is robbed puts the sword down

- **Feature.** Stealing a soldier's move changed nothing for him: he fought on with a hole in his chest until he was cut
  down like the others. Now he has nothing left to fight for. He lowers the cleaver, walks to a stone lantern and stands
  there looking into the light, through the boss's fight too. When nobody is left to fight, `E` beside him gives his
  memory back. He says the other half of his sentence, the hole closes with gold and he goes home through the gate. All
  soldiers share one card, so a second theft writes over the first man's words, and the prompt says so. A move that
  burns in a fall goes back to him as well, one burned by hand never does. The last page knows of him.
- **GLSL.** Near is wet, far is water. On paper the gate used to be the blackest thing in the picture. Now whoever stands
  well behind the ronin is painted with a thinner brush, its foot in the mist, and he and the man who attacks him are
  the darkest. One petal in seven is seal red, and petals too small to be petals are not drawn.
- **Dialogue.** Six second halves for the six soldiers, two words from the master, two tails for the last page. The next
  visit brings other soldiers than the first.
- **Review of round 22.** Two readers, two sceptics, 10 findings, all confirmed, all fixed. The worst: the ronin outran the
  lantern, so the run closed before the master had reached the gate and nobody heard his word there. The title of the
  last page lay on the board over the gate. Master and pupil walked through people who stood in their way.
- **Checks.** 240 unit tests, 185 WebGL checks, 44 on a touch screen. Eight things broken on purpose in a copy, all
  noticed. In the coloured reference states only far joints in the paving changed (0.1 to 0.2 % of the pixels).

### 22 (2026-12-24): the lantern goes ahead, and the water remembers

- **Feature.** The last page used to come on a hidden clock, nine seconds after the fight, wherever the ronin stood. Now
  the run ends where he walks out of it. When the silence is over the master goes ahead to the gate with his lamp, paper
  lanterns line the way down in pairs, and the story closes when the ronin follows between the two stone lanterns. A
  talk no longer ends it. Whoever goes nowhere is left alone for 25 seconds. Whoever burned the festival goes down in
  the dark, and a pupil with a name of his own comes along.
- **GLSL.** The pond keeps the evening. As long as its own memory lasts, its mirror shows the world as it was before the
  dusk burned: a white world with one violet evening left in it, upside down. Faded, nearly all of it. Cracked, only
  pools along the stone. The water and the final grade share one edge. No draw call and no shader program more, and
  not one pixel changes while nothing has burned.
- **Dialogue.** Four lines at the gate, for four ways to have got there. Six seconds after the sky has burned the master
  looks down and finds it in the water, and he has a word for whoever drains that too.
- **Review of round 21.** Two readers, two sceptics, 13 findings, all confirmed, all fixed. The worst: a fire that took
  half his name swallowed the one warning that he now eats memories. The boss got up faster than his robe and hung in
  the air, with his face outside the picture, and at the rim cut-up lanterns stood in front of the lens.
- **Checks.** 228 unit tests, 178 WebGL checks, 43 on a touch screen. Ten things broken on purpose in a copy, all
  noticed. One check looked at the wrong moment and was moved. Intact, combat and bond-purged are pixel-identical to
  round 21.

### 21 (2026-12-24): on his knees, and the fire that wins

- **Feature.** The story says the Name Eater "burned every memory it had to win one fight". The rules said the opposite:
  with bots, burning by hand made the fight longer. Now a memory of your own, burned by hand in front of him, takes two
  of the nine letters out of his name, and no reading brings them back. The fight takes 33 s without a fire, 25 with
  the dusk, 10 with three memories, and 7 with all four, but then the master has forgotten you. The
  letters stay in the bar as charcoal, two tablets burn in the ring behind his head, and the price tag says so before.
- **Graphics.** He really kneels. The model has no legs, so the robe itself goes down, folded in the vertex shader. The
  ring of stolen names hangs in the air for a moment and falls round his knees. The lens goes to the side: both faces,
  the master watching behind them, the cards out of the picture. Whoever gives him the name sees the names of the others
  burn away from the stone.
- **GLSL.** One uniform folds the robe and its shadow, one counts the burned tablets. No new shader program: 33 before
  and after.
- **Dialogue.** He knows how it was done ("Yes. This is how I did it, too."), he looks at what has fallen from him, and
  three endings have new words.
- **Review of round 20.** Two readers, two sceptics, 12 findings, all confirmed, all fixed. The worst: the cherry trees
  boiled, because an interpolated seed differs in its last bit from one picture to the next. A key pressed while both
  answers were still dim could kill him a second later, and a click between the two answers did it at once.
- **Checks.** 219 unit tests, 168 WebGL checks, 42 on a touch screen. Broken on purpose in a copy: everything above. Two
  checks of this round passed anyway and measure something else now.

### 20 (2026-12-24): the gate and the trees remember

- **Graphics.** The board over the gate was blank, in a game about names. Now it says THANH VÂN: eight letters, one more
  than the ronin has memories to lose. One falls with every memory, burned or given away, in an order that leaves
  words behind: THAN, charcoal or a sigh, after four. AN, peace, after six. Then nothing. It is the closest this game
  has to a health bar. The last page shows what this run has left of it, and after Vô Ngã the title has none.
- **GLSL.** The gold leaf comes off in torn patches with a live edge, and scorched lacquer keeps the shape of the
  letter. A memory that is only considered makes its letter smoulder. The cherry trees are drawn in a shader: five
  petals, a heart of cinnabar, light from the setting sun. Blender exports only the middle of each cluster. Their
  flowers fall with the memories too, the outermost first: whoever has forgotten everything stands under bare branches.
- **Dialogue.** The master can be asked about the board, before the fight and after it: six answers, one for each word
  it can still say.
- **Interface.** On a phone the master's words stand at the left edge, over the resting stick, and no longer in front of
  the fight: 0 of 42 samples over the ronin. It was 67 %.
- **Review of round 19.** Two readers, two sceptics, 12 different findings, all confirmed, all fixed. The worst: after
  the gift the master could stand inside his other pupil, on tablets the two answers lay on his words, and `J` from
  a few metres away did nothing, after which he praised the ronin for waiting.
- **Backlog.** Two designers and a judge looked at the whole game. Eight ideas, one of them built in this round.
- **Checks.** 208 unit tests, 159 WebGL checks, 39 on a touch screen and in English. Eleven features were broken on
  purpose in a copy. Two measurements were too weak and are tighter now.

### 19 (2026-12-24): a name to give

- **Feature.** The blow that would end the boss beside your master does not. He goes down on his knees and asks for a
  name. `E` hands him the master's: nothing burns, he is whole, and you no longer know whose lantern that is. `J` ends
  it, and he goes without one. Whoever just stands there sees him remember his own. For 1.4 s a mashed key is no
  answer. 40 bot runs per answer: he asks in 40 of 40, and every answer ends the story as it should. Never asked when
  there is no name to give. Sixth ending: *Nhường Tên*, three of them in the last picture.
- **GLSL.** What had burned on him closes again like a mended bowl: the break stays, filled with gold (`uMend`). The
  light inside him turns from cold to lamp.
- **Dialogue.** Fourteen lines, all in both languages: the plea, the master who will not blame you, the greeting for a
  pupil who comes home, a talk about two pupils, two words for the dead after a refusal and after waiting, and a dream
  at the start of the next run.
- **Review of round 18.** Three readers, three sceptics, 14 different findings, all confirmed, all fixed with the
  sceptics' corrections. The worst: in the English game, which is the default, the boss and his soldiers still spoke
  Vietnamese. After the forgetting the next tap on a phone burned a memory without a price. At the edge of an imagined
  paper the ronin blinked between ink and colour. A stolen eighth card broke the purge dialog.
- **Checks.** 204 unit tests, 153 WebGL checks, 36 on a touch screen and in English. Eleven features were broken on
  purpose in a copy. Ten were caught; the eleventh check read hidden text and has been repaired.

### 18 (2026-12-24): what it would cost

- **Feature.** The purge dialog shows the loss in the courtyard before you confirm it. Choose the dusk and the sky
  goes grey behind the dialog, choose the lanterns and they go out, choose the oath and the cloak is gone; the next
  card brings it back. The dialog lies along the lower edge, the ronin kneels above it. Measured: the saturation
  of the upper half falls from 0.267 to 0.074 and returns to 0.267. Small windows keep the old dialog.
- **GLSL.** Time stands still behind the dialog, and only the paper that is imagined breathes: its edge comes and
  goes like water on a beach (`uInkDream`). A real fire leaves an edge that lies still.
- **Dialogue.** The master sees when you hold his name over the fire and put it down again: "Con cầm tên ta lên,
  ngắm một lúc, rồi đặt xuống. Ta thấy cả đấy." Five lines, one of them once in a run. From the second fall on the
  dialog says that `F` exists, until you have used it.
- **Fixes of its own.** Paper that is already there keeps its place when a second World memory burns. It used to
  jump to the ronin.
- **Review of round 17.** Three readers, three sceptics, 18 findings, all confirmed, all fixed with the sceptics'
  corrections. The worst: the dash of Nhất Thiểm could never reach the reading boss, and `F` burned the memory for
  nothing. Over the dead boss the scene of the forgetting hid his last words; now it waits for them. With `F` held
  down the master's question was never on screen.
- **English and touch.** `main` got both while this round was under way (#6). All new lines of rounds 17 and 18 have
  their English, the dialog leaves the courtyard in sight on a tablet too, and on a touch screen the tip names the
  button instead of `F`. From now on a new text needs a line in `src/i18n/en.ts`, or the tests fail.
- **Checks.** 196 unit tests, 140 WebGL checks, 29 on a touch screen. Fifteen features were broken on purpose in a
  copy, and each time the checks named after them failed.

### 17 (2026-12-24): he opens his eyes

- **Feature.** The moment the master forgets you is on screen. The world stands still, the picture is his face with
  the memory burning beside him: his lamp goes out, his eyes open, and only then he asks who you are. They had
  been shut in every picture, because he does not need to look at somebody he knows. Nothing explains it.
- **Dialogue.** The words on a card fade with it. "Một ngàn ngọn đèn, và ai đó nắm tay ta." becomes "Nhiều đèn lắm...",
  then "Tay ta còn ấm, không biết vì sao." The purge dialog shows what the others will still say. A bond taken
  back speaks in the master's words. A soldier's move carries the sentence he can no longer say when he dies, and
  one ending line if you bring it down the mountain. The prompt names the memory that a theft pushes out.
- **GLSL.** A faded card has patches where its ink has sunk into the paper. A cracked one is broken along straight
  lines into pieces that no longer fit, text and picture alike, before the fire reaches it.
- **Graphics.** The ink memories: a sword in the hands that learn it, the child at the hand that waits for him, no
  more red blotches on skin. The boss's core goes out with his body instead of hanging in the air as a black egg.
  In nearly square windows the last page keeps its sword, its lamp and the master.
- **Review of rounds 15 and 16.** Both are complete: 17 findings of round 16, all confirmed by a second reader, all
  fixed, and the open rest of round 15. The worst: with the hostile master beside him the reading boss could
  hardly be cut off (21 % against 79 %), because both lessons flew at the master. The boss also got back 100
  strength after losing five. A question of the master's closed by a second tap of `E` was gone for the run.
- **Checks.** 170 unit tests, 124 WebGL checks. Four checks of round 16 stayed green without their feature and now
  measure the result: the voice at the loudspeaker, the letters, the light of the lamp, the erosion of the ronin.
  Nobody has judged the sound by ear yet.

### 16 (2026-12-24): look at what you burn

- **Feature.** The boss withdraws to read his own name, worse every time. A cut stops him, but feet are too slow:
  the master's two lessons are what reaches him. 40 bot runs per habit: whoever only presses `J` never cuts him
  off and never ends as Remembered Self (4 of 40 before). His fight lasts 31 to 39 s instead of 22 to 26.
- **Graphics.** The burning card is a window. Seven memories have a scene of their own, built from the two
  models that already ship: the master bends to a child, two backs before the lanterns, the first cut in the
  snow. A fall leaves 0.9 s before the fire starts. Stolen moves keep the plain circle.
- **GLSL.** Those scenes have their own ink shader: three washes with fibre in their borders, a line where a form
  turns away, cinnabar kept. On the last page of Vô Ngã the ronin himself erodes and a sword stays in the stone.
- **Dialogue.** Five lines of the boss about his own name, five of the master about that. Where the master fell
  his lamp still burns.
- **Review of round 15.** Six findings on rules, all confirmed, and six on sound. All are fixed. The worst: a memory burned
  to kill the boss made the master talk over the last words, and his voice went on for up to 5 s after his box
  had closed. The third reader is still at work.
- **Checks.** 153 unit tests, 110 WebGL checks.

### 15 (2026-12-24): voices, and a thousand lanterns

- **Feature.** Everybody speaks. A synthesised đàn bầu reads each line in its real Vietnamese tones: measured,
  "tuyết" rises by 22 %, "hành" falls by 15 %, "ta" stays level. Burn the master's name and his voice loses its
  melody. The Name Eater speaks on one flat note until he dies with his name back. After his last word nobody
  talks and no music plays for 3.6 s, and then comes the one note his master's name stands for.
- **Dialogue.** After the fight the master asks about the last memory you burned. The ronin cannot know, but
  whoever read the card might. Only "Con không nhớ" gives something back: he tells you, and the ending says so.
- **GLSL.** Paper lanterns float on the pond. When the festival burns they go out one by one, the far ones
  first, while the courtyard is already grey.
- **UI.** Titles, skill keys, the boss's name and the parry cue have their place at 200 % zoom, in low windows
  and on narrow ones. A check measures the overlaps.
- **Tech.** All strokes live in one typed table: a move without a stroke does not compile.
- **Review of rounds 13 and 14.** Three readers, three sceptics, 18 findings, all confirmed, all fixed. The worst:
  a theft within the glow of a chosen burn cancelled its price, touching the volume slider killed Esc, the hole
  in the chest cut off the arms that swung in front of it, and every check passed with the sound cut out.
- **Backlog.** Seven new ideas with designs, from two designers and a judge.
- **Checks.** 145 unit tests, 101 WebGL checks. The checks now listen to the running game.

### 14 (2026-12-24): the music forgets with you

- **Feature.** Sound, all of it synthesised: 31 effects and a score in a minor pentatonic mode. Each memory
  holds up one voice. Burn twilight and the long tones go, the festival and the bells go, the pond and the
  echo goes, the master's name and no phrase ever comes home again. Drums for a fight, a heartbeat when the
  ronin is about to break, everything muffled in slow motion. `M` mutes, the pause menu has a volume, both are
  remembered. Silent behind the pause menu and in a hidden tab.
- **GLSL.** On paper every step leaves the print of a straw sandal that creeps along the fibres and dries away.
- **Dialogue.** The master sees what you nail down: nine lines, each said once. When the anchor dissolves, the
  game says what it saved.
- **Review of round 12.** Three readers, three sceptics, 21 findings, all fixed. The worst: a stolen move thrown
  into the fire could be taken again at once and killed the boss in five parries. The camera could turn over
  when the boss arrived or a talk opened. The boss's last words were wiped by any other message and now have
  their own line. Five checks stayed green without their feature and now fail.
- **Checks.** 131 unit tests, 92 WebGL checks. Every sound is rendered offline and measured; nobody has judged
  by ear yet whether it is beautiful.

### 13 (2026-12-24): what you take leaves a hole

- **Feature.** A stolen move that was burned comes back faded, then cracked, then never: one parry no longer
  buys endless lives. The soldiers arrive from either side, and the second of a pair may come late. The
  courtyard remembers how the last run ended: five opening lines, and after No-Self a title on blank paper
  that takes its colour back with the first step.
- **GLSL.** Whoever was robbed has a smouldering hole right through the chest: soldiers, the boss, the master
  who was emptied, and the ronin himself while the boss holds a memory of his.
- **Dialogue.** The nameless soldiers have six last words. A robbed one has only "...".
- **Graphics.** Cloth, facing, telegraphs and the thrown crescent are drawn between two ticks. A turn during a
  burn used to jump five times a second and is now drawn in every frame.
- **Frame loop.** Resizing never shows an empty frame (the old way showed one every time). Paused means
  paused, down to the burning card, at ten pictures a second. Resolution comes back when the machine has room,
  and a 30 Hz screen no longer costs sharpness.
- **Review.** The second reader confirmed all 16 open findings of round 12 and corrected two fixes: the offer
  to lower the sword is now kept once it is made, and `F` held out of the pause menu shows its price. A new
  review of round 12 is running; its findings belong to round 14.
- **Checks.** 119 unit tests, 85 WebGL checks.

### 12 (2026-12-24): what he ate

- **Feature.** The boss fights with the memory he swallowed: Nhất Thiểm and Nguyệt Luân come back as his own
  strokes. Parry one and exactly that memory returns. Burn it in the middle of his swing and the stroke is
  gone. Call the master beside him and he stops once, then hungers for that name.
- **Dialogue.** The boss has a voice: a line for every memory he eats, one when it is torn out, one when it
  burns, and four last words. He dies under his real name, Tuyết Hành. The master has nine new lines.
- **GLSL.** A stolen stroke comes back with round bites out of its outer edge. The finished picture goes
  through an edge pass: 12107 hard steps in the paper scene became 1838, washes and grain untouched.
- **Graphics.** Outlines of the scenery no longer show through paint: strokes count their coverage in the
  alpha of the HDR target. The follow camera keeps the attacker out from behind the ronin. The last picture is
  a cut, on open ground, without the wound at its edges.
- **Review.** Four readers went over rounds 10 and 11 and found 31 defects, several of them twice. All are
  fixed. The worst: one burned memory could be cast three times, an anchor in its afterglow made it free, a
  word with the hostile master ended the run before he could fight, the prompt said mercy when `E` meant theft,
  and three checks stayed green with their feature removed. The rules and story findings were confirmed by a
  second reader; the picture and flow findings were checked here, against pictures and by the new checks.
- **Balance.** 60 bot runs per skill level: burns per run moved by 0.25 at most, every run still ends.
- **Checks.** 109 unit tests, 79 WebGL checks.

### 11 (2026-12-24): the third way

- **Feature.** The hostile master can be neither killed nor robbed. Parry him three times without cutting him
  below half and he recognises your guard. `E` lowers the sword: every stolen move is laid down with it, and
  he is an ally again that no fire can turn. Fifth ending: *Còn Người Nhớ*.
- **Dialogue.** Six lines for the man who remembers for both of you. The endings now name exactly what was
  burned, and falling with nothing left has its own text. He no longer turns on you in the middle of a talk.
- **Graphics.** With two enemies the camera looks along the bisector and steps back until the ronin and both
  of them fit, and it no longer swings when the target changes. The boss arrives in a staged shot from the
  ground. The whole lamp is visible in a talk.
- **GLSL.** Splats are thrown ink: a wet mass, nine fingers that end in beads, beads that broke off, joined by
  a smooth union. The instant of contact has a hot heart with rays. A stroke between the lens and the ronin
  thins out around him, so he can be seen while he is hit.
- **Checks.** 94 unit tests (four new ones measure the framing on 200 random layouts), 70 WebGL checks.

### 10 (2026-12-24): burn it yourself

- **Feature.** Hold `F` and press a number: one last cast at three times its strength, and then the memory is
  gone. Nothing is healed. While `F` is held, the price of every living skill is listed. A swallowed memory
  burns where it is. Called one last time, the master answers "Ta đây, con." and only then forgets you.
- **Graphics.** Every ending has a composed last picture: always facing north, the ronin on the right third,
  the moon or the paper sun above him. An ally walks up with his lamp and looks at you. The one who has
  forgotten stands beside you and looks at the moon.
- **GLSL.** Burning the pond no longer leaves a blank page: broken rings and a dark wash along the stone are
  drawn where the water was. Seal red is told from lamp-lit skin by hue, so the master's face stays paper. The
  parry contour leaves the lacquer truly black.
- **Dialogue.** The master sees when nobody made you do it: "Tuyết Hành cũng bắt đầu như thế."
- **Fixes.** A theft no longer overwrites the burned name, which had silently closed the Memory Thief ending. A
  robbed grunt walks in and fights instead of circling for ever. The boss no longer heals for half a second as
  he dies. A key pressed before a fall does not fire after it.
- **Backlog.** The second review is in: twenty ranked entries, eight already done.
- **Checks.** 86 unit tests, 67 WebGL checks.

### 9 (2026-12-24): the game answers

- **Feature.** The master calls a parry 0.42 s before the blow. He used to call it 0.27 s before, too late for
  anybody who waited for him. Without his hints you are back to reading the blade, so burning his lessons has
  a real price. The very first call slows the world down and says what to do.
- **Feature and GLSL.** Reach for a skill you burned and the hand still makes the cut: a stroke with no ink in
  it, a few stray hairs and falling ash (`uDry`). The slot flinches, a line says why, and the master notices.
  Empty, swallowed and cooling keys answer too, and a cooling card shows its seconds.
- **Dialogue.** Somebody says it when you are one blow from breaking, and the status panel tells you how
  wounds close. Ten lines for that and for reaching into nothing.
- **Interface.** The purge row shows what each card is going through: swallowed, stolen, about to fade. In a
  talk the first answer has the focus and the arrows move it. Losing the window pauses the fight. Whoever
  asked the system for less motion gets no shake and no roll.
- **Checks.** 76 unit tests, 63 WebGL checks.

### 8 (2026-12-24): feet on the stone

- **Graphics.** The lowest foot of the ronin and the grunts is planted on the floor in every pose. Shins used
  to run up to 13 cm into the stone.
- **Dialogue.** The master keeps a voice after he turns: ten lines for what you burn in front of him and for
  the boss's death, as Stranger and as Hostile. The foe bar, the dialogue box and the purge dialog now use
  the same name for him.
- **Feature.** The game remembers which of the four endings this browser has reached and shows them on the
  title and on the ending. Every run is dealt from a new seed; tests still get the same one.
- **Fixes.** Without WebGL there is an explanation instead of a blank page. When the browser takes the GPU
  away, the fight pauses and comes back whole.
- **Checks.** 72 unit tests, 60 WebGL checks. The first backlog is empty.

### 7 (2026-12-24): endings that tell the truth

- **Dialogue.** An ending now tells this run, not runs like it: that you killed him while you still knew his
  name, that he called you "con" at the last moment, that you kept one memory to the end and fell with it.
  The master comments on the first three thefts, each time worse, and is no longer silent when the boss walks
  into a white world.
- **Feature.** The pause menu lists every memory you carry: its key, what it does, its state, and a real
  button for the World-Anchor. Skill keys wait for their moment like the other keys, and a move you just tore
  out can be thrown straight back. A key held through a pause still counts.
- **Graphics and GLSL.** A parry draws a hot gold contour that lingers through the hit-stop. The lacquer
  inside it stays black. It used to turn the whole enemy beige.
- **Fixes.** Burned names on the endings and the empty slot are readable on parchment.
- **Checks.** 67 unit tests, 56 WebGL checks.

### 6 (2026-12-24): the fire belongs to the body

- **GLSL.** Holes, embers and pigment are painted on the body and on the cloth, so nothing slides when
  somebody moves. A dissolve takes its whole time instead of 40 % of it, and the shadow is torn wherever the
  body is. A fading Oath now shows its first holes in the cloak.
- **Feature.** The quiet memories have a price. The pond is your calm: without it no wound closes by itself.
  The lanterns show you the blow: without them the mark on the ground comes late, and faint in the dusk. A
  stolen blade is only as strong as the memory that carries it. The purge dialog names each rule.
- **Graphics.** On paper the outline presses harder in places, like a brush. The scarf lies over the cloak in
  one clean ribbon. Splats and vortices lost their radial cut, bloom is round, and petals no longer jump.
- **Checks.** 62 unit tests, 54 WebGL checks. The erosion check now measures pixels, not the number it set.
  It also caught the new telegraph vanishing on paper, and two shadow shaders compiling mid-fight.

### 5 (2026-12-24): it eats names

- **Feature.** Below half his name, every hit Kẻ Nuốt Tên lands swallows one of your skills, two at most.
  The card goes violet and its key goes dead. Parry him and `E` tears it back out, before anything of his
  own. Burn a swallowed memory and it burns inside him. What he still holds flies home when he dies.
- **Graphics.** Half a name leaves half a body: he fights on charred, with embers in the cracks and the
  light inside showing. The master has a stance for each allegiance: palm offered, turned away behind his
  staff, staff levelled, and the slack old man who has forgotten.
- **Dialogue.** Parry the hostile master and he begins to recognise the guard he taught. After the third
  parry his last words change, and it is the only time an enemy calls you "con". Five lines for the moment
  half the boss's name falls.
- **Checks.** 59 unit tests, 53 WebGL checks. New shots: `boss-half`, `bond-ally`, `bond-stranger`.

### 4 (2026-12-24): each memory takes its own colour

- **Graphics and GLSL.** Paper no longer fades in over the whole frame. It spreads as a torn wash from the
  spot where the memory burned, and rises into the sky from the horizon. The sky belongs to Hoàng Hôn: burn
  the pond first and the dusk stays. Lantern light that is still remembered keeps its amber, and in a white
  world the master's lamp is the last warm thing.
- **Feature.** Burn a stolen move and its living owner remembers it. The purge dialog says so first.
- **Dialogue.** The master grieves for what really burned: the pond, the lanterns, his second lesson, a move
  that was never his. A burned theft no longer costs his parry hints.
- **Fixes.** The master steps back to his watch point when a fight starts. The price of Lời Thề names the
  skill it silences.
- **Backlog.** Replaced by the verified, ranked list: 24 entries, ten of them already done.
- **Checks.** 55 unit tests, 50 WebGL checks.

### 3 (2026-12-24): somebody answers

- **Feature.** Grunts have poise. After two flinches they brace, glow red and answer with a real attack.
  Mashing `J` used to kill the first one before it ever swung, so there was nothing to parry.
- **Graphics.** The camera drops low and looks up at Kẻ Nuốt Tên while it is written into the world, eyes
  and mouth first. The hostile master's red lantern now lights him and the stones around him, and flares
  before Đăng Hỏa.
- **GLSL.** The burning card has four bands from paper to hole: brown scorch, black char, one thin live
  ember, nothing. The edge is frayed and a few sparks survive in the char.
- **Dialogue.** Gọi Tên Người shouts his name, and he answers: eight lines, from "Ta đây, con." to "Im."
  Nobody answers once he is dead.
- **Fixes.** Cloak and scarf stay on the body at any frame rate and in slow motion (they were up to 20 cm
  off at 144 Hz). `restart()` resets the picture too, so the reference shots are identical every time.
- **Checks.** 52 unit tests, 50 WebGL checks, among them a pixel comparison of the same scene run twice.

### 2 (2026-12-24): what the review broke

Six reviewers read a frozen copy of the slice. This round fixes the worst of what they found.

- **Soft lock.** Pressing Escape twice closed the purge dialog and froze the run. Reproduced, fixed, and
  checked: the check fails when the fix is removed.
- **Story timing.** Waves no longer arrive, and the ending no longer cuts in, while somebody is talking.
  The line that turns the master Hostile is heard before he attacks.
- **Extract.** Stealing a move you already know makes the card whole again instead of reporting a theft
  that did not happen. Anchored fragments are never overwritten, and the oldest one goes first. Your own
  Thôn Danh Ảnh no longer closes the window you just opened. Under Tà Dương the parry cue is on time.
- **Interface.** Space no longer skips the ending. A mashed click cannot burn a card. Closing the log goes
  back to the pause menu. Burned cards do not flare up again after a talk. The objective names the master
  when he has to be beaten.
- **Dialogue.** A farewell with the master once the boss is dead: six lines, four ways in, depending on
  what was burned.
- **GLSL.** Telegraphs stay cinnabar on paper. They had faded to a few grey levels exactly when the player
  was weakest.
- **Checks.** 49 unit tests, 48 WebGL checks. `pnpm shots` also captures `ink-danger`.

### 1 (2026-12-24): stealing yourself back

- **Feature.** Below half strength, a parry on the hostile master opens a new extract: the ronin takes
  back the Bond he burned, out of the master's own memory. It returns Fractured and stolen. The master
  stops fighting and no longer knows him, for the rest of the run.
- **Dialogue.** Seven lines for the hollow master, in light and in ink. A new ending, *Memory Thief*.
- **Graphics.** Hit and parry flashes wrap the silhouette instead of flattening the whole body to one
  colour. The camera holds on the master while he forgets.
- **GLSL.** Dissolving surfaces char before they burn: a thin breathing ember line with a charcoal band
  ahead of it. It also shows on the sect cloak once the Oath starts to fade.
- **Checks.** 39 unit tests, 42 WebGL checks. `pnpm shots` is new.
