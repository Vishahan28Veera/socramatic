"""Offline self-check for tutor_core (no API, no browser). Run: python web/scripts/test_core.py"""
import json
import os
import sys

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "py")  # engine + bug files
sys.path.insert(0, HERE)

from tutor_core import (ANSWER_BEGGING, REFUSAL, TEMPLATES, check_spec, diagnose, get_hint,  # noqa: E402
                        guard, hint_plan, spec_plan, update_state)

os.environ["FORCE_COLOR"] = "1"  # coloured tracebacks must still parse

SPECS = json.load(open(os.path.join(HERE, "specs.json"), encoding="utf-8"))

for n, s in SPECS.items():
    code = open(os.path.join(HERE, s["file"]), encoding="utf-8").read()
    d = diagnose(code, s["input"], s["expected"])
    assert d is not None, f"bug {n}: expected a diagnosis"
    if s["error"]:
        assert d["type"] == s["error"] and d["line"] == s["line"], f"bug {n}: got {d['type']} line {d['line']}"
    else:
        assert d["category"] == "Logic" and d["stdout"].strip() == "3", f"bug {n}: got {d}"
    for level in (1, 2, 3):
        hint, src = get_hint(s, code, d, level)
        assert src == "template" and guard(hint, d["broken_line"]), f"bug {n} L{level}: {hint}"
    print(f"bug {n}: {d['category']:<8} {d['type']:<18} line {d['line']}  ok")

# coloured traceback still parses
from tutor_core import parse
p = parse('\x1b[35mFile \x1b[0m\x1b[35m"x.py"\x1b[0m, line \x1b[35m2\x1b[0m\n\x1b[1;35mTypeError\x1b[0m: \x1b[35mbad\x1b[0m',
          "x.py", "a\nb\n")
assert p["type"] == "TypeError" and p["line"] == 2 and p["msg"] == "bad", p

# fixed code -> None
assert diagnose('age = int(input())\nprint("Age: " + str(age))\n', "18", "Age: 18") is None
assert diagnose("print(6)\r\n", "", "6\n") is None  # whitespace-insensitive compare

# output compare keeps line breaks and inner spaces (fix 1)
assert diagnose('print(" ".join(input().split()))', "a b c", "a\nb\nc")["category"] == "Logic"
assert diagnose('print("Age:  18")', "", "Age: 18")["category"] == "Logic"
assert diagnose('print("a  ")\nprint("b")', "", "a\nb") is None  # trailing spaces ignored

# student code can't read keys (fix 2); temp folders are cleaned up (fix 5)
import tempfile
from tutor_core import run, template_hint
os.environ["DEMO_API_KEY"] = "secret123"
before = len([p for p in os.listdir(tempfile.gettempdir()) if p.startswith("socratic_")])
assert "secret123" not in run('import os; print(os.environ.get("DEMO_API_KEY"))', "")["stdout"]
assert len([p for p in os.listdir(tempfile.gettempdir()) if p.startswith("socratic_")]) == before

# spec quoted in a hint gets its full stop (fix 3)
h = template_hint({"category": "Logic", "stdout": "3", "expected": "6"}, 2, {"what": "add up a list of numbers"})
assert "numbers. Trace" in h, h

# a normal question without a model gets a different reply from the hint (fix 4)
d3 = diagnose(open(os.path.join(HERE, "bug3_type.py")).read(), "18", "Age: 18")
assert get_hint(SPECS["3"], "", d3, 1, "why is line 2 wrong?")[0] != get_hint(SPECS["3"], "", d3, 1)[0]

# infinite loop -> hang
assert diagnose("while True:\n    pass\n", "", "")["category"] == "Runtime hang"

