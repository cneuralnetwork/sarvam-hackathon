# Andaaz Se

**Learn to cook your mom's food, from your mom.**

## Updates

- **Update 1:** Planning, design and frontend code are done. Next: work on the backend.

---

## The problem

Ask your mom for a recipe and you get "namak? andaaz se daal do." *Thoda sa. Jab tak ho jaye.* She knows exactly what she means. You don't, and most of it was never written down.

## What I'm building

Andaaz Se captures a recipe the way she tells it, finds the vague parts, asks her only about those, and then coaches you while you cook.

There are two ways to start:

1. **Mummy Se Pucho:** a voice agent calls her. She tells the recipe her way, and it asks back: "Thoda matlab? Chai wala chammach ya bada?"
2. **Purani Diary:** you photograph her old recipe notebook. The app reads it, marks what's missing or faded, and calls her with only those questions.

Both lead to **Cook Mode**: hands-free steps in her own voice, if she agrees to it. Ask something she never covered and the app says *"Yeh toh poochna padega"*, calls her, and saves the answer.

### Three rules

- **It never makes up her answer.** Every amount links to her words or a notebook page. If there's no source, it asks.
- **It learns her units.** "Ek katori" means *her* katori.
- **It asks for cues, not just numbers.** "Jab tel alag ho jaye" is often the real instruction.

## Where it stands

| Part | Status |
|---|---|
| Plan | Done, see [PLAN.md](PLAN.md) |
| Design system | Done |
| Frontend | Done, with sample data |
| Backend: calls, scanning, voice | Next |

For now, nobody is really called. Calls, scans and answers are samples saved in your browser, the play buttons are silent, and the microphone stays off.

## Planned Sarvam products

| Product | Job |
|---|---|
| Voice Agents | Call Mom and ask the follow-up questions |
| Document AI | Read handwritten recipe pages |
| Sarvam 105B | Turn her words into a recipe and find the gaps |
| Saaras | Listen to you while you cook |
| Voice Cloning | Read the steps in her voice, with her permission |
| Bulbul | The app's own voice |

[PLAN.md](PLAN.md) has the full list and the architecture.

## Run it

You need a recent version of [Node.js](https://nodejs.org).

```bash
npm install
npm run dev
```

Open http://localhost:3000. It's designed for a phone-sized screen.

- **Skip setup:** tap "I already have an account", then use any 10-digit number and any 6-digit code. Sample recipes load.
- **Try the key moment:** open Kadhi, tap "Cook anyway", go to step 4 and tap "Kitna namak?"
- **See what happens when things go wrong:** Mummy → Settings → Preview states.

## Inside the code

Built with Next.js, React and TypeScript.

| Where | What |
|---|---|
| `app/` | One folder per page |
| `components/ui.tsx` | Reusable components |
| `app/tokens.css`, `app/components.css` | Colours, type and styles from the design system |
| `lib/sample.ts` | Sample content, which the backend will replace |
| `lib/store.ts` | App data, kept in the browser for now |

---

Made for the Sarvam AI hackathon, in the *Learn a New Skill* track.
