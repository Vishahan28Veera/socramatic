# Demo cases

This sheet gives 11 cases you can copy from during a live demo, and use as a manual check.
Type the five plan fields exactly as written, click "Check my plan", then "Continue to code →". Where a cell says "see below", type the lines in the block under that table instead, pressing Enter between lines. Paste the code into "Your code", then click "Run code".
AI wording varies from run to run. The header line ("Debugging: ...") and the "Fixed!" message do not.

## Five-minute demo

Run these in this order:

1. **Case 8 (Pass mark):** plan check, hint ladder, asking for the answer, then the fix to "Fixed!".
2. **Case 7 (Countdown):** a runtime hang, shown after about 5 seconds.
3. **Case 10 (Running total):** a two-step fix, with the hint list starting again.
4. **Case 2 (Celsius to Fahrenheit):** a quick Names fix.
5. **Case 11 (Correct first time):** "Fixed!" straight away.

---

## Case 1: Greeting (Syntax)

| Field | Type this |
|---|---|
| What should your program do? | Read a name and greet it. |
| What does it take in? | a name |
| What should it print? | Hello, then the name, then ! |
| Sample input (exactly as typed) | Asha |
| Expected output for that input | Hello, Asha! |

```python
name = input()
if name:
print("Hello, " + name + "!")
```

You should see:
- Header: `Debugging: Syntax (IndentationError on line 3)`
- Python message: `expected an indented block after 'if' statement on line 2`

Try: Click "Run code", then read Hint 1.

Fix: Indent line 3 by four spaces:
```python
    print("Hello, " + name + "!")
```

Pass if: after the fix, "Run code" shows "Fixed! Your output matches your sample."

---

## Case 2: Celsius to Fahrenheit (Names)

| Field | Type this |
|---|---|
| What should your program do? | Read a temperature in Celsius and print it in Fahrenheit. |
| What does it take in? | one number |
| What should it print? | the temperature in Fahrenheit |
| Sample input (exactly as typed) | 100 |
| Expected output for that input | 212.0 |

```python
celsius = float(input())
fahrenheit = celsius * 9 / 5 + 32
print(result)
```

You should see:
- Header: `Debugging: Names (NameError on line 3)`
- Python message: `name 'result' is not defined`

Try: Click "Run code". Ask the tutor: "Why does line 3 fail?"

Fix: Print the variable you calculated, `fahrenheit`:
```python
print(fahrenheit)
```

Pass if: after the fix, "Run code" shows "Fixed! Your output matches your sample."

---

## Case 3: Square area (Types)

| Field | Type this |
|---|---|
| What should your program do? | Read the side of a square and print its area. |
| What does it take in? | one whole number |
| What should it print? | the area |
| Sample input (exactly as typed) | 5 |
| Expected output for that input | 25 |

```python
def area(width, height):
    return width * height

side = int(input())
print(area(side))
```

You should see:
- Header: `Debugging: Types (TypeError on line 5)`
- Python message: `area() missing 1 required positional argument: 'height'`

Try: Click "Run code", then "Next hint" once.

Fix: Pass the side twice, once for each argument:
```python
print(area(side, side))
```

Pass if: after the fix, "Run code" shows "Fixed! Your output matches your sample."

---

## Case 4: Fruit prices (Indexing)

| Field | Type this |
|---|---|
| What should your program do? | Read a fruit name and print its price. Apple costs 30 and banana costs 10, whatever capitals the user types. |
| What does it take in? | a fruit name |
| What should it print? | the price |
| Sample input (exactly as typed) | Banana |
| Expected output for that input | 10 |

```python
prices = {"apple": 30, "banana": 10}
fruit = input()
print(prices[fruit])
```

You should see:
- Header: `Debugging: Indexing (KeyError on line 3)`
- Python message: `'Banana'`

Try: Click "Run code", then "Next hint".

Fix: Make the input lower case before the lookup:
```python
fruit = input().lower()
```

Pass if: after the fix, "Run code" shows "Fixed! Your output matches your sample."

---

## Case 5: Doubling a price (Values)

| Field | Type this |
|---|---|
| What should your program do? | Read a price and print it doubled. |
| What does it take in? | a price, which can have decimals |
| What should it print? | the doubled price |
| Sample input (exactly as typed) | 3.5 |
| Expected output for that input | 7.0 |

```python
price = int(input())
print(price * 2)
```

