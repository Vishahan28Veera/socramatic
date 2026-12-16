<p align="center">
  <img src="web/app/icon.svg" alt="Socramatic logo" width="160" height="160" style="display: block; margin: 0 auto;" />
</p>

<div align="center">

# Socramatic

**The Python debugging tutor that asks.**

Students plan their program, run their code, and get up to three hints that lead them to the bug.
Every hint is a question. The tutor never writes the fix.

![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-auth-3FCF8E?logo=supabase&logoColor=white)
![Pyodide](https://img.shields.io/badge/Python-in%20the%20browser-3776AB?logo=python&logoColor=white)
![Vercel](https://img.shields.io/badge/hosted%20on-Vercel-000000?logo=vercel&logoColor=white)

**[socramatic.vercel.app](https://socramatic.vercel.app)**

<br />

<img src="docs/screenshots/review-hint.png" alt="The Socramatic tutor: Python code on the left with line 2 marked, and the tutor chat on the right showing hint 2 of 3, a question about joining text and a number" width="100%" />

</div>

---

## Why Socramatic

When students paste an error into a chatbot, they get the fix and learn nothing. Socramatic does the opposite. It asks the questions a good teaching assistant would ask:

1. **What should your program do?** Before any code, the student writes a short plan with a sample input and the output they expect.
2. **What actually happened?** The code runs and its output is checked against that plan.
3. **What do you notice?** Each hint points a little closer to the bug, but the student finds it.

It's built for KCT students, with a separate sign-in for faculty.

## Highlights

| | |
| --- | --- |
| 🧭 **Plan first** | Five short questions in the chat set the goal, the input and the expected output before any code runs. |
| ❓ **Hints that ask** | Up to three hints, each more specific than the last, and every one a question. |
| 🛡️ **No answers, by design** | A guard throws out any hint with a code block or a near-copy of the broken line. Asking for the answer gets a question back. |
| 🐍 **Python in the browser** | Student code runs in Pyodide in a Web Worker. Nothing runs on the server, and an endless loop is stopped and reported. |
| 🔌 **Works without an AI key** | AI hints are optional. Without a key, the tutor uses its built-in hint templates and the whole session still works. |
| 🎓 **Student and faculty sign-in** | Faculty see who has signed in. An admin decides who has faculty access. |
| 📱 **Works on phones** | On small screens the editor and the chat stack. |

---

## A tour

### The landing page

The front door says what the tutor does and how a session goes, with a live-looking preview of a hint.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/landing.png" alt="Landing page: 'The tutor that asks.' with Start debugging and How it works buttons" /></td>
    <td width="50%"><img src="docs/screenshots/how-it-works.png" alt="How a session goes: Plan, Run, Think, and a For faculty band" /></td>
  </tr>
  <tr>
    <td align="center"><b>Hero</b>: plan, run, and get questions, never the answer.</td>
    <td align="center"><b>How it works</b>: the three steps, and the faculty sign-in.</td>
  </tr>
</table>

### Sign in

Students and faculty sign in with an email and a password. A switch at the top moves between the two.

<p align="center">
  <img src="docs/screenshots/login.png" alt="Student sign-in page with email and password fields and a Student / Faculty switch" width="100%" />
</p>

### 1. Plan

The tutor asks five questions in the chat: what the program does, what it takes in, what it prints, a sample input, and the expected output. The student can type or paste code at any time, but **Run** appears only once the plan is done. The plan can be redone once.

<p align="center">
  <img src="docs/screenshots/review-plan.png" alt="Review page during the plan: the tutor has asked three questions and the student has answered them" width="100%" />
</p>

### 2. Run and get hints

**Run code** runs the program with the sample input. An error marks its line in the editor and shows in the output card. The tutor then gives hint 1. **Next hint** gives hints 2 and 3. The meter in the chat header shows how many hints have been used, and the newest hint is highlighted.

The student can also ask the tutor questions about the error. A request for the answer gets a question back.

<p align="center">
  <img src="docs/screenshots/review-hint.png" alt="A TypeError on line 2, marked in red, with hints 1 and 2 in the chat" width="100%" />
</p>

### 3. Fixed

When the output matches the sample from the plan, the session is marked fixed.

<p align="center">
  <img src="docs/screenshots/review-fixed.png" alt="The fixed program, with 'Fixed! Your output matches your sample.' in the chat" width="100%" />
</p>

### On your phone

<table>
  <tr>
    <td width="40%" align="center"><img src="docs/screenshots/mobile-landing.png" alt="Socramatic landing page on a phone" width="300" /></td>
    <td>
      Socramatic adapts to small screens. On the review page the editor, the output and the chat stack one under the other, and the page scrolls instead of the panels.
    </td>
  </tr>
</table>

---

## For faculty

Faculty sign in at **/login/faculty** and see the students who have signed in, most recent first.

Faculty access belongs to an account, not to an email address. An admin creates each faculty account in Supabase and links it, as described in `supabase/seed_faculty.sql`. Registering a faculty email address yourself grants nothing.

## Privacy and security

- Student code runs only in the student's own browser.
- The hint route (`/api/hint`) answers only signed-in users. It sends the hint model the plan, the code, the error and the student's question, and nothing else. No name or email is sent.
- The tutor's instructions to the model are fixed on the server, and each account gets 60 AI hints a day. Past that, the built-in hints take over.
- Keys live in environment variables only. `.env*` files are git-ignored, except `.env.example`.
- The NVIDIA key is read on the server only. It must never get a `NEXT_PUBLIC_` prefix, because that would send it to the browser.

---

## Development

Requires Node.js 20.9 or later, and a Supabase project (the free tier is enough).

### 1. Set up the database

In the Supabase SQL Editor, run these files in order:

1. `supabase/migrations/0001_auth.sql`
2. `supabase/migrations/0002_open_signup.sql`
3. `supabase/migrations/0003_faculty_by_account.sql`
4. `supabase/migrations/0004_hint_limit.sql`

Then follow `supabase/seed_faculty.sql` to create and link faculty accounts.

### 2. Configure and run

```bash
cd web
cp .env.example .env.local   # then fill in the values below
npm install                  # install dependencies
npm run dev                  # start the dev server at http://localhost:3000/
```

| Variable | Required | Used by |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Browser and server |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Browser and server |
| `NVIDIA_API_KEY` | No | Server only. Without it, hints come from the built-in templates. |

### 3. Check it

From `web/`:

```bash
npm test            # unit tests for lib/
npm run lint        # ESLint
npx tsc --noEmit    # type check
npm run test:py     # the tutor engine on the sample bugs, in CPython
npm run check:py    # the same engine in Pyodide, as the browser runs it
```

From `supabase/`:

```bash
npm install && npm test   # the SQL migrations, offline, using PGlite
```

### Deploy

```bash
cd web
vercel deploy --prod
```

Set the same environment variables in the Vercel project. The repository isn't connected to Vercel, so a push doesn't deploy by itself.

### Tech

- Next.js 16 (App Router) and React 19 in TypeScript, with CSS Modules and custom properties for the theme.
- The tutor engine is Python (`tutor_core.py`), run in the browser by Pyodide in a Web Worker.
- AI hints come from NVIDIA NIM (`nvidia/nemotron-3.5-super-vl-120b-a12b`), through a server route.
- Supabase Auth and Postgres with row-level security for sign-in and the faculty list.
- Hosted on Vercel. `proxy.ts` sends signed-out visitors from `/review` and `/faculty` to the sign-in page.

### Project layout

```text
web/                    the Next.js app (deployed to Vercel)
  app/                  pages and routes: landing, login, review, faculty, api/hint, auth/signout
  components/           shared pieces: logo, login form, background rain
  lib/                  browser and server helpers, with unit tests (*.test.ts)
  public/py/            the tutor engine and sample bugs, loaded by Pyodide
  public/tutor-worker.js  the Web Worker that runs the engine
  proxy.ts              protects /review and /faculty
  scripts/              engine checks for CPython and Pyodide
supabase/
  migrations/           the database schema, run in order
  seed_faculty.sql      how to add and link faculty accounts
  check_on_supabase.sql checks for a real project (removes what it creates)
  test_auth.mjs         offline tests for the migrations
docs/
  screenshots/          the images in this README
```

The screenshots use one of the sample bugs (`bug3_type.py`) and the built-in hint templates.
