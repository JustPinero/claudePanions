# claudePanions

Pals for Claude Code: small creatures that live above your prompt and keep you company while Claude works.

Claude Code once shipped a little terminal pet. It was retired, and it was missed, so claudePanions is a new project in that spirit. It is built from scratch as a Claude Code mod, with its own species, its own art and its own ideas: a roster you collect, two pals out at once, and things for them to do.

![Pals pacing, racing, singing, fetching, hiding, bringing back a keepsake, being visited and growing up](docs/demo.gif)

The picture is drawn by `scripts/demo.ts` from the mod's own simulation and art. It is not a recording of a terminal, where the pals also have their emoji and their own colours.

## What they do

Your pal lives in a band above the prompt. While Claude works, your pals perform the action you set. After each turn one of them remarks on how it went, they chase a ball for about a minute, and then they fall asleep so the band goes still.

| Action | Alone | With a friend |
| --- | --- | --- |
| `pace` | Walks back and forth (the default) | Each paces their own half |
| `race` | Runs laps and counts them | Race in two lanes, with a running score |
| `sing` | Sings their own song | Trade lines as a duet, then sing one together |
| `dance` | Sways and turns | Dance in step, mirrored |
| `fetch` | Runs to the ball, carries it home, and it is thrown again | Each fetches their own |
| `nap` | Sleeps through the turn | Both do |
| `hide` | Plays peekaboo behind a bush | Hide and seek: one counts and looks, then they swap |
| `shuffle` | Race, sing, dance, fetch or hide, a different one each turn | The same, together |

Pals only draw and react. They never change a prompt, a tool call or a result, and they give the band up to Claude Code's own surveys.

### They watch Claude work

A pal reacts to each tool call beside the field: it peeks when a file is read, scribbles at an edit, sniffs along with a search, ducks when a command fails, and cheers when tests pass. Reactions are spaced out so a burst of calls does not flicker, but a failure or a passing test run always shows.

### They have moods

| Mood | When | What changes |
| --- | --- | --- |
| happy | Petted in the last hour, or five clean turns in a row | A heart now and then |
| content | Otherwise | |
| droopy | Nobody has petted them in three days, or the project's tests last failed | A sad face, and the odd sigh after a turn |

`/pal pet` lifts a droopy pal at once, for an hour.

A pal takes its project to heart. When a test run fails, the pals of that project droop until a test run passes, and the run that turns things green again gets a cheer and a keepsake. Other projects' pals are not troubled by it. A test run is a shell command with a runner in it, such as `npm test`, `pytest` or `cargo test`.

### They bring things back

Now and then a pal brings something back from a session and puts it on the shelf, which shows on the card, in the home pane and with `/pal shelf`.

| Keepsake | Comes from |
| --- | --- |
| 🐛 a bug in a jar | Tests going green after failing |
| 🎀 a ribbon | A pull request merged with `gh pr merge` |
| ⭐ a star | A level reached |
| 🪶 a feather | Five clean turns in a row |
| 🪨 a smooth pebble | A long turn waited out, one time in three |
| 🍃 a leaf | A stroll or a visit, one time in four |

### They can speak for themselves

After a turn a pal remarks on how it went, from a list of lines written for its species. `/pal voice on` has the pal write its own instead, in character with its personality, trait and mood. That is one small model call a turn, on your own usage, so it is off until you ask. The pal's own line shows first and is replaced when the written one arrives.

### They let you focus

`/pal focus 25` sends everyone to nap for 25 minutes: no remarks, reactions, sounds or visits, and the band stays still. `1h` and `1h30m` work too, up to eight hours. When the time is up they stretch and come back, and `/pal focus off` ends it early. Turns still count while they sleep.

### They grow

Everyone out earns experience: 5 for each turn, 1 for each tool call in it, and 10 for a pet (1 if petted again within the hour). Experience makes levels, and levels bring things to wear, drawn in a row above the pal.

| Level | Experience | Reward |
| --- | --- | --- |
| 3 | 100 | A bow `>8<` |
| 5 | 400 | A hat `_n_` |
| 8 | 1,225 | A crown `\W/` |
| 10 | 2,025 | The elder form: a bigger drawing of the same pal |

### Each has a nature

Every pal hatches with one trait, shown on its card, and keeps it for life.

| Trait | What it changes |
| --- | --- |
| chatty | What it says stays up twice as long |
| playful | Plays twice as long after a turn |
| sleepy | Nods off in half the time |
| lucky | Finds pebbles and leaves about twice as often |
| shy | Keeps its remarks to every other turn |

