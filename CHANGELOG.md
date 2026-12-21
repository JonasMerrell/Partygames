# Changelog

## 0.21.0

- Rejoining is much more reliable:
  - A phone that lost its seat (a new browser, a cleared phone or a fresh QR scan) gets it back by typing the same name, even after the game has started.
  - If someone types a different name mid-game, the phone lists the players who dropped out so they can tap theirs.
  - Phones reconnect as soon as they're unlocked or back on the network, instead of waiting up to 8 seconds, and a connection that silently died is replaced.
  - A phone that drops out mid-question has 30 seconds to come back before the game moves on without its answer.

## 0.20.0

- New game: Spaceteam, 2–8 players. Co-op starship bridge panic: every phone is a panel of absurd switches, buttons, and dials, while orders for someone else's panel flash on your screen. Shout commands across the room and survive five sectors before the hull breaches.
- New game: Skull, 3–6 players. Pure bluffing with painted ceramic coasters: stack hidden Roses and a Skull on your mat, bet how many safe coasters you can flip without hitting a Skull, and score two successful challenges to win.
- New game: Liar's Dice, 2–10 players. Roll five secret dice under your leather tavern cup (1s are wild), raise the table bid, or call LIAR! to lift every cup on the big screen.
- Bespoke visual themes (TV stage, phone views, and themed lobby screens) for all 22 remaining default-theme games: Face-Off, Tall Tales, Gallery of Lies, Sketchy Rumours, Bracket Brawl, Crowd Read, Fact or Fib, Blanktastic, Hard Sell, Hire Wire, Letter Forge, Line 'Em Up, Long Shot, Mind Meld, Odd One In, Out of Context, Split Decision, Two Rooms and a Boom (Airlock), Mutiny on the Starling, Orbit Estates, Star Charts, and Two Faces, plus a pixel-arena lobby theme for Tread Carefully.

## 0.19.0

- The light bookshelf look is now the default background for every game, on the TV and on phones. Player and game colours that would be too pale on it are darkened automatically. Games drawn for a dark room (Hexam Night, Glitch Squad, Tread Carefully, Star Charts, Bot Brawl, Hollowmere, Subspace Intercept, Tin Tongue) keep their dark look.

## 0.18.2

- Fixed: long player names were cut off in the phone's top bar.
- Tread Carefully: an Auto-fire button on the phone. Switch it on and your tank keeps firing wherever your turret points, so you only have to drive and aim. Your phone remembers the setting.

## 0.18.1

- Home screen: the book you click stays picked when the mouse moves over other games.
- Games without their own lobby look now use the light bookshelf style of the home screen.

## 0.18.0

- New light home screen: every game is a box on a bookshelf, and the one you pick is shown face-out with its description. Arrow keys or a remote move along the shelves, OK opens a room. Everything fits on one 16:9 screen with no scrolling.

## 0.17.0

- New games: Co-Pilot Adventure (a two-player road-trip story), Road Wavelength and Wiretap, plus a roadtrip mode.
- Codswallop is now a Victorian broadsheet, The Codswallop Gazette, with new sound effects, quips and music.
- Polish, pacing and balance fixes across most games, a Play Again prompt at the end of every game, and buzzing phones on your turn.
- Phones can send feedback from the game.
- Subspace Intercept, Two Faces, Airlock and Blanktastic follow the original games more closely.
- Fixed: Hollowmere and Subspace Intercept crashed at the start after the update.

## 0.16.0

- New game: Tread Carefully, 1–8 players plus computer tanks. A free-for-all pixel tank battle: drive with one thumb, drag to aim and tap to fire with the other. Bouncing shells, mines, breakable crates, rockets, a ricochet laser, homing missiles and five power-ups (each can be switched off). Four modes (Last Tank Standing, Frag Frenzy, Hold the Hill, Bank Shots Only) across six arenas: meadow, ice, lava, teleporters, a dark city and bushes to hide in.

## 0.15.0

- New game: Bot Brawl, 2–8 players. Program four moves, then watch scrapyard robots shove, zap and tumble through a factory. Race for flags or survive the night shift.
- New game: Same Frequency, 3–12 players. Give a clue, find the hidden spot on a shared radio dial, and see who's on your wavelength.
- New game: Press Conference, 4–12 players. Take the podium outside city hall: everyone knows your ridiculous story except you, so field questions and figure it out.
- Subspace Intercept plays faster: everyone writes their 3 clues at once (in three separate boxes), everyone jams a clue from the other crew at once, then crews take turns decoding. A crew needs 3 access codes to win.
- Every game has its own looping music, and the lobby plays the chosen game's music with its own themed lobby screen.
- The TV has separate Music and Sound effects volume sliders.
- The game list on the TV shows 3 bigger cards per row.
- Tutorial narration uses new recorded voices.
- Fixed: Subspace Intercept crashed in the decode phase when the crews had different sizes.

