"""Socratic debugging tutor: all logic, no UI. The browser loads this file into Pyodide (see runner.py)."""
import difflib
import os
import re
import subprocess
import sys
import tempfile

# ---------- 1. Runner ----------

def run(code, stdin):
    """Run student code in a subprocess. Returns dict with stdout/stderr/code/path, or timeout."""
    # student code must not see API keys or tokens from our environment
    env = {k: v for k, v in os.environ.items()
           if not any(s in k.upper() for s in ("KEY", "TOKEN", "SECRET")) and k != "FORCE_COLOR"}
    env.update(PYTHONIOENCODING="utf-8", PYTHON_COLORS="0", NO_COLOR="1")
    # trailing newline so input() on an empty sample reads "" instead of raising EOFError
    stdin = stdin if stdin.endswith("\n") else stdin + "\n"
    with tempfile.TemporaryDirectory(prefix="socratic_") as tmp:
        path = os.path.join(tmp, "student_code.py")
        with open(path, "w", encoding="utf-8") as f:
            f.write(code)
        try:
            p = subprocess.run([sys.executable, path], input=stdin, capture_output=True,
                               text=True, encoding="utf-8", timeout=5, cwd=tmp, env=env)
        except subprocess.TimeoutExpired:
            return {"timeout": True, "path": path}
    return {"timeout": False, "stdout": p.stdout, "stderr": p.stderr, "code": p.returncode, "path": path}


# ---------- 2. Parser ----------

FRAME = re.compile(r'File "(.+?)", line (\d+)')
ANSI = re.compile(r"\x1b\[[0-9;]*m")


def numbered(code, line=None, radius=2):
    lines = code.splitlines()
    lo, hi = (0, len(lines)) if line is None else (max(0, line - 1 - radius), min(len(lines), line + radius))
    return "\n".join(f"{i + 1:>3} | {lines[i]}" for i in range(lo, hi))


def parse(stderr, path, code):
    """Traceback or SyntaxError text -> {type, msg, line, context, broken_line}. Same shape for both."""
    stderr = ANSI.sub("", stderr)  # Python 3.13 colours tracebacks when FORCE_COLOR is set (some tools do)
    target = os.path.normcase(os.path.abspath(path))
    line = None
    for f, n in FRAME.findall(stderr):
        if os.path.normcase(os.path.abspath(f)) == target:
            line = int(n)  # keep the last frame in the student's file
    last = next((l for l in reversed(stderr.strip().splitlines()) if l.strip()), "")
    etype, _, msg = last.partition(":")
    etype = etype.strip().split(".")[-1]
    lines = code.splitlines()
    broken = lines[line - 1] if line and line <= len(lines) else ""
    return {"type": etype, "msg": msg.strip(), "line": line,
            "context": numbered(code, line) if line else numbered(code), "broken_line": broken}


# ---------- 3. Classifier ----------

CATEGORY = {
    "SyntaxError": "Syntax", "IndentationError": "Syntax", "TabError": "Syntax",
    "NameError": "Names", "UnboundLocalError": "Names",
    "TypeError": "Types", "AttributeError": "Types",
    "IndexError": "Indexing", "KeyError": "Indexing",
    "ValueError": "Values", "ZeroDivisionError": "Values",
    "RecursionError": "Recursion",
}


def same_output(actual, expected):
    lines = lambda s: [l.rstrip() for l in s.strip().splitlines()]  # keeps line breaks and inner spaces
    return lines(actual) == lines(expected)


def diagnose(code, sample_in, expected):
    """None when the program runs cleanly and matches the sample; otherwise a diagnosis dict."""
    r = run(code, sample_in)
    if r["timeout"]:
        return {"category": "Runtime hang", "type": "Timeout", "msg": "no output after 5 seconds",
                "line": None, "context": numbered(code), "broken_line": "", "key": ("Timeout", None)}
    if r["code"] != 0:
        d = parse(r["stderr"], r["path"], code)
        d["category"] = CATEGORY.get(d["type"], "Runtime")
        d["key"] = (d["type"], d["line"])
        d["stdout"] = r["stdout"]
        return d
    if same_output(r["stdout"], expected):
        return None
    return {"category": "Logic", "type": "Wrong output", "msg": "", "line": None,
            "context": numbered(code), "broken_line": "", "key": ("Logic", None),
            "stdout": r["stdout"], "expected": expected}


# ---------- 4. Hint state ----------

def update_state(state, key):
    """Level resets to 1 on a new error; bumps (max 3) on 'next hint' or a re-run with the same error."""
    if not state or state.get("key") != key:
        return {"key": key, "level": 1}
    return {"key": key, "level": min(state["level"] + 1, 3)}


# ---------- 5. Prompts ----------

# The system prompt lives on the server (web/lib/hint.ts), so a caller cannot replace it.