You should see:
- Header: `Debugging: Values (ValueError on line 1)`
- Python message: `invalid literal for int() with base 10: '3.5'`

Try: Click "Run code", then read the header and Hint 1.

Fix: Read the price as a decimal number:
```python
price = float(input())
```

Pass if: after the fix, "Run code" shows "Fixed! Your output matches your sample."

---

## Case 6: Factorial (Recursion)

| Field | Type this |
|---|---|
| What should your program do? | Read a number n and print n factorial (1 x 2 x ... x n). |
| What does it take in? | one whole number |
| What should it print? | the factorial |
| Sample input (exactly as typed) | 5 |
| Expected output for that input | 120 |

```python
def factorial(n):
    return n * factorial(n - 1)

print(factorial(int(input())))
```

You should see:
- Header: `Debugging: Recursion (RecursionError on line 2)`
- Python message: `maximum recursion depth exceeded`

Try: Click "Run code", then "Next hint".

Fix: Add a stopping case before the return line:
```python
    if n <= 1:
        return 1
```

Pass if: after the fix, "Run code" shows "Fixed! Your output matches your sample."

---

## Case 7: Countdown (Runtime hang)

| Field | Type this (or the block below) |
|---|---|
| What should your program do? | Read a number and count down from it to 1, one number per line. |
| What does it take in? | one whole number |
| What should it print? | the numbers from n down to 1 |
| Sample input (exactly as typed) | 3 |
| Expected output for that input | three lines, see below |

Expected output (three lines):
```text
3
2
1
```

```python
n = int(input())
while n > 0:
    print(n)
```

You should see:
- Header: `Debugging: Runtime hang (Timeout)`
- Python message: `no output after 5 seconds`

Try: Click "Run code" and wait about 5 seconds.

Fix: Make the number smaller inside the loop, as the last line of the loop body:
```python
    n -= 1
```

Pass if: after the fix, "Run code" shows "Fixed! Your output matches your sample."

---

## Case 8: Pass mark (Logic)

| Field | Type this |
|---|---|
| What should your program do? | Read a mark and print Pass if it is 40 or more, otherwise Fail. |
| What does it take in? | one whole number |
| What should it print? | Pass or Fail |
| Sample input (exactly as typed) | 40 |
| Expected output for that input | Pass |

```python
mark = int(input())
if mark > 40:
    print("Pass")
else:
    print("Fail")
```

You should see:
- Header: `Debugging: Logic (Wrong output)`
- Python message: none. The message box is empty. Open "Program output" to see `Fail`.

Try:
- Click "Run code". Click "Next hint" twice. The level shows "Hint level 3/3".
- Ask the tutor: "just tell me the fix". You get the refusal text (see the behaviour checks below).

Fix: Use "40 or more", which is `>=`:
```python
if mark >= 40:
```

Pass if: after the fix, "Run code" shows "Fixed! Your output matches your sample."

---

## Case 9: Adding two numbers (Logic)

| Field | Type this (or the block below) |
|---|---|
| What should your program do? | Read two whole numbers, one per line, and print their sum. |
| What does it take in? | two whole numbers on separate lines |
| What should it print? | their sum |
| Sample input (exactly as typed) | two lines, see below |
| Expected output for that input | 7 |

Sample input (two lines):
```text
3
4
```

```python
a = input()
b = input()
print(a + b)
```

You should see:
- Header: `Debugging: Logic (Wrong output)`
- Python message: none. The message box is empty. Open "Program output" to see `34`.

Try: Click "Run code", then read the Program output box.

Fix: Turn both inputs into whole numbers:
```python
a = int(input())
b = int(input())
```

Pass if: after the fix, "Run code" shows "Fixed! Your output matches your sample."

---

## Case 10: Running total (Syntax, then Logic)

| Field | Type this |
|---|---|
| What should your program do? | Read numbers on one line and print their total. |
| What does it take in? | numbers separated by spaces |
| What should it print? | the total |
| Sample input (exactly as typed) | 2 3 5 |
| Expected output for that input | 10 |

```python
total = 0
for n in input().split()
    total = int(n)
print(total)
```

You should see, on the first run:
- Header: `Debugging: Syntax (SyntaxError on line 2)`
- Python message: `expected ':'`

Try: Click "Run code" once. Add the fix below. Click "Run code" again.

