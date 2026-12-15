"""Streamlit page for the Socratic debugging tutor. Run: streamlit run app.py"""
import json
import os

import streamlit as st

from tutor_core import check_spec, diagnose, get_hint, update_state

HERE = os.path.dirname(os.path.abspath(__file__))
SPECS = json.load(open(os.path.join(HERE, "bugs", "specs.json"), encoding="utf-8"))
FIELDS = ("what", "takes", "prints", "input", "expected")

st.set_page_config(page_title="Socratic debugging tutor", page_icon="🦉")
st.markdown("<style>textarea { font-family: monospace !important; }</style>", unsafe_allow_html=True)

ss = st.session_state
ss.setdefault("stage", "spec")
ss.setdefault("checks", 0)
ss.setdefault("nudge", "")
ss.setdefault("code", "")
ss.setdefault("hint", None)      # (text, source)
ss.setdefault("hstate", None)    # {key, level}
ss.setdefault("diag", None)
ss.setdefault("fixed", False)
for f in FIELDS:
    ss.setdefault(f, "")


def reset():
    for k in list(ss.keys()):
        del ss[k]


def load_bug():
    pick = ss.bug_pick
    s = SPECS[pick.split()[0]]
    reset()
    ss.bug_pick = pick
    for f in FIELDS:
        ss[f] = s[f]
    ss.code = open(os.path.join(HERE, "bugs", s["file"]), encoding="utf-8").read()


def spec():
    return {f: ss[f] for f in FIELDS}


def show_hint(question=""):
    ss.hint = get_hint(spec(), ss.code, ss.diag, ss.hstate["level"], question)


def on_run():
    ss.diag = diagnose(ss.code, ss.input, ss.expected)
    ss.fixed = ss.diag is None
    if ss.fixed:
        ss.hint, ss.hstate = None, None
        return
    ss.hstate = update_state(ss.hstate, ss.diag["key"])
    show_hint()


def on_next_hint():
    ss.hstate = update_state(ss.hstate, ss.diag["key"])
    show_hint()


def on_ask():
    q = ss.question.strip()
    if q and ss.diag:
        show_hint(q)
    ss.question = ""


with st.sidebar:
    st.header("Rehearsal")
    st.selectbox("Test bug", [f"{n} {s['error'] or 'Logic bug'}" for n, s in SPECS.items()], key="bug_pick")
    st.button("Load test bug", on_click=load_bug)
    st.button("Reset", on_click=reset)

st.title("Socratic debugging tutor")
st.caption("Plan first, code second. I'll help you find bugs yourself. I won't hand you the answer.")

# ---------- Stage 1: spec ----------
st.subheader("1. Your plan")
locked = ss.stage != "spec"
st.text_area("What should your program do?", key="what", disabled=locked, height=80)
c1, c2 = st.columns(2)
c1.text_input("What does it take in?", key="takes", disabled=locked)
c2.text_input("What should it print?", key="prints", disabled=locked)
c1.text_area("Sample input (exactly as typed)", key="input", disabled=locked, height=80)
c2.text_area("Expected output for that input", key="expected", disabled=locked, height=80)

if not locked:
    b1, b2 = st.columns(2)
    if b1.button("Check my plan" if ss.checks == 0 else "Re-check revised plan",
                 disabled=ss.checks >= 2 or not ss.what.strip()):
        ss.nudge = check_spec(spec())[0]
        ss.checks += 1
        st.rerun()  # redraw so the button label and Continue button reflect the new count
    if ss.checks >= 1 and b2.button("Continue to code →", type="primary"):
        ss.stage = "code"
        st.rerun()
if ss.nudge:
    st.info(ss.nudge)

# ---------- Stage 2/3: code + debugging ----------
if ss.stage == "code":
    st.subheader("2. Your code")
    st.text_area("Write or paste your Python program, edit it here, then click Run.",
                 key="code", height=260)
    r1, r2 = st.columns(2)
    r1.button("▶ Run", on_click=on_run, type="primary")
    r2.button("Next hint", on_click=on_next_hint, disabled=ss.diag is None or ss.fixed)

    if ss.fixed:
        st.success("Fixed! Your output matches your sample.")
    elif ss.diag:
        d = ss.diag
        label = f"{d['type']}" + (f" on line {d['line']}" if d.get("line") else "")
        st.subheader(f"3. Debugging: {d['category']} ({label})")
        text, source = ss.hint
        st.info(f"**Hint level {ss.hstate['level']}/3**\n\n{text}")
        if d.get("stdout"):
            with st.expander("Program output"):
                st.code(d["stdout"])
        st.text_input("Ask the tutor a question", key="question", on_change=on_ask)