## 0.14.1

- Subspace Intercept is back in the game list with its own setting: two crews on relay station Kestrel, and a jammer from the other crew who swaps one clue for a fake through the Static. New console look, new word list and tutorial, and the announcer now uses the browser's voice.

## 0.14.0

- Tutorials can play a voice clip per step.
- Subspace Intercept (a starship-console word-deduction game) is included but hidden from the game list for now.
- Fixed: Hollowmere crashed at the start of a game.
- New look and sound for eight games: Glitch Squad (CRT terminal), Gobble Gallery, Hexam Night, Hollowmere, Patch Party, Peak Fever, Saltwind and Tin Tongue get reworked visuals, animations, music and effects, plus new narrated tutorial voices. Tutorial audio now starts reliably on the first tap. The 0.13.0 legibility fixes were carried over to the new looks.

## 0.13.0

- Readable from the sofa: every game was played through on a 1080p TV and on phones and fixed where text was cut off, too small or low in contrast. Long lists (Tin Tongue's recap, Hire Wire's shredder, Two Faces' log) are capped so screens fit 16:9 without shrinking, Airlock's intro is two columns, and Blanktastic and Hire Wire lay their answer cards out in one row.
- Player names on light cards (Codswallop, Blanktastic, Sketchy Rumours) are now coloured name tags with dark text. Games can use the same tag: `h('span.pname', { style: { '--pc': p.color } }, p.name)`.
- Waiting chips are dashed instead of faded, so names stay readable.
- The game list scrolls, with bigger cards.
- `tools/audit.js` plays every game with bots and reports cut-off text, low contrast, small text and zoomed screens. GAMES.md has legibility guidelines.
- Gobble Gallery: kids don't need their own phone. Before the game each phone says who's playing on it, so a grown-up can add up to four kids (and play too, or just help). A shared phone takes turns with a "🦊 Leo's turn! Pass the phone" screen so cards stay secret. Every player gets an animal on the phone and the TV, phones have 🔊 buttons that read the cards and choices aloud for kids who can't read yet, and scores, the gallery and awards are per player. The game now fits the 16:9 TV frame.

## 0.12.0

- The TV is always a 16:9 frame, letterboxed into any window, and screens that would overflow are shrunk to fit.

## 0.11.0

- New game: Gobble Gallery, a Thanksgiving drawing game for kids and grown-ups, 2–10 players. Everyone picks one of two picture cards ("🦃 Turkey on roller skates", "🥧 Pie with a smiley face", 109 in all) and draws it on a kid-sized pad with crayons, a paint bucket and an eraser. Each drawing goes up framed on the TV and everyone else taps which card it is from four big buttons marked by colour, shape and emoji; the TV reads the choices out loud for players who can't read yet. Right guesses win 2 pies, artists win a pie for everyone who gets theirs, nobody loses points, and everyone gets an award at the end. Quick (1 round), Normal or Relaxed (2 rounds).
- New game: Mutiny on the Starling, a hidden-role voting game for 5–10 players. Loyal crew and secret mutineers (led by a hidden Ringleader) elect Captain and First Mate pairs, who pass ship's orders in secret. Five Steady orders win it for the crew; six Mutiny orders, or the Ringleader made First Mate late in the game, win it for the mutiny. Mutiny orders unlock Captain powers (scan, background check, field promotion, airlock) and a late veto. Phones have a hold-to-see role button.

## 0.10.0

- Animated "How to play" for every game, from a ▶ How to play button in the lobby (tutorial.json per game).

## 0.9.0

- The game picker and lobby show the well-known game each one plays like, in brackets (`inspiredBy` in game.json).

## 0.8.0

- Lobby screen shows a QR code that opens the join page with the room code filled in.

## 0.7.0

- New game: Bracket Brawl, for 3–12 players. Everyone writes an entry for a silly topic, the entries are seeded into a knockout bracket (house entries fill gaps), and everyone bets on the champion before voting through each match.
- New game: Patch Party, for 3–10 players. Draw two jacket-patch designs and write three mottos, then get dealt other people's art and words and stitch the best patch. Everyone votes for two favourites; the stitcher, artist and motto writer all score. Phones pick designs from a picture grid (the game's own player.js).
- New game: Line 'Em Up, for 1–16 players (late joiners welcome). Put four things in order by year, size, speed, depth and more by tapping them in turn. Points for each one in the right spot, plus bonuses for a perfect line and the fastest perfect line.
- New game: Mind Meld, for 2–16 players (late joiners welcome). A category goes up and everyone writes the answer they think the room will write; every match scores, and small typos and plurals still count.
- New game: Airlock, a hidden-team game for 6–16 players in two real rooms. Everyone gets a secret card (Crew or Swarm, with one Captain and one Mimic; Scanner and Lurker from 8 players, a lone Drifter when the count is odd) and splits between Module A (the TV room) and Module B. On your phone you show your whole card or just your colour to someone in your module, back a chief (anyone backed by more than half the module takes over), and pop up what others show you with a one-tap "show mine back". When the timer runs out the chiefs send people through the airlock. After three rounds the cards flip: if the Mimic ended up with the Captain, the Swarm wins. The TV shows both modules, the chiefs, the round timer and the big reveal; the host picks Quick, Standard or Long rounds.
- New game: Tall Tales, for 2–10 players. Strange-but-true facts with a blank: everyone writes a believable lie, then picks the truth from the list. 34 original facts, house lies fill in for small groups, and round 2 is worth double.
- New game: Letter Forge, for 1–16 players. Everyone gets the same nine letter tiles and types as many words as they can in 75 seconds; tile values add up, and words nobody else found score double. Words are checked against a bundled SCOWL word list.
- New game: Crowd Read, for 2–16 players. Answer a yes-or-no question in secret, then guess how many of the room said yes. Exact guesses score big; the last question is double.
- New game: Out of Context, for 3–12 players. Answer an innocent question, then someone else writes a new question that makes your answer sound ridiculous. The room votes for the best twist.
- New game: Orbit Estates, a property trading board game for 2–8 players on a 32-space ring space station. Roll and fly around the ring, buy lots in seven districts, build domes and Spires, collect rent, ride the shuttle pads, draw Transmission cards and dodge Quarantine. Turning down a lot puts it up for a secret phone auction; on your turn you can mortgage, build or propose a trade (lots plus cash both ways) that the other pilot accepts on their phone. Phones show your cash and deeds at all times. The first player picks a 30, 45, 60 or 90 minute limit (or none); when time runs out everyone finishes the round and the highest net worth wins.
- New game: Hire Wire, for 3–8 players. Everyone makes small talk, Ledger the filing cabinet shreds the answers into word tiles, and then each player answers job-interview questions by tapping together words salvaged from everyone else (plus a few office-supply glue words). The room votes, votes become salary, and a word's original owner earns royalties when it helps win votes. Three interviews, the last pays double; the top salary gets hired.
- Phones: a game's player.js now gets the current view even if it arrived while player.js was still loading (e.g. after a refresh mid-game).
- New game: Codswallop, a bluffing game for 3–12 players. The TV shows a bizarre word, an odd law, a strange fact or an obscure everyday thing (164 real ones, all checked). Everyone writes a convincing fake answer, the truth is shuffled in, and players vote for the real one: points for finding the truth and for every player your lie fools. Six prompts, the last two rounds worth double and triple.
- New game: Saltwind Isles, an island-settling trading game for 2–6 players. Roll for cargo from a random hex archipelago, build bridges, huts and lighthouses from your phone's map, trade with friends or the harbours, dodge the squall, and race to 7 or 10 points. The TV shows the islands, dice and scores; turn timers and stand-ins keep it moving when someone wanders off.
- New game: Hexam Night, for 2–10 players. Wizarding-world trivia (468 original questions about the Harry Potter books and films, mixed difficulty) hosted by Proctor Hollowell, a ghostly exam proctor. Get a question wrong and you go to detention, one of five deadly mini-games (Shifting Stairs, Counter-Curse, Candlelight, the Proctor's Brew, Oral Exam). The fallen keep playing as ghosts, then everyone races for the gate in the Midnight Escape, where ghosts who catch a living player come back to life.
- New game: Split Decision, for 3–12 players. Each player finishes a tempting offer with a catch ("…BUT"), and the room votes deal or no deal. The closer the vote splits 50/50, the more the author scores; voters in the minority get a bravery bonus.
- New game: Gallery of Lies, for 3–10 players. Everyone secretly draws a title, then writes fake museum placards for each other's art, and visitors try to pick the real one. Points for finding the truth and for every visitor your forgery fools.
- New game: Odd One In, for 4–12 players. Everyone answers the same question except one player, who got a different one and has to blend in. Answers go up on the TV, the room talks, then votes.
- New game: Fact or Fib, for 1–16 players (late joiners welcome). Twelve rapid true-or-false statements with speed bonuses and streaks, plus a one-line explanation after each.
- New game: Peak Fever, a push-your-luck dice race for 2–6 players. Roll four dice, pair them into two sums and move your climbers up eleven mountain peaks (2 to 12). Keep rolling to climb higher or make camp to bank it; a roll with no usable pair is an avalanche that sweeps the turn away. Summit and make camp to plant a flag; three flags wins. The TV shows the range at dusk, the dice and the odds that the next roll is safe; the climbing player picks routes and pushes or camps on their phone, and everyone else can shout Push on / Make camp / Avalanche at them.

## 0.6.0

- New game: Sketchy Rumours, a drawing telephone game for 3–12 players. Everyone writes a rumour, notebooks pass round alternating draw and guess, then each owner flips through their notebook on the TV while everyone throws emoji reactions; the most-loved pages win Crowd favourites. Phones get a full drawing pad (14 colours, 3 brush sizes, fill bucket, eraser, undo, clear), an Inspire me button, and anything unfinished is sent automatically when time runs out. The first player picks Quick, Normal or Relaxed timers.
- New game: Long Shot, a guess-and-bet trivia game for 2–12 players. Everyone guesses a number on a phone keypad, the guesses line up on a felt betting board with payout odds, and players bet free chips (and later their own points) on the guess closest without going over. 124 original questions; the final question pays double.
- New game: Blanktastic, a family-friendly fill-in-the-blank card game for 3–10 players. A rotating Judge reads a prompt; everyone else plays the funniest answer card from the hand on their phone (or writes their own, twice a game), and the Judge picks a winner without knowing who played what. 117 prompts and 315 answers, all original; written cards pass a word filter.
- New game: Hollowmere, a mansion inheritance board game for 2–6 players. Everyone secretly backs a few of twelve heirs, rolls two dice to move anyone around the house with a D-pad on their phone, and springs trap cards (chandelier, trapdoor, hungry orchid and more) on whoever is standing in a trap. The heir named in the will wins by walking out the front door; codicil cards rewrite the will, and at midnight the will is read.
- New game: Two Faces, a bluffing game at a masked ball for 2–8 players. Everyone hides two masks on their phone and may claim any mask's power (Patron, Poisoner, Pickpocket, Seer, Bodyguard); rivals challenge or block, and whoever is wrong drops a mask. The TV shows gold, dropped masks and the action log. Last guest with a mask on wins.

## 0.5.0

- New game: Tin Tongue, a team clue game for 4–16 players. The clue-giver's robot voice chip only does one-syllable words; their team guesses out loud while the other team sees the word too and hits BZZT on a slip (−1). Cards score a point per syllable, up to 3. Phones show the word with Got it / Skip, the TV shows the timer, scores and a recap of every turn.

## 0.4.0

- New game: Hard Sell, for 3–10 players. One player is the customer and picks a persona card; everyone else glues two word cards into a product, pitches it out loud, and the customer buys one. Sellers also vote a crowd favourite.

## 0.3.0

- New game: Star Charts, a team word-clue game for 4–16 players. Each team's astronomer sees the secret star map on their phone and gives one-word clues; teammates vote on their phones for which words to chart, and the black hole loses the game.

## 0.2.0

- New game: Glitch Squad, a hidden-Glitch word game with a paper-craft look on the TV and phones.
- Sound: synthesized effects and background music on the host screen, a tick-tock in the last 10 seconds of every countdown, and a mute button.
- The host screen and phones stay awake while a room is open.

## 0.1.0

- First release: room codes, host screen, phone controller with reconnects.
- Games load at runtime from game folders; upload API with an admin token.
- Standard phone views: text, text input, choices, multi-select, slider, drawing pad.
- Sample games: Face-Off (write answers, vote on match-ups) and Quick Poll (template).
- Shares port 7777 with Hohmann's Reach on the VM via `switch-game`.
