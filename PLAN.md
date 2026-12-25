# Andaaz Se: build plan

**Learn to cook your mom's food, from your mom, even when she's asleep.**

Track: Learn a New Skill. Sarvam facts checked against docs.sarvam.ai on 25 Dec 2026.

## The product

Family recipes are full of "andaaz se", "thoda sa" and "jab tak ho jaye". Andaaz Se captures a recipe, finds what's vague, asks Mom only about that, then coaches you while you cook.

There are two ways in and one recipe engine behind both:

| Mode | How it starts | What happens |
|---|---|---|
| **1. Mummy Se Pucho** | You enter a dish and Mom's number | An agent calls her. She tells the recipe her way, and it asks back: "Thoda matlab? Chai wala chammach ya bada?" |
| **2. Purani Diary** | You photograph an old recipe notebook | It reads the page, marks what's missing or unreadable, then calls her with only those questions |

**A friendly agent calls, Mom teaches.** Sarvam's Voice Agent phones her in a ready-made voice. Both modes end in **Cook Mode**: hands-free coaching in *her* voice, taken from the calls. If you ask something she never covered, it says "yeh toh poochna padega" and calls her.

### Three rules that make it different

1. **It never makes up Mom's answer.** Every amount, time and cue links to her words or a notebook line. No source means it asks her.
2. **It learns her units.** "Ek katori" means *her* katori. It asks once ("kitne chammach aate hain?") and saves the answer for every recipe.
3. **It asks for cues as well as numbers.** Colour, smell, sound and texture are often the real instruction: "jab tel alag ho jaye".

## User flows

### Mode 1: Mummy Se Pucho
1. Enter the dish, Mom's name, number and language. Confirm that she has agreed to be called.
2. The agent calls in a warm ready-made voice, says it's an AI calling for you, and asks if now is a good time and if recording is okay.
3. She talks freely. The agent doesn't interrupt her story.
4. It asks back, one question at a time, about the vague parts. Maximum 6 questions, most important first.
5. It reads back the key amounts so she can correct them.
6. The recipe appears in the app, with her quote behind every fact.

### Mode 2: Purani Diary
1. Upload up to 5 photos and pick the language.
2. See the original page beside the extracted recipe. Low-confidence words are highlighted, and you can fix them.
3. Gaps show as "Mummy se poochna hai" cards.
4. Tap **Call Mummy**. The agent asks only those questions.
5. Her answers fill the gaps. If she contradicts the notebook, keep both and show her latest answer first.

### Cook Mode
1. Pick a recipe and servings. The phone stands in the kitchen with large text.
2. It speaks one step at a time in her voice (see "Mom's voice").
3. Say "next", "repeat", "timer lagao" or ask anything: "kitna namak?"
4. **Known:** it answers from her facts. **Unknown:** it offers to call her.
5. Her new answer is saved and spoken, so nobody needs to ask again.
6. Afterwards, leave a voice note such as "next time less mirch". It's saved as *your* note, never as hers.

## Mom's voice

| Moment | Voice | Where it comes from |
|---|---|---|
| Calling Mom | A ready-made Sarvam voice | Picked from the Voice Agents catalog |
| Cook Mode, when she said the answer herself | **Hers**, the real recording | The matching clip cut from her call |
| Cook Mode, for everything else | **Hers**, cloned | The clearest 10–15 seconds of her speech from the call |
| Mom hasn't agreed to cloning | App voice (Bulbul), plus her real clips if she agreed to recording | n/a |

**Getting her voice from the call:** Sarvam records every call with Mom and the agent on separate channels. After the call, download the recording, take her channel, pick the clearest stretch where only she is speaking, create the clone, and let you preview it.

**Quality catch:** normal phone audio is 8 kHz, and Sarvam's docs warn that it makes poor clones. A browser call should carry better audio. So make the first call a **browser call**, and use phone calls for later questions. If the clone still sounds wrong, ask her for one clean voice note.

**Safety:** the agent never asks for money, codes or personal details, and calls from one number she has saved.

## Architecture

```mermaid
flowchart TD
  A[Mode 1: call Mom] --> T[Transcript]
  B[Mode 2: scan notebook] --> D[Document AI text]
  T --> E[Recipe engine: Sarvam 105B]
  D --> E
  E --> F[(Facts with sources)]
  F --> G{Gaps?}
  G -- yes --> C[Voice Agent calls Mom]
  C --> T
  G -- no --> K[Cook Mode]
  K -- unknown question --> C
```

