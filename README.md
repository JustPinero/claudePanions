# claudePanions

Pals for Claude Code: small creatures that live above your prompt and keep you company while Claude works.

Claude Code once shipped a little terminal pet. It was retired, and it was missed, so claudePanions is a new project in that spirit. It is built from scratch as a Claude Code mod, with its own species, its own art and its own ideas: a roster you collect, two pals out at once, and things for them to do.

```
                  │   /\_/\                  │  @..@  ♫ ko-KEE!     │
🐈 Semicolon & 🐸 Kiko │  ( ^.^ )                 │ (-<>-)               │
                  │   > ^ <~                 │( >__< )              │
Kiko: Ko-KEE! That one landed.
```

## What they do

Your pal lives in a band above the prompt. While Claude works, your pals perform the action you set. After each turn one of them remarks on how it went, they chase a ball for about a minute, and then they fall asleep so the band goes still.

| Action | Alone | With a friend |
| --- | --- | --- |
| `pace` | Walks back and forth (the default) | Each paces their own half |
| `race` | Runs laps and counts them | Race in two lanes, with a running score |
| `sing` | Sings their own song | Trade lines as a duet |
| `dance` | Sways and turns | Dance in step, mirrored |
| `shuffle` | Race, sing or dance, a different one each turn | The same, together |

Pals only draw and react. They never change a prompt, a tool call or a result, and they give the band up to Claude Code's own surveys.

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

Each has its own colour, speed and voice, blinks or wiggles as it moves, and closes its eyes to sleep. The art is three rows tall. Where the band is too short for that (two racing lanes need six rows) or the terminal too narrow, each pal is drawn in a single row instead.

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
| `/pal` | The first time, hatches your pal. After that, shows your pal's card: name, personality, hatch date and what they have witnessed |
| `/pal pet` | Pets everyone who is out |
| `/pal list` | Lists every species and which ones you have hatched |
| `/pal hatch` | Hatches a new species picked by chance from those you do not have yet |
| `/pal choose <species>` | Makes a species of your choice your pal, hatching it if needed |
| `/pal friend <species>` | Brings a second pal out alongside the first |
| `/pal friend none` | Sends the friend home |
| `/pal action pace\|race\|sing\|dance\|shuffle` | Sets what they do while Claude works |
| `/pal place above` | Plays in the band above the prompt (the default) |
| `/pal place below` | Sits in the status line below the prompt instead |
| `/pal name <new name>` | Renames your pal |
| `/pal mute` / `/pal unmute` | Hides them, or brings them back |

Everyone you hatch stays in your roster with their own name, so choosing another never loses one. Choosing your current friend as your pal swaps the two.

Below the prompt there is one line and no field, so a pal placed there crawls along a track while Claude works and the actions are not shown.

## Your first pal

Until you have one, an egg waits above the prompt. Type `/pal` and it hatches: a species picked for you by chance. After that, `/pal hatch` draws another at random and `/pal choose` lets you pick.

Your roster, settings and counters are kept in the mod's own store, so they last between sessions. The mod reads no other files and sends nothing anywhere, and remarks are picked from fixed lists, so it makes no model calls.

## Roadmap

- Art that faces the way a pal is walking
- More actions: hide and seek, naps, fetch between two pals
- Remarks written from each pal's personality
- Rarity and traits at hatching

## Developing

```
claude --plugin-dir .        # run a session with the mod loaded from this folder
claude plugin validate .     # check the manifest and hooks module
claude plugin test .         # run tests/*.test.tsx
```

| File | Holds |
| --- | --- |
| `hooks/register.tsx` | The hooks, the `/pal` command and the band's drawing |
| `hooks/sim.ts` | The play field: how each action moves the pals, one tick at a time |
| `hooks/species.ts` | The species, their art and their lines |
| `types/index.d.ts` | The state the band draws from |

The plugin API this uses is early access and can change between Claude Code releases.
