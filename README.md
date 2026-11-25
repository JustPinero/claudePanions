# claudePanions

A small companion for Claude Code, made after the built-in `/buddy` pet was retired.

Your companion sits in the status line under the prompt. It crawls along a little track while Claude works, then makes a remark when the turn ends: a different one if something failed, if the turn was interrupted, or if it took a very long time.

```
Glintshell ······🐌____
🐌 Glintshell: No fallacies detected. I checked. Slowly.
```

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
| `/buddy` | Shows your companion's card: name, personality, hatch date and what it has witnessed |
| `/buddy pet` | Pets it |
| `/buddy mute` | Hides it from the status line |
| `/buddy unmute` | Brings it back |
| `/buddy name <new name>` | Renames it |

## Where your companion comes from

On first run the mod looks for the companion the old `/buddy` feature hatched. That record is the `companion` entry in `~/.claude.json`, and the mod reads only its name, personality and hatch date. If there is none, you get Shelby, a default snail.

The companion and its counters are then kept in the mod's own store, so they last between sessions. Nothing is sent anywhere, and remarks are picked from a fixed list, so the mod makes no model calls.

## Roadmap

- More species, each with its own art and voice
- A band above the prompt with a larger animated companion
- Hatching a new companion instead of adopting one
- Remarks written from the companion's personality

## Developing

```
claude --plugin-dir .        # run a session with the mod loaded from this folder
claude plugin validate .     # check the manifest and hooks module
claude plugin test .         # run tests/*.test.ts
```

The mod is one hooks module, `hooks/register.ts`. The plugin API it uses is early access and can change between Claude Code releases.
