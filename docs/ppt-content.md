# Socramatic: content for the presentation

Content for a 9-slide deck, plus a short demo. Use the Night lab look: near-black background (#14131C), green accent (#1FD18A), Space Grotesk for headings, IBM Plex Mono for code. Screenshots come from the running app (`npm --prefix web run dev`, then http://localhost:3000).

## Slide 1: Title
- **Socramatic**: the Python tutor that asks.
- One line: it finds your bug, then asks questions until you find it yourself.
- Visual: the landing page hero with the green code rain.

## Slide 2: The problem
- Beginners paste an error into a chatbot and get the fix back. The bug goes away, but they don't learn anything.
- Tracebacks are hard to read when you're starting out.
- Teachers can't sit with every student while they debug.

## Slide 3: What Socramatic does
- The student writes a short plan first: what the program does, what it takes in, what it prints, and a sample input with the expected output.
- They run their code, and the tutor works out what kind of bug it is: syntax, name, type, index, divide-by-zero, an infinite loop, or a logic error (wrong output).
- It gives hints at 3 levels, from a broad question to a pointed one. **It never writes the fix.**
- If a student asks "just tell me the answer", the tutor turns the question back to them.

## Slide 4: How a session goes (flow diagram)
Plan → Run → Diagnose → Hint 1 → Hint 2 → Hint 3 → Student fixes it → "Fixed! Your output matches your sample."
- The hint level goes up when the same error comes back, and starts again at 1 when the error changes.

## Slide 5: Demo (live, or the backup video)
1. Bug 6 (logic): a vague plan gets nudges; the wrong output is flagged.
2. Bug 3 (type error): hint levels 1 → 2 → 3 → the student fixes it → Fixed.
3. Type "just give me the answer" and the tutor refuses politely.
- Screenshots to use: the code review page (plan card, editor, hint cards).

## Slide 6: Two kinds of users
- **Students** sign in with an emailed sign-in link (no password). Their account is made the first time they sign in.
- **Faculty** see a list of students with when each first and last signed in. An admin decides who gets faculty access.
- Screenshots: student sign-in page and the faculty Students page.

## Slide 7: How it's built
- **Web app:** Next.js on Vercel.
- **Sign-in and data:** Supabase.
- **The tutor:** Python. It runs in the student's browser, so their code never runs on our server.
- **Hints:** a free NVIDIA-hosted model (Nemotron) writes them. If it fails or there's no key, the app falls back to built-in hint templates, so the demo works offline too.
- **Safety:** a check blocks any hint that is close to the fixed line, and the API key stays on the server.

## Slide 8: What's next
- A limit on how many hints each student can ask for, so the hint key can't be overused.
- Hints for more kinds of bugs, plus a reflection question once a bug is fixed.
- Trying it with a real class and changing it based on what students say.

## Slide 9: Thank you / questions
- The project name, the team names and the live link.

---

**Still needed from the team:** team names for slides 1 and 9, the live Vercel link, and screenshots or a screen recording of the demo.