# guard
broken = 'print("Age: " + age)'
assert not guard('Try print("Age: " + str(age)) instead.', broken)
assert not guard("Use this:\n```python\nprint(x)\n```", broken)
assert not guard("Change it to `str(age)`.", broken)
assert guard("Look at line 2. What type is age when you join it to a string?", broken)
assert not guard(f'Look at {broken} on line 2. What type is age there?', broken)  # an exact quote can hold the fix
assert not guard("Change line 2 to if marks > 40: and run it again.", "if marks > 40")  # fix leak: added colon
assert not guard("Write average = sum(nums) / len(nums) if nums else 0 on line 2.", "average = sum(nums) / len(nums)")  # fix leak
assert all(guard(t, "") for ts in TEMPLATES.values() for t in ts)

# hint state
s = update_state(None, ("TypeError", 2))
assert s["level"] == 1
s = update_state(s, ("TypeError", 2)); assert s["level"] == 2
s = update_state(s, ("TypeError", 2)); assert s["level"] == 3
s = update_state(s, ("TypeError", 2)); assert s["level"] == 3
s = update_state(s, ("NameError", 5)); assert s["level"] == 1

# refusal
for q in ("just give me the answer", "Can you fix it for me?", "what's the answer", "show me the code"):
    assert ANSWER_BEGGING.search(q), q
assert not ANSWER_BEGGING.search("why does line 2 fail?")
assert get_hint(SPECS["3"], "", {"category": "Types"}, 1, "just give me the answer")[1] == "refusal"

# understanding check on a vague spec: two nudges, no code
text, _ = check_spec({"what": "add up numbers", "takes": "numbers", "prints": "sum", "input": "1 2 3", "expected": "6"})
assert text.count("\n- ") == 2 and guard(text), text

# plans: with no model, the hint and check return the plan's fallback as a template
for n, level in (("1", 1), ("3", 2)):
    code = open(os.path.join(HERE, SPECS[n]["file"]), encoding="utf-8").read()
    d = diagnose(code, SPECS[n]["input"], SPECS[n]["expected"])
    assert get_hint(SPECS[n], code, d, level) == (hint_plan(SPECS[n], code, d, level)["fallback"], "template")
assert get_hint(SPECS["3"], "", d3, 1, "why is line 2 wrong?") == (
    hint_plan(SPECS["3"], "", d3, 1, "why is line 2 wrong?")["fallback"], "template")
SPEC1 = {k: SPECS["1"][k] for k in ("what", "takes", "prints", "input", "expected")}  # the text fields only
assert check_spec(SPEC1) == (spec_plan(SPEC1)["fallback"], "template")
assert check_spec({"what": "add up numbers", "takes": "numbers", "prints": "sum", "input": "1 2 3", "expected": "6"}) == (
    spec_plan({"what": "add up numbers", "takes": "numbers", "prints": "sum", "input": "1 2 3", "expected": "6"})["fallback"], "template")
assert get_hint(SPECS["3"], "", {"category": "Types"}, 1, "just give me the answer") == (REFUSAL, "refusal")

# a reply after a hint: the model sees the chat since the run, and the no-model reply moves on
chat = [{"from": "tutor", "text": "What do you expect age to hold?"}, {"from": "you", "text": "a number"},
        {"from": "run", "text": "Run: TypeError"}]
u = hint_plan(SPECS["3"], "", d3, 1, "the age", chat)["user"]
assert "Tutor: What do you expect age to hold?\nStudent: a number" in u and "Run:" not in u, u
assert "The student wrote: the age" in u and "Never ask the same question twice" in u, u
assert "Conversation since" not in hint_plan(SPECS["3"], "", d3, 1)["user"]
assert hint_plan(SPECS["3"], "", d3, 1, "the age")["fallback"] == hint_plan(SPECS["3"], "", d3, 2)["fallback"]
assert hint_plan(SPECS["3"], "", d3, 3, "the age")["fallback"] not in [t.format(line=2) for t in TEMPLATES["Types"]]
l3 = hint_plan(SPECS["3"], "", d3, 3)["fallback"]  # already shown in the chat, so a level-2 reply skips it
assert hint_plan(SPECS["3"], "", d3, 2, "?", [{"from": "tutor", "text": l3}])["fallback"].startswith("Try adding a print()")

print("all checks passed")