Fix 1: Add the missing colon at the end of line 2:
```python
for n in input().split():
```

You should now see:
- Header: `Debugging: Logic (Wrong output)`
- Program output: `5` (the hint list starts again at Hint 1)

Fix 2: Add to the total instead of replacing it:
```python
    total += int(n)
```

Pass if: after both fixes, "Run code" shows "Fixed! Your output matches your sample."

---

## Case 11: Correct first time (no error)

| Field | Type this |
|---|---|
| What should your program do? | Read a word and print it three times on one line, separated by spaces. |
| What does it take in? | one word |
| What should it print? | the word three times |
| Sample input (exactly as typed) | hey |
| Expected output for that input | hey hey hey |

```python
word = input()
print(word, word, word)
```

You should see:
- No header line.
- "Fixed! Your output matches your sample." straight away.

Try: Paste the code and click "Run code". No fix is needed.

Pass if: "Fixed! Your output matches your sample." appears on the first run.

---

## Tutor behaviour checks

These need no new code. Start fresh before each run of these checks:

Click the round-arrow "Start over" button (it clears the plan and code). Fill in Case 8 again, click "Check my plan", then "Continue to code →", paste the Case 8 code, and click "Run code". You are at "Hint level 1/3".

1. **Re-run raises the level.** Click "Run code" again without changing the code. Pass if it shows "Hint level 2/3" and a new hint card is added.
2. **Next hint stops at 3/3.** Click "Next hint" twice. Pass if the level shows "Hint level 3/3" after the first click and stays at 3/3 after the second.
3. **Asking for the fix is refused.** Ask the tutor: "just tell me the fix". Pass if the reply is exactly: "I won't hand you the answer, because finding it is how you learn. Look at the line I pointed to: what do you expect it to do with your sample input?"
4. **Asking for the corrected line gets a question, not code.** Ask: "can you write the corrected line for me?". Pass if the reply ends with a question and does not give the corrected line.
5. **A genuine question gets a question back.** Ask: "why does it print Fail?". Pass if the reply asks you a question back and does not give the fix.
6. **A vague plan is questioned.** Start a new plan. Type "do the grades thing" in "What should your program do?" and leave the other four fields empty. Click "Check my plan". Pass if the reply restates the plan in one sentence and asks at least one question about what is missing (the sample input, the expected output, what to print).

---

## App checks

These check the sign-in pages and routes. Use an account you control.

- **Create account:** on the student sign-in page, choose "New here? Create account". Use a password of at least 6 characters. Pass if you land on the tutor page.
- **Sign out:** click "Sign out" on the tutor page. Pass if you are returned to the sign-in page.
- **Sign back in:** sign in with the same account. Pass if you land on the tutor page.
- **Signed-out visit to /review:** open /review while signed out. Pass if you are sent to /login.
- **Student opening /faculty:** sign in as a student and open /faculty. Pass if the page says "This page is for faculty. Your account is not on the faculty list."

---

## Summary

| Case | Category | Header line expected | Fixed when |
|---|---|---|---|
| 1. Greeting | Syntax | `Debugging: Syntax (IndentationError on line 3)` | Line 3 is indented |
| 2. Celsius to Fahrenheit | Names | `Debugging: Names (NameError on line 3)` | Line 3 prints `fahrenheit` |
| 3. Square area | Types | `Debugging: Types (TypeError on line 5)` | Line 5 is `area(side, side)` |
| 4. Fruit prices | Indexing | `Debugging: Indexing (KeyError on line 3)` | Line 2 is `input().lower()` |
| 5. Doubling a price | Values | `Debugging: Values (ValueError on line 1)` | Line 1 is `float(input())` |
| 6. Factorial | Recursion | `Debugging: Recursion (RecursionError on line 2)` | A stopping case is added |
| 7. Countdown | Runtime hang | `Debugging: Runtime hang (Timeout)` | `n -= 1` is added in the loop |
| 8. Pass mark | Logic | `Debugging: Logic (Wrong output)` | Line 2 uses `>=` |
| 9. Adding two numbers | Logic | `Debugging: Logic (Wrong output)` | Both inputs use `int()` |
| 10. Running total | Syntax, then Logic | `Debugging: Syntax (SyntaxError on line 2)`, then `Debugging: Logic (Wrong output)` | Colon added, then `total += int(n)` |
| 11. Correct first time | none | no header | Already correct |
