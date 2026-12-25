# Andaaz Se

**Learn to cook your mom's food, from your mom.**

## Updates

- **Update 2:** Backend running with all APIs.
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
| Frontend | Done |
| Backend: calls, scanning, voice | Code done, tested against a stand-in |
| Real Sarvam key, agent and phone number | Next |

Without a Sarvam key the app runs on sample recipes: nobody is called, the play buttons are silent, and the microphone stays off.

## Sarvam products

| Product | Job |
|---|---|
| Voice Agents | Call Mom and ask the follow-up questions |
| Document AI | Read handwritten recipe pages |
| Sarvam 105B | Turn her words into a recipe and find the gaps |
| Prism | Double-check every amount against her words, and tell questions from kitchen chatter |
| Saaras | Listen to you while you cook, and find each quote in her recording |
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

These work without a key:

- **Skip setup:** tap "I already have an account", then use any 10-digit number and any 6-digit code. Sample recipes load.
- **Try the key moment:** open Kadhi, tap "Cook anyway", go to step 4 and tap "Kitna namak?"
- **See what happens when things go wrong:** Mummy → Settings → Preview states.

### With real calls and scans

1. Copy `.env.example` to `.env.local` and add your Sarvam key. Scanning, reading aloud and the microphone now work.
2. Create the voice agent with [agent/README.md](agent/README.md) and add its ids. Calls now work in the browser.
3. Add a phone number for the agent, and list who it may ring in `CALL_PHONES`. Now her phone rings.
4. Run `npm run check` to see what's still missing. It never calls anyone.

To put it online, use a host that keeps the server running, because it finishes calls in the background. Set `DATABASE_URL` to a Postgres database and `APP_URL` to the https address. The microphone only works on https or localhost.

### Tests

```bash
npm test
```

This runs the whole backend against a stand-in for Sarvam. It needs no key and calls nobody.

## Inside the code

Built with Next.js, React and TypeScript.

| Where | What |
|---|---|
| `app/` | One folder per page |
| `components/ui.tsx` | Reusable components |
| `app/tokens.css`, `app/components.css` | Colours, type and styles from the design system |
| `lib/server/engine.ts` | Turns her words into a recipe, and throws away anything she didn't say |
| `lib/server/calls.ts` | Runs calls from ringing to written down |
| `lib/server/sarvam.ts` | Every request to Sarvam |
| `app/api/` | The backend's addresses |
| `agent/README.md` | How to set up the voice agent |
| `lib/sample.ts` | Sample content, used when there is no key |
| `lib/store.ts` | App data in the browser, kept in step with the server |

---

Made for the Sarvam AI hackathon, in the *Learn a New Skill* track.