**Stack:** one TypeScript app.
- **Next.js on Render**, with a small WebSocket server. Cook Mode needs a long-lived audio connection, and the API key must stay on the server.
- **Supabase** for Postgres with pgvector, private file storage and live screen updates.

### Which Sarvam product does what

| Product | Job |
|---|---|
| **Voice Agents** (managed) | Calls Mom in both modes and for Cook Mode questions |
| **Saaras v4** | Listens to you in Cook Mode (realtime); re-transcribes call recordings with timestamps (batch) to cut her clips |
| **Sarvam 105B** | Turns messy speech or notes into structured facts; finds and ranks gaps |
| **Sarvam 105B Conversations** | Gives short Cook Mode replies using only retrieved facts |
| **Document AI Parse** | Reads notebook photos with `content_type: handwritten` |
| **Decisions API (`sarvam-prism`)** | Decides "is this answered by Mom's facts?" with a probability |
| **EmbeddingGemma 2** (served by Sarvam) | Finds the right fact for a spoken question |
| **Voice Cloning** | Mom's voice in Cook Mode |
| **Bulbul v4 Flash** | Speaks app messages, and is the fallback if cloning fails or isn't allowed |
| **Translate** | Lets a cousin cook from it in another language |
| **Dictate** | Cleans up your after-cooking voice note |
| **Dubbing** | Produces the demo video in a second language |

## The recipe engine

**Tables**
- `people`: role (you or Mom), name, phone, language, call consent, recording consent, voice consent, `voice_id`
- `recipes`: dish, person, servings, status
- `steps`: order, instruction
- `facts`: recipe, step, type (amount, time, heat, cue, order, substitute), value, original quote, audio clip start and end, source, status, embedding
- `sources`: call or page, file, transcript or parsed text
- `questions`: recipe, step, text, priority, status, answer fact
- `units`: person, her unit, equivalent (for example, "katori" = 10 tbsp)
- `calls`: attempt ID, purpose, status, processed-at

**Fact status:** `confirmed`, `vague`, `missing`, `unreadable`, `conflict`

**Gap priority**
1. Would ruin or make the dish unsafe: salt, chilli, doneness, main quantities
2. Would stall the cook: heat, time, order, "how do I know it's done?"
3. Nice to know: substitutes, brand, the story behind it

**Pipeline:** text → 105B returns JSON → validate against a schema → reject any fact whose quote isn't in the source → rank gaps → save. If validation fails, retry once, then show it for manual review.

**Answer check in Cook Mode:** embed the question → fetch the top 5 facts → Decisions API scores whether they answer it → above the threshold, answer from those facts; below it, offer to call Mom. Tune the threshold on the test set.

## The call agent

Use one agent with three purposes, passed as a variable: `capture`, `fill_gaps`, `live_question`.

**Variables in:** `purpose`, `mom_name`, `child_name`, `dish`, `questions`, `known_units`, `call_id`

**Prompt rules**
- Say you're an AI, who asked you to call, and ask permission to record.
- Let her finish before asking anything.
- Ask one short question at a time, in her language, with easy choices: "chai ka chammach ya bada?"
- Never suggest an amount as fact. If she says "bas andaaz se", ask for a cue, then move on.
- Read back key amounts. Stop when she's busy or tired.

**Tools**
- `get_missing_questions`: before goodbye, checks the transcript so far with our engine and gets back up to 3 remaining gaps. If it times out, the agent finishes normally.
- `save_answer`: sends an answer immediately. This is what updates the screen live.

**How a call runs:** our app starts the call and passes the variables. When it ends, Sarvam's webhook tells us. We fetch the transcript and recording, then run the engine. Webhooks can repeat, so process each attempt once.

## Calling routes

Both routes use the same agent.

1. **Browser call (build this first):** Mom opens a link and talks, using the Voice Agents Web SDK. It needs no phone number.
2. **Phone call:** `POST /v1/orgs/{org}/workspaces/{ws}/outbounds` rings her immediately. Renting a number from Sarvam needs **KYC approval**, and the docs don't say how long that takes, so submit it now. Twilio, Exotel or Plivo can be connected as a backup.

## Build order

Each milestone ends in something you can show.