### Some are shiny

One hatch in twenty is shiny: drawn in a colour of its own, with a sparkle, and marked ✦ on its card and in the list.

### They drop by

Between turns the band is asleep. Now and then a pal starts itself up: someone from your roster who is not out walks on, says hello and leaves, or, if nobody else has hatched yet, your pal wakes for a stroll.

| Setting | How often |
| --- | --- |
| `/pal visits rare` | Every 15 to 30 minutes (the default) |
| `/pal visits often` | Every 4 to 8 minutes |
| `/pal visits off` | Never |

`/pal visit` calls one now. Nobody visits while Claude is working, while the pals are muted, or below the prompt.

### They know where they live

By default your pals come out in every project. You can change that for one project or for all of them, and give a project a pal of its own.

| Command | What it does |
| --- | --- |
| `/pal here off` / `/pal here on` | Keeps pals out of the project you are in, or lets them back |
| `/pal scope chosen` | Pals come out only in projects turned on with `/pal here on` |
| `/pal scope all` | Pals come out everywhere not turned off (the default) |
| `/pal here <species>` | Gives this project its own pal, hatching it if needed |
| `/pal here shared` | Returns this project to the pal the others use |

A project is the folder the session was started in. Where pals stay away nothing is drawn, said or played, and nobody earns experience. In a project with its own pal, `/pal choose` changes that project's pal and leaves the shared one alone.

`/pal setup` does all of this as a conversation: Claude asks where pals should come out, whether this project gets its own, how often they visit and what they sound like, and then applies your answers through a tool the mod provides (`configure`).

### Sounds and a home

`/pal sound on` gives each species a short sound when a turn ends and when someone drops by. Sounds are off until you ask, and need macOS.

There are two packs. `/pal sound pack synth` (the default) is a chirp per species, made by `scripts/make-sounds.py`. `/pal sound pack real` uses recordings of real animals where the mod has one, which so far is the cat and the owl; everyone else keeps their chirp. Every recording is in the public domain or under CC0, and `sounds/real/CREDITS.md` names each source.

`/pal home` opens a pane beside the chat where everyone you have hatched spends their time, with their level and mood. While the pals are awake they take turns wandering, napping, watching a butterfly and playing with whatever is on the shelf. Each pal's trait sets its round: a sleepy one naps more and a playful one plays more.

## Species

```
  __  o o     /\_/\      __          @..@
 /@ \_|/     ( o.o )   <(o )___     (----)
 \__/___)     > ^ <     ( ._> /    ( >__< )
   snail        cat       duck       coqui

 ,___,     (\/) (\/)    .---.       _T_
 (o,o)       \o_o/     ( o o )     [o_o]
 (")")      _/|||\_     VvVvV      d|_|b
   owl        crab       ghost      robot

 /)___(\
( o . o )
  \_U_/
    dog
```

| Species | Default name | Sings |
| --- | --- | --- |
| snail | Shelby | la la~ |
| cat | Semicolon | meow~ |
| duck | Quackson | quack! |
| coqui | Kiko | ko-KEE! |
| owl | Professor Hoot | hoo hoo |
| crab | Pinchy | clack! |
| ghost | Segfault | ooOOoo |
| robot | Bleep | beep! |
| dog | Biscuit | awoo~ |