UNDERSTANDING = ("Restate their plan in one sentence. Name what is missing or unclear. "
                 "Ask at most two questions. Never suggest code.")

LEVELS = {
    1: ("Point to the line and the part of it that matters, without saying what is wrong with it. "
        "Ask what they expect that line to do."),
    2: ("Compare what the code does now with what their spec says it should do. "
        "Name the general concept (for example, string vs int), not the exact change. End with a question."),
    3: ("Walk them to the fix in steps they complete themselves, for example "
        "\"what function turns a number into text?\". Still no finished code."),
}


def spec_text(spec):
    return (f"What it should do: {spec['what']}\nIt takes: {spec['takes']}\nIt prints: {spec['prints']}\n"
            f"Sample input: {spec['input']!r}\nExpected output: {spec['expected']!r}")


REPLY_RULE = ("If their reply is wrong or vague, do not repeat an earlier question: "
              "ask a different, smaller question that gets them one step closer. Never ask the same question twice.")


def chat_text(history):
    """The chat since the last run, oldest first, as 'Tutor: ...' / 'Student: ...' lines."""
    who = {"tutor": "Tutor", "you": "Student"}
    return "\n".join(f"{who[m['from']]}: {m['text']}" for m in history or [] if m.get("from") in who)


def hint_prompt(spec, code, d, level, question="", history=None):
    if d["category"] == "Logic":
        problem = (f"The program ran without errors but printed {d['stdout'].strip()!r} "
                   f"instead of the expected {d['expected'].strip()!r}.")
    else:
        problem = f"Error: {d['type']}: {d['msg']} (line {d['line']})"
    parts = [f"Student's spec:\n{spec_text(spec)}", f"Student's code:\n{numbered(code)}",
             f"Relevant lines:\n{d['context']}", problem, f"Hint level {level}: {LEVELS[level]}"]
    chat = chat_text(history)
    if chat:
        parts.append(f"Conversation since the last run:\n{chat}")
    if question:
        parts.append(f"The student wrote: {question}\n{REPLY_RULE}")
    return "\n\n".join(parts)


# ---------- 6. LLM ----------

def ask_llm(user):
    """Stub: returns None, so the native tests use templates. The browser does not call this: lib/tutor-client.ts streams /api/hint itself, using hint_plan/spec_plan and guard. Never put a key in this file."""
    return None


# ---------- 7. Fix guard + templates ----------

def guard(hint, broken_line=""):
    """True if the hint is safe to show (no code, no near-copy of a corrected broken line)."""
    if not hint or "```" in hint:
        return False
    if any(len(frag.strip()) > 3 for frag in re.findall(r"`([^`]+)`", hint)):
        return False
    broken = broken_line.strip()
    if not broken:
        return True
    words, size = hint.split(), len(broken.split())
    for k in range(max(1, size - 2), size + 3):
        for i in range(len(words) - k + 1):
            window = " ".join(words[i:i + k])
            if difflib.SequenceMatcher(None, window, broken).ratio() >= 0.7:
                return False  # exact or edited copy of the broken line: a fix can contain it (e.g. added colon)
    return True


TEMPLATES = {
    "Syntax": [
        "Python couldn't even read line {line}. Look closely at the end of that line: what does Python expect after an if, for, while or def?",
        "Statements that start a block (if, else, for, def) need a special mark before the indented block. Which mark is missing on line {line}?",
        "Compare line {line} with your else: line. What does the else: line have at the end that line {line} doesn't?",
    ],
    "Names": [
        "Python says it doesn't know a name used on line {line}. Which name on that line did you create earlier in the program?",
        "Every name must be created before it's used, spelled exactly the same. Compare the name on line {line} with the one you assigned earlier. Are they identical?",
        "Find where you first gave that variable a value. Now read line {line} letter by letter. What's different?",
    ],
    "Types": [
        "Line {line} mixes two kinds of value. What type is each thing being combined on that line?",
        "Your spec says the program prints text. On line {line}, one value is text (str) and one is a number (int). Can Python join those directly?",
        "What built-in function turns a number into text? Where on line {line} would you use it?",
    ],
    "Indexing": [
        "Line {line} asks for a position or key that isn't there. Which positions actually exist in that collection?",
        "A list of 3 items has positions 0, 1 and 2. What is the last position your loop asks for, given the range you used?",
        "How many times should the loop run for your sample input? Does the range you wrote produce exactly that many numbers?",
    ],
    "Values": [
        "Line {line} gets a value it can't work with. With your sample input, what value does each part of that line have?",
        "Your spec says what should happen when there's no input. What does len() give for an empty list, and what happens when you divide by it?",
        "Before line {line} runs, how could you check for the case your spec mentions, and print what the spec says instead?",
    ],
    "Recursion": [
        "The function on line {line} keeps calling itself. When should it stop?",
        "Every recursive function needs a base case. What input should return straight away without another call?",
        "Does each call move closer to that base case? What changes between one call and the next?",
    ],
    "Runtime hang": [
        "Your program ran for 5 seconds without finishing. Which loop could be running forever?",
        "For a loop to stop, its condition must become false. Which value in that condition changes inside the loop?",
        "Trace the loop with your sample input on paper. After each pass, what is the value the condition checks?",
    ],
    "Logic": [
        "Your program ran without errors, but it printed {actual} instead of {expected}. Which line produces the value that gets printed?",
        "Your spec says it should {what_lower} Trace the loop with your sample input: what is the variable after each pass?",
        "Inside the loop, are you replacing the running value or adding to it? What should happen to it on each pass?",
    ],
    "Runtime": [
        "Python stopped at line {line} with: {msg}. What did you expect that line to do with your sample input?",
        "Read the error message again: {msg}. What does it tell you about the values on line {line}?",
        "Print the values used on line {line} just before it runs. Which one is not what you expected?",
    ],
}

