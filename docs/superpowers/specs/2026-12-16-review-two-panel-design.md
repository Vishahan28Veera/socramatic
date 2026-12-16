# Code review page: two panels (short design)

**Why:** the page feels boxy and cramped. There are about 10 bordered cards, the page stops at 1360 px, and the plan form pushes the editor down. The student's code and the tutor's newest question should be what holds their attention.

**Goal:** just two panels that fill the window under a slim top bar. Code is on the left (about 60%). A chat with the tutor is on the right (about 40%). On phones they stack, code first.

**Decided with the user**
- Only two panels. The second one is a chat with the tutor.
- The plan happens in the chat. The tutor asks the five questions in order: what the program does, what it takes in, what it prints, the sample input, and the expected output. The student answers in the message box. Enter sends; Shift+Enter adds a new line.
- After the fifth answer the tutor checks the plan, and its feedback comes as a chat message. Two buttons follow: "Continue to code" and "Redo my plan". "Redo my plan" is offered once, which matches today's limit of two checks.
- The first three hints come into the chat in order (Hint 1 of 3, then 2, then 3). A hint moves to the next level when the student clicks "Next hint" or when a run gives the same error again. A new error starts again at hint 1. These are today's rules (`updateState`).
- Each run leaves a one-line marker in the chat: "Run: TypeError, line 2" or "Fixed! Your output matches your sample."
- After hint 3 there are no more hints. The student can keep chatting, and the tutor replies with questions only. That's today's Ask behaviour, with the message box enabled once there's an error.
- No cards. Messages are plain text. The newest hint has a thin green line on its left. The hint meter goes in the chat header.

**Code panel:** the editor fills the panel's height. Under it is an output strip that can be folded away. It shows the sample input, the error message and the program's output. Until the plan is done, the editor is read-only and shows "Finish your plan in the chat first."

**Non-goals:** no draggable divider, and no change to the tutor engine, the prompts or the API.

**Approaches considered:** (A) the plan as a chat, which was picked; (B) a plan form at the top of the chat that folds away after use; (C) a plan strip above the code. B and C were dropped because the user wants just two panels with the chat as the second.

**Left to the builder:** spacing, the exact strip height, and how the chat scrolls (it should stick to the newest message).