| # | Build | Done when |
|---|---|---|
| **0. Prove it** | Sarvam key and credits, KYC submitted, one test each of the agent, handwriting and cloning | Each works on *your* mom's voice and handwriting |
| **1. Engine** | Database, extraction, gap finder, test recipes | A pasted transcript becomes a recipe with the right gaps |
| **2. Mode 1** | Voice Agent, browser call, webhook, clone from her audio, recipe page | Mom talks, and a sourced recipe plays back in her voice |
| **3. Mode 2** | Upload, Parse, review screen, call for gaps | A notebook photo leads to a call and a finished recipe |
| **4. Cook Mode** | Realtime listening, answer check, her real clips and cloned voice, timers | You cook one dish without touching the phone |
| **5. The loop** | Unknown question → call → live update | "Kitna namak?" rings Mom and updates the screen |
| **6. Finish** | Translate, notes, visual polish, demo video, submission | A stranger can use it without help |

**If time runs short, cut in this order:** Dubbing, Dictate notes, Translate, multiple recipes. Never cut gap-finding, sources or the call-back loop.

## Tests that matter

- **Gap finder:** 5 recipes with gaps planted on purpose. Target: finds at least 80%, with no invented amounts.
- **Refusal:** 20 cooking questions, 10 of them unanswerable. Target: all 10 lead to "poochna padega".
- **Handwriting:** 5 real pages, including a stained one. Unclear words must be flagged for review.
- **Kitchen:** exhaust fan on, tap running, phone 1 metre away.
- **Calls:** no answer, busy, hang-up halfway, "baad mein karna", a repeated webhook.

## Risks

| Risk | Plan |
|---|---|
| KYC is late | Browser call on a second phone |
| Live call fails on stage | Web call next, then a recorded backup, clearly labelled as recorded |
| Phone audio is poor for cloning | Clone from the browser call; use a clean voice note if needed (docs recommend 16–24 kHz) |
| The app hears itself in the kitchen | Pause listening while it speaks, with a large tap-to-talk button as backup |
| Wrong amount spoken confidently | Speak only sourced facts, and show the quote on screen |
| Mom gets too many calls | Save questions into one call; allow calls only in hours she picks; live calls need your tap |

**Consent:** ask separately for calls, recording and voice cloning. Give her one button that deletes her recordings and cloned voice. Her voice is used only inside your family's recipes.

## Cost

Pay-as-you-go prices, excluding GST:

| Item | Price |
|---|---|
| Voice Agent | ₹3.50/min, rounded up, plus ₹0.40/min on Sarvam telephony |
| Phone number | Shown in the dashboard; rented for 30 days |
| Notebook page (Parse) | ₹0.50 |
| Listening (Saaras) | ₹0.49/min |
| Cloned voice | ₹2 per 1,000 characters |
| Dubbing | ₹40/min |

A 5-minute phone call costs about **₹19.50**, and twenty cost about **₹390**. The ₹100 signup credit won't cover the build, so ask the organisers about hackathon credits.

## Demo (about 2 minutes)

1. **The problem:** play Mom saying "namak? andaaz se daal do."
2. **Purani Diary:** photograph a real stained page. Gaps light up.
3. **Mummy Se Pucho:** play 15 seconds of the agent asking "thoda matlab kitna?"
4. **Cook Mode:** her voice gives a step.
5. **The moment:** ask "kitna namak?" The app says "yeh toh poochna padega". Mom's phone rings, she answers, and the recipe updates live.
6. **Close:** "Every family has a cook who never wrote it down."

For step 5, pick a question the recipe genuinely lacks, and let the app discover that by itself.

## Build story post: "My Mom Is My API"

Every vague instruction is a bug report, and every call is a hotfix. Save these as you go: her first reaction, the worst misheard word, the first dish cooked and her verdict. Ask her before posting. Submissions pick one main track, so check whether this can also be entered under Post More Online.

## Still to confirm

- Hackathon deadline, demo format and judging rules
- Mom's language: Voice Agents cover 11 Indian languages plus English. Cloning covers English plus Assamese, Bengali, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu. It doesn't cover Urdu
- KYC time and number price
- How good Mom's clone sounds from a browser call recording
- Whether similar products already exist

## Start here

1. Create the Sarvam account, **submit KYC**, and ask the organisers about credits.
2. Ask Mom if she's happy to be called by an AI, recorded and cloned.
3. Photograph 3 pages of an old recipe notebook.
4. Build milestone 0: one browser call, one notebook page and one clone of Mom's voice.
