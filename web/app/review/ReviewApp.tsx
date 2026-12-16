"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Logo } from "@/components/Logo";
import {
  checkSpec, diagnose, getHint, ready, updateState,
  type Diagnosis, type HintState, type Spec,
} from "@/lib/tutor-client";
import s from "./review.module.css";

const BLANK: Spec = { what: "", takes: "", prints: "", input: "", expected: "" };
const FAILED = "The tutor could not finish that step. Try again.";

type Level = 1 | 2 | 3;
type Field = "what" | "takes" | "prints" | "input" | "expected";
type Msg = { from: "tutor" | "you" | "run"; text: string; tag?: string; hint?: boolean; ok?: boolean };

// The plan is asked in the chat, one question at a time, in this order.
const QUESTIONS: [Field, string][] = [
  ["what", "What should your program do?"],
  ["takes", "What does it take in?"],
  ["prints", "What should it print?"],
  ["input", "What sample input will you test it with? Type it exactly as you'd enter it."],
  ["expected", "What should it print for that sample input?"],
];
const INTRO: Msg[] = [
  { from: "tutor", text: "Let's plan your program before you write it. Five quick questions." },
  { from: "tutor", text: QUESTIONS[0][1] },
];

export default function ReviewApp() {
  const [spec, setSpec] = useState<Spec>(BLANK);
  const [stage, setStage] = useState<"spec" | "code">("spec");
  const [step, setStep] = useState(0); // which plan question is being answered; 5 = all answered
  const [checks, setChecks] = useState(0);
  const [code, setCode] = useState("");
  const [hstate, setHstate] = useState<HintState | null>(null);
  const [diag, setDiag] = useState<Diagnosis | null>(null);
  const [fixed, setFixed] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(INTRO);
  const [draft, setDraft] = useState("");
  const [scroll, setScroll] = useState(0); // editor scroll, so line numbers and the error band follow the code
  const [starting, setStarting] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const codeRef = useRef<HTMLTextAreaElement>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ready().then(
      () => setStarting(false),
      () => {
        setStarting(false);
        setError("The Python engine did not start. Reload the page to try again.");
      },
    );
  }, []);

  useEffect(() => {
    if (stage === "code") codeRef.current?.focus();
  }, [stage]);

  // Keep the newest message in view.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  const working = busy !== null || starting;
  const level = diag ? (hstate?.level ?? 0) : 0;
  const planning = stage === "spec" && step < QUESTIONS.length;
  const canSend = !working && (planning || (stage === "code" && diag !== null));
  const lastHint = msgs.findLastIndex((m) => m.hint);

  const push = (...m: Msg[]) => setMsgs((prev) => [...prev, ...m]);
  // Streamed text goes into the newest message.
  const setLast = (text: string) =>
    setMsgs((prev) => (prev.length ? [...prev.slice(0, -1), { ...prev[prev.length - 1], text }] : prev));

  // Every engine call goes through here: one call at a time, and a plain message if it fails.
  async function work(label: string, failMsg: string, fn: () => Promise<void>) {
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch {
      setError(failMsg);
    } finally {
      setBusy(null);
    }
  }

  function reset() {
    setSpec(BLANK);
    setCode("");
    setStage("spec");
    setStep(0);
    setChecks(0);
    setHstate(null);
    setDiag(null);
    setFixed(false);
    setMsgs(INTRO);
    setDraft("");
    draftRef.current?.focus();
  }

  function check(next: Spec) {
    push({ from: "tutor", text: "" });
    work("Checking your plan…", FAILED, async () => {
      const r = await checkSpec(next, setLast);
      setLast(r.text);
      setChecks((c) => c + 1);
    });
  }

  function answerPlan(text: string) {
    const next = { ...spec, [QUESTIONS[step][0]]: text };
    setSpec(next);
    setStep(step + 1);
    push({ from: "you", text });
    if (step + 1 < QUESTIONS.length) push({ from: "tutor", text: QUESTIONS[step + 1][1] });
    else check(next);
  }

  function redoPlan() {
    setStep(0);
    push({ from: "tutor", text: "Let's go through it again. Change whatever you need." }, { from: "tutor", text: QUESTIONS[0][1] });
    draftRef.current?.focus();
  }

  function startCode() {
    setStage("code");
    push({ from: "tutor", text: "Your plan is set. Write your code on the left and press Run." });
  }

  // Shows the next hint for d, streaming it into a new tutor message.
  async function hint(d: Diagnosis, state: HintState | null) {
    const next = await updateState(state, d.key);
    setHstate(next);
    push({ from: "tutor", text: "", tag: `Hint ${next.level} of 3 · ${d.category}`, hint: true });
    const h = await getHint(spec, code, d, next.level as Level, "", setLast);
    setLast(h.hint);
  }

  function run() {
    work("Running…", FAILED, async () => {
      const d = await diagnose(code, spec.input, spec.expected);
      if (d === null) {
        setDiag(null);
        setFixed(true);
        setHstate(null);
        push({ from: "run", text: "Fixed! Your output matches your sample.", ok: true });
        return;
      }
      setDiag(d);
      setFixed(false);
      push({ from: "run", text: `Run: ${d.type}${d.line != null ? `, line ${d.line}` : ""}` });
      await hint(d, hstate);
    });
  }

  function nextHint() {
    if (diag) work("Working…", FAILED, () => hint(diag, hstate));
  }

  function ask(q: string) {
    if (!diag) return;
    const d = diag;
    push({ from: "you", text: q }, { from: "tutor", text: "" });
    work("Working…", FAILED, async () => {
      const h = await getHint(spec, code, d, (hstate?.level ?? 1) as Level, q, setLast);
      setLast(h.hint);
    });
  }

  function send() {
    const text = draft.trim();
    if (!text || !canSend) return;
    setDraft("");
    if (planning) answerPlan(text);
    else ask(text);
  }

  // Enter sends; Shift+Enter adds a line (sample input can be several lines).
  const onDraftKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const placeholder = planning
    ? "Type your answer… (Shift+Enter for a new line)"
    : stage === "spec"
      ? "Continue to code, or redo your plan."
      : diag
        ? "Ask the tutor about the error…"
        : "Run your code, then ask about any error.";

  const outSummary = fixed ? "Fixed" : diag ? `${diag.type}${diag.line != null ? ` on line ${diag.line}` : ""}` : "Not run yet";
  const lines = code.split("\n").length;
  const hitLine = diag?.line ?? null;

  return (
    <div className={`${s.page} glow-bg`}>
      <h1 className={s.srOnly}>Socratic debugging tutor</h1>
      <header className={s.top}>
        <Logo size={26} fontSize={18} />
        <div className={s.tools}>
          <button className="btn btn-outline btn-icon" aria-label="Start over" onClick={reset} disabled={busy !== null}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3.5 9a5.5 5.5 0 1 0 1.7-4M3.5 2.5v3h3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {stage === "code" && (
            <>
              <button className="btn btn-outline" onClick={nextHint} disabled={!diag || level >= 3 || working}>Next hint</button>
              <button className="btn btn-solid" onClick={run} disabled={working}>
                <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg>
                Run code
              </button>
            </>
          )}
          <form action="/auth/signout" method="post">
            <button className="btn btn-outline" type="submit">Sign out</button>
          </form>
        </div>
      </header>

      <main className={s.code}>
        <label htmlFor="code" className={s.file}>main.py{stage === "spec" ? " · finish your plan in the chat first" : ""}</label>
        <div className={s.editor}>
          <div className={s.gutter} aria-hidden="true" style={{ transform: `translateY(${-scroll}px)` }}>
            {Array.from({ length: lines }, (_, i) => (
              <span key={i} className={i + 1 === hitLine ? s.hitNo : undefined}>{i + 1}</span>
            ))}
          </div>
          {hitLine != null && hitLine <= lines && (
            <div className={s.band} aria-hidden="true" style={{ transform: `translateY(${(hitLine - 1) * 28.8 - scroll}px)` }} />
          )}
          <textarea
            id="code"
            ref={codeRef}
            className={s.codeInput}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onScroll={(e) => setScroll(e.currentTarget.scrollTop)}
            readOnly={stage === "spec"}
            placeholder={stage === "spec" ? "" : "Write or paste your Python here."}
            spellCheck={false}
          />
        </div>

        <details className={s.out} open>
          <summary>
            <span>Output{spec.input ? ` · input ${spec.input.split("\n")[0]}` : ""}</span>
            <span className={fixed ? s.okText : diag ? s.errText : undefined}>{outSummary}</span>
          </summary>
          {(diag || fixed) && (
            <div className={s.outBody}>
              {diag && <pre className={s.errText}>{diag.msg}</pre>}
              {diag?.stdout && <pre>{diag.stdout}</pre>}
              {fixed && <p className={s.okText}>Your output matches your sample.</p>}
            </div>
          )}
        </details>
      </main>

      <aside aria-label="Tutor chat" className={s.chat}>
        <div className={s.chatHead}>
          <strong>Tutor</strong>
          {diag && (
            <div className={s.meter} role="img" aria-label={`Hint level ${level} of 3`}>
              {[1, 2, 3].map((n) => <span key={n} className={n <= level ? s.on : undefined} />)}
            </div>
          )}
        </div>
        {stage === "code" && (
          <details className={s.plan}>
            <summary>Plan · <b>{spec.what}</b></summary>
            <dl>
              <dt>Takes</dt><dd>{spec.takes}</dd>
              <dt>Prints</dt><dd>{spec.prints}</dd>
              <dt>Sample</dt><dd>{spec.input} → {spec.expected}</dd>
            </dl>
          </details>
        )}
        <div ref={listRef} className={s.list} aria-live="polite" aria-busy={busy !== null}>
          {msgs.map((m, i) => (
            <div key={i} className={`${s.msg} ${s[m.from]} ${i === lastHint ? s.current : ""} ${m.ok ? s.okText : ""}`}>
              {m.tag && <p className={s.tag}>{m.tag}</p>}
              <p className={s.text}>{m.text || "…"}</p>
            </div>
          ))}
          {stage === "spec" && step === QUESTIONS.length && checks > 0 && !working && (
            <div className={s.choices}>
              <button className="btn btn-solid" onClick={startCode}>Continue to code →</button>
              {checks < 2 && <button className="btn btn-outline" onClick={redoPlan}>Redo my plan</button>}
            </div>
          )}
        </div>
        <p className={s.status} role="status">{starting ? "Starting Python…" : (busy ?? "")}</p>
        {error && <p className={s.alert} role="alert">{error}</p>}
        <div className={s.compose}>
          <label htmlFor="draft" className={s.srOnly}>Message the tutor</label>
          <textarea
            id="draft"
            ref={draftRef}
            className={s.draft}
            rows={1}
            placeholder={placeholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onDraftKey}
            disabled={!planning && !(stage === "code" && diag)}
            autoFocus
          />
          <button className="btn btn-solid" onClick={send} disabled={!canSend || !draft.trim()}>Send</button>
        </div>
        <p className={s.note}>The tutor answers with questions. It won&apos;t write the fix.</p>
      </aside>
    </div>
  );
}