Each has its own colour, speed and voice, blinks or wiggles as it moves, and closes its eyes to sleep. The two drawn in profile, the snail and the duck, turn to face the way they are heading. The art is three rows tall, with a fourth above it once a pal has something to wear. Where the band is too short for that (two racing lanes need six rows) or the terminal too narrow, each pal is drawn in a single row instead.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install claudepanions --marketplace JustPinero/claudePanions
```

Answer `y` to add the marketplace, then pick a scope. From a shell, the same thing is:

```
claude plugin install claudepanions --marketplace JustPinero/claudePanions
```

## Commands

| Command | What it does |
| --- | --- |
| `/pal` | The first time, hatches your pal. After that, shows your pal's card: name, level, mood, hatch date and what they have witnessed |
| `/pal home` | Opens a pane with everyone you have hatched |
| `/pal shelf` | Lists the keepsakes your pals have brought back, and what the rest come from |
| `/pal focus <minutes>` / `/pal focus off` | Sends everyone to nap in silence for a while, or wakes them |
| `/pal voice on` / `/pal voice off` | Has pals write their remarks in character (a small model call each turn), or go back to their own lines |
| `/pal pet` | Pets everyone who is out |
| `/pal list` | Lists every species and which ones you have hatched |
| `/pal hatch` | Hatches a new species picked by chance from those you do not have yet |
| `/pal choose <species>` | Makes a species of your choice your pal, hatching it if needed |
| `/pal friend <species>` | Brings a second pal out alongside the first |
| `/pal friend none` | Sends the friend home |
| `/pal action pace\|race\|sing\|dance\|fetch\|nap\|hide\|shuffle` | Sets what they do while Claude works |
| `/pal place above` | Plays in the band above the prompt (the default) |
| `/pal place below` | Sits in the status line below the prompt instead |
| `/pal name <new name>` | Renames your pal |
| `/pal sound on` / `/pal sound off` | Turns sounds on or off |
| `/pal sound pack real\|synth` | Recorded animal voices where there is one, or the made chirps |
| `/pal visits off\|rare\|often` | How often someone wakes up or drops by between turns |
| `/pal visit` | Calls a visit now |
| `/pal here on\|off` | Lets pals into the project you are in, or keeps them out |
| `/pal here <species>` / `/pal here shared` | Gives this project a pal of its own, or returns it to the shared one |
| `/pal scope all\|chosen` | Pals in every project, or only in the ones turned on |
| `/pal setup` | Has Claude ask you about all of the above and set it up |
| `/pal mute` / `/pal unmute` | Hides them, or brings them back |

Everyone you hatch stays in your roster with their own name, so choosing another never loses one. Choosing your current friend as your pal swaps the two.

Below the prompt there is one line and no field, so a pal placed there crawls along a track while Claude works and the actions are not shown.

## Your first pal

Until you have one, an egg waits above the prompt. Type `/pal` and it hatches: a species picked for you by chance. After that, `/pal hatch` draws another at random and `/pal choose` lets you pick.

## Privacy

Your roster, settings and counters are kept in the mod's own store on your computer, so they last between sessions. Alongside them it keeps the folder paths of projects you have given a setting or whose tests last failed. The mod reads no files but its own sounds, and has no server of its own to send anything to.

It looks at the name of each tool Claude calls and, for shell commands, at the command, to pick a reaction and to notice test runs and merges. None of that is stored or sent.

By default it makes no model calls. Two things you can ask for do, through your own Claude Code session:

- `/pal setup` starts an ordinary turn in which Claude asks you its questions.
- `/pal voice on` makes one small call after each turn. It is sent the pal's name, species, personality, trait and mood, how many tools the turn used and whether it went well, badly, slowly or was stopped. It is sent nothing from your conversation or your files.

## Roadmap

- Recorded voices for the dog, the duck and the coqui (public-domain or CC0 recordings wanted)

## Developing

```
claude --plugin-dir .        # run a session with the mod loaded from this folder
claude plugin validate .     # check the manifest and hooks module
claude plugin test .         # run the tests in tests/
```

| File | Holds |
| --- | --- |
| `hooks/register.tsx` | The hooks, the `/pal` command, and the drawing of the band and the home pane |
| `hooks/grow.ts` | Levels, moods, shinies and reactions: the rules, with no engine in them |
| `hooks/home.ts` | Where pals come out, visits and sound packs: the rules, with no engine in them |
| `hooks/keeps.ts` | Keepsakes, what counts as a test run, and focus times: the rules, with no engine in them |
| `hooks/voice.ts` | What a pal is asked when it writes its own remark, and how the reply is trimmed |
| `hooks/sim.ts` | The play field: how each action moves the pals, one tick at a time |
| `hooks/species.ts` | The species, their art (young, sad and elder) and their lines |
| `sounds/` | One chirp per species, written by `scripts/make-sounds.py`; `sounds/real/` holds the recorded voices and their credits |
| `scripts/` | The sound maker, the icon maker, and the two scripts that draw `docs/demo.gif` |
| `types/index.d.ts` | The state the band and the pane draw from |

To redraw the picture at the top (needs `bun` and Python with Pillow, on macOS):

```
bun scripts/demo.ts | python3 scripts/demo-gif.py docs/demo.gif
```

The plugin API this uses is early access and can change between Claude Code releases.

## Changes

See [CHANGELOG.md](CHANGELOG.md).

## License

MIT. See [LICENSE](LICENSE).
