# Socramatic: the pitch

A spoken pitch of about 3 minutes, with a live demo in the middle. Stage cues are in [brackets]. The demo uses Case 8 from `demo-cases.md`.

## The 30-second version

Use this when someone asks "so what is it?"

> Socramatic is a Python tutor that never gives you the answer. You write down what your program should do, you run it, and Socramatic finds the bug. Then, instead of fixing it, it asks you questions, one level at a time, until you spot it yourself. ChatGPT makes the bug go away. Socramatic makes you better at finding the next one.

---

## The full pitch (about 3 minutes)

### 1. Hook (15 seconds)

> Quick show of hands: who has pasted an error into ChatGPT and copied the fix back?
> [pause]
> And did you understand what was wrong? Most of us didn't. The bug went away, but nothing stuck.

### 2. The problem (20 seconds)

> Beginners get stuck on errors all the time. Tracebacks are hard to read. One teacher can't sit with forty students at once. And AI chatbots just hand over the corrected code. So students get through the lab, then freeze in the exam, when there's no one to fix it for them.

### 3. The idea (20 seconds)

> Socramatic is the tutor that asks. It works like a good lab assistant: it knows exactly where your bug is, but it won't tell you. It asks questions until you find it, and you always write the fix yourself.

### 4. Live demo (90 seconds)

[Type the Case 8 plan]
> First, the student says what the program should do: print Pass if the mark is 40 or more. Sample input 40, expected output Pass. Saying what you expect is half of debugging.

[Click "Check my plan"]
> Before a single line of code, the tutor restates the plan and asks about anything unclear.

[Click "Continue to code →", paste the code, click "Run code"]
> The program prints Fail instead of Pass. Socramatic ran it with the sample input, saw the output is wrong, and asks a question to get the student looking in the right place.

[Click "Next hint"]
> Still stuck? Hint 2 names the idea, not the answer. Hint 3 walks the student to the fix in steps they finish themselves.

[Ask the tutor: "just tell me the fix"]
> And when a student tries to take a shortcut...
> [read the reply out loud]
> It won't.

[Change `>` to `>=`, click "Run code"]
> The student fixes it themselves. "Fixed! Your output matches your sample."

If you have 20 seconds spare, run Case 7: the infinite loop is caught after 5 seconds.

### 5. How it works (25 seconds)

> Three parts. First, the student's code runs in their own browser, using Python built for the web, so it never runs on our server. Second, our engine reads the error and works out what kind of bug it is: a syntax mistake, a wrong name, an infinite loop, or a program that runs but prints the wrong thing. Third, an AI model writes the hint. A filter checks the reply while it streams in, and if it starts to give away the fix, a safe built-in hint replaces it.

### 6. Proof (20 seconds)

> The first words of a hint show up in about a second. We tested 36 live hints on real bugs. 35 kept the answer back. The one that didn't only repeated what Python's own error message already said. And if the AI service is ever down, the built-in hints take over, so the tutor keeps working.

### 7. For teachers (10 seconds)

> Faculty have their own sign-in. They see every student who has used the tutor, and when each one was last on.

### 8. What's next, and the close (20 seconds)

> Next, we want to try it with a real class, support the input prompts and data files our course programs use, and add a limit on hints per student.
> Socramatic doesn't make bugs disappear. It makes students who can find them. Thank you. Try it yourself at socramatic.vercel.app.

---

## Questions you'll probably get

**"Why not just use ChatGPT?"**
ChatGPT answers whatever you ask, so it gives the fix. Socramatic is built to hold the answer back: three hint levels, a polite refusal for "just tell me", and a filter that blocks any hint that gives the fix away.

**"How do you stop the AI from giving the answer anyway?"**
Two layers. The instructions tell the model never to name the change. Then a filter checks the reply while it streams. It blocks code, and anything too close to the broken line. If the filter trips, a built-in hint is shown instead.

**"Is it safe to run students' code?"**
The code runs in the student's own browser, in a sandbox, so nothing runs on our server. Infinite loops are stopped after 5 seconds.

**"Can it handle real course programs?"**
Mostly, yes. We tested 18 course-style programs: classes, nested loops, recursion, menu programs and heavy maths all work. Two gaps today: programs that print a prompt inside `input()`, and programs that read data files or use numpy. Those are next on the list.

**"What happens if the AI is down or slow?"**
Every kind of bug has built-in hints at all three levels, so the student still gets help.

**"Have students used it yet?"**
Not with a full class yet. That's our next step.

**"Which languages does it support?"**
Python only, for now.

---

## Before you go on stage

- Sign in on the demo laptop beforehand, open the tutor page, and wait until "Starting Python…" disappears.
- Keep `demo-cases.md` open so you can copy the plan and code.
- Don't type a live program that uses `input("Enter …")` with a prompt: a correct program then shows "Wrong output".
- AI wording changes every run, so read the hint out loud instead of saying it from memory.
