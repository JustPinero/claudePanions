# claudePanions

Pals for Claude Code: small creatures that live above your prompt and keep you company while Claude works.

Claude Code once shipped a little terminal pet. It was retired, and it was missed, so claudePanions is a new project in that spirit. It is built from scratch as a Claude Code mod, with its own species, its own art and its own ideas: a roster you collect, two pals out at once, and things for them to do.

![Pals pacing, racing, singing, fetching, hiding and growing up](docs/demo.gif)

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
| droopy | Nobody has petted them in three days | A sad face, and the odd sigh after a turn |

`/pal pet` lifts a droopy pal at once.

### They grow

Everyone out earns experience: 5 for each turn, 1 for each tool call in it, and 10 for a pet (1 if petted again within the hour). Experience makes levels, and levels bring things to wear, drawn in a row above the pal.

| Level | Experience | Reward |
| --- | --- | --- |
| 3 | 100 | A bow `>8<` |
| 5 | 400 | A hat `_n_` |
| 8 | 1,225 | A crown `\W/` |
| 10 | 2,025 | The elder form: a bigger drawing of the same pal |

### Some are shiny

One hatch in twenty is shiny: drawn in a colour of its own, with a sparkle, and marked ✦ on its card and in the list.

### Sounds and a home

`/pal sound on` gives each species a short chirp when a turn ends. Sounds are off until you ask, and need macOS. `/pal home` opens a pane beside the chat where everyone you have hatched wanders about, with their level and mood.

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

Each has its own colour, speed and voice, blinks or wiggles as it moves, and closes its eyes to sleep. The art is three rows tall, with a fourth above it once a pal has something to wear. Where the band is too short for that (two racing lanes need six rows) or the terminal too narrow, each pal is drawn in a single row instead.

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
| `/pal sound on` / `/pal sound off` | Turns the end-of-turn chirp on or off |
| `/pal mute` / `/pal unmute` | Hides them, or brings them back |

Everyone you hatch stays in your roster with their own name, so choosing another never loses one. Choosing your current friend as your pal swaps the two.

Below the prompt there is one line and no field, so a pal placed there crawls along a track while Claude works and the actions are not shown.

## Your first pal

Until you have one, an egg waits above the prompt. Type `/pal` and it hatches: a species picked for you by chance. After that, `/pal hatch` draws another at random and `/pal choose` lets you pick.

Your roster, settings and counters are kept in the mod's own store, so they last between sessions. The mod reads no files but its own sounds and sends nothing anywhere, and remarks are picked from fixed lists, so it makes no model calls.

## Roadmap

- Art that faces the way a pal is walking
- Remarks written from each pal's personality
- Traits at hatching, beyond shiny
- Things for the pals in the home pane to do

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
| `hooks/sim.ts` | The play field: how each action moves the pals, one tick at a time |
| `hooks/species.ts` | The species, their art (young, sad and elder) and their lines |
| `sounds/` | One chirp per species, written by `scripts/make-sounds.py` |
| `scripts/` | The sound maker, and the two scripts that draw `docs/demo.gif` |
| `types/index.d.ts` | The state the band and the pane draw from |

To redraw the picture at the top (needs `bun` and Python with Pillow, on macOS):

```
bun scripts/demo.ts | python3 scripts/demo-gif.py docs/demo.gif
```

The plugin API this uses is early access and can change between Claude Code releases.

## License

MIT. See [LICENSE](LICENSE).