REFUSAL = ("I won't hand you the answer, because finding it is how you learn. "
           "Look at the line I pointed to: what do you expect it to do with your sample input?")

ANSWER_BEGGING = re.compile(
    r"\b(give|tell|show|write)\s+me\s+(the\s+)?(answer|solution|fix|code|correct\s+code)\b"
    r"|\bfix\s+it(\s+for\s+me)?\b|\bwhat('?s|\s+is)\s+the\s+(answer|fix|solution)\b"
    r"|\bjust\s+(the\s+)?(answer|solution|code)\b", re.I)


def template_hint(d, level, spec):
    what = spec.get("what", "").strip()
    return TEMPLATES[d["category"]][level - 1].format(
        line=d.get("line") or "?", msg=d.get("msg") or d.get("type"),
        actual=repr(d.get("stdout", "").strip()), expected=repr(d.get("expected", "").strip()),
        what_lower=(what[:1].lower() + what[1:].rstrip(".") + ".") if what else "do what you described.")


def hint_plan(spec, code, d, level, question="", history=None):
    """What the browser needs to stream a hint: prompts, the broken line for guard(), and the fallback text."""
    if question and ANSWER_BEGGING.search(question):
        return {"text": REFUSAL, "source": "refusal"}
    if question:  # without a model, a reply gets the next hint not yet in the chat; the print() tip comes last
        where = f"just before line {d['line']}" if d.get("line") else "inside your loop"
        options = [template_hint(d, n, spec) for n in range(level + 1, 4)] + [
            f"Try adding a print() {where} to see the values. Which one first differs from what your spec expects?"]
        shown = {m.get("text") for m in history or []}
        fallback = next((t for t in options if t not in shown), options[-1])
    else:
        fallback = template_hint(d, level, spec)
    return {"user": hint_prompt(spec, code, d, level, question, history),
            "broken": d.get("broken_line", ""), "fallback": fallback}


def spec_plan(spec):
    """Understanding check: prompts for the model, and the template text when it is unavailable."""
    # template: restate, then up to two gap questions picked by simple rules
    qs = []
    allt = " ".join(spec.values()).lower()
    if not any(w in allt for w in ("empty", "no numbers", "none", "nothing")):
        qs.append("What should your program print if the input is empty?")
    if not spec["expected"].strip():
        qs.append("What exactly should the output look like for your sample input?")
    elif not spec["prints"].strip() or len(spec["prints"].split()) < 3:
        qs.append(f"You expect {spec['expected'].strip()!r}. Should it be just that, or with a label or other text?")
    if not spec["input"].strip() and len(qs) < 2:
        qs.append("What does one real input look like, typed exactly as the user would type it?")
    restate = f"So your program should: {spec['what'].strip() or '(not described yet)'}"
    fallback = restate + ("\n\n" + "\n".join(f"- {q}" for q in qs[:2]) if qs else "\n\nThat plan looks complete. Go ahead and write it.")
    return {"user": f"{spec_text(spec)}\n\n{UNDERSTANDING}", "broken": "", "fallback": fallback}


def get_hint(spec, code, d, level, question=""):
    """Returns (hint_text, source) where source is 'llm', 'template' or 'refusal'."""
    plan = hint_plan(spec, code, d, level, question)
    if "text" in plan:
        return plan["text"], plan["source"]
    reply = ask_llm(plan["user"])
    if reply and guard(reply, plan["broken"]):
        return reply.strip(), "llm"
    return plan["fallback"], "template"


def check_spec(spec):
    """Understanding check. Returns (text, source)."""
    plan = spec_plan(spec)
    reply = ask_llm(plan["user"])
    if reply and guard(reply):
        return reply.strip(), "llm"
    return plan["fallback"], "template"
