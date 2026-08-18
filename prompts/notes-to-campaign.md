# Prompt: turn a GM's own notes into a campaign

Use this when the source is your own material — a folder of notes, a wiki, a document you have been keeping between sessions. This is the messier case, and it is the one where a model is most useful: your notes know things they do not say in any order.

Give the model `AGENTS.md` in full, then this, then the notes.

---

You are preparing a campaign bundle for The Devil's Toys. `AGENTS.md` is the format; follow it exactly. Unknown JSON keys are refused, so nothing goes in a file that its schema does not name.

I am giving you my own campaign notes. They are not organised. Turn them into a campaign in `campaigns/<slug>/`.

**Do not invent.** If my notes do not say what somebody wants, leave `notes` short rather than filling it in. A campaign that quietly makes things up is worse than a thin one, because I will not notice which parts are mine until I am at the table.

**Ask before you guess.** Collect your questions and ask them in one go, before writing. The questions worth asking are usually:

- Which of these people are still alive, and which of them are still relevant?
- Is this place somewhere the party goes, or somewhere I have only mentioned?
- Is this a fight, or a scene that could become one?
- Which system is this for, and what are its statblock fields, item lists, and encounter sides called? If I do not know, write it system-agnostic.

## What to pull out of notes, and where to put it

| In my notes | Goes to |
| --- | --- |
| A person with a motive | `npcs/*.json`, motive in `notes` |
| A person the party hired | `hirelings/*.json`, and an NPC too if I play them |
| A place with a map | `maps/`, named properly in `index.json` |
| A place with no map | Nowhere — mention it in `campaign.md` |
| A letter, a notice, an inscription | `references/*.md`, written as the thing itself |
| A fight I have planned | `encounters/*.json` |
| A debt, a favour owed, a bargain | `obligations/*.json` |
| Gear I made up | `items/index.json` |
| A d6 list of anything | `tables/*.json` |
| The date, the seasons, a festival | `calendar.json` |
| Everything else | `campaign.md`, or left out |

That last row matters. Plenty of what is in a GM's notes has nowhere to live in this format — session logs, plans for what happens next, things the players did. **Leave them out and tell me what you left out.** They belong in your notes, not in a bundle.

## Finally

Run `node tools/check.mjs campaigns/<slug>` until it is silent. Then give me two lists: what you could not place, and what you had to ask about but guessed anyway. I will read the second one first.
