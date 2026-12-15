"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { Logo } from "@/components/Logo";
import {
  checkSpec, diagnose, getHint, ready, updateState,
  type Diagnosis, type HintState, type Spec,
} from "@/lib/tutor-client";
import s from "./review.module.css";

const BLANK: Spec = { what: "", takes: "", prints: "", input: "", expected: "" };
const FAILED = "The tutor could not finish that step. Try again.";

type Level = 1 | 2 | 3;
type Shown = { key: string; level: number; category: string; line: number | null; text: string };
type Field = "what" | "takes" | "prints" | "input" | "expected";

export default function ReviewApp() {
  const [spec, setSpec] = useState<Spec>(BLANK);
  const [stage, setStage] = useState<"spec" | "code">("spec");
  const [checks, setChecks] = useState(0);
  const [nudge, setNudge] = useState("");
  const [code, setCode] = useState("");
  const [hstate, setHstate] = useState<HintState | null>(null);
  const [diag, setDiag] = useState<Diagnosis | null>(null);
  const [fixed, setFixed] = useState(false);
  const [hints, setHints] = useState<Shown[]>([]);
  const [question, setQuestion] = useState("");
  const [starting, setStarting] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const whatRef = useRef<HTMLTextAreaElement>(null);
  const codeRef = useRef<HTMLTextAreaElement>(null);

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

  const locked = stage !== "spec";
  const working = busy !== null || starting;
  const level = diag ? (hstate?.level ?? 0) : 0;
  const set = (k: Field) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setSpec((p) => ({ ...p, [k]: e.target.value }));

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

  function clear(next: Spec, nextCode: string) {
    setSpec(next);
    setCode(nextCode);
    setStage("spec");
    setChecks(0);
    setNudge("");
    setHstate(null);
    setDiag(null);
    setFixed(false);
    setHints([]);
    setQuestion("");
  }

  function reset() {
    clear(BLANK, "");
    whatRef.current?.focus();
  }

  // Hints for one error stack up in order; a different error starts a new list.
  function addHint(d: Diagnosis, level: number, text: string) {
    const key = JSON.stringify(d.key);
    setHints((prev) => [
      ...(prev.length && prev[prev.length - 1].key === key ? prev : []),
      { key, level, category: d.category, line: d.line, text },
    ]);
  }

  // Streamed text goes into the newest card.
  function setLast(text: string) {
    setHints((prev) => (prev.length ? [...prev.slice(0, -1), { ...prev[prev.length - 1], text }] : prev));
  }

  function check() {
    setNudge("");
    work("Working…", FAILED, async () => {
      const r = await checkSpec(spec, setNudge);
      setNudge(r.text);
      setChecks((c) => c + 1);
    });
  }

  function run() {
    work("Running…", FAILED, async () => {
      const d = await diagnose(code, spec.input, spec.expected);
      if (d === null) {
        setDiag(null);
        setFixed(true);
        setHstate(null);
        setHints([]);
        return;
      }
      const next = await updateState(hstate, d.key);
      setDiag(d);
      setFixed(false);
      setHstate(next);
      addHint(d, next.level, "");
      const h = await getHint(spec, code, d, next.level as Level, "", setLast);
      setLast(h.hint);
    });
  }

  function nextHint() {
    if (!diag) return;
    const d = diag;
    work("Working…", FAILED, async () => {
      const next = await updateState(hstate, d.key);
      setHstate(next);
      addHint(d, next.level, "");
      const h = await getHint(spec, code, d, next.level as Level, "", setLast);
      setLast(h.hint);
    });
  }

  function ask() {
    const q = question.trim();
    if (!q || !diag || busy !== null) return;
    const d = diag;
    work("Working…", FAILED, async () => {
      const h = await getHint(spec, code, d, (hstate?.level ?? 1) as Level, q, setLast);
      setLast(h.hint);
      setQuestion("");
    });
  }

  const onAskKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      ask();
    }
  };

  return (
    <div className={`${s.page} grid-bg`}>
      <header className={s.top}>
        <div className={s.topLeft}>
          <Logo size={26} fontSize={18} />
          <span className={s.session}>Your program</span>
        </div>
        <div className={s.tools}>
          <button className="btn btn-icon" aria-label="Start over" onClick={reset} disabled={busy !== null}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3.5 9a5.5 5.5 0 1 0 1.7-4M3.5 2.5v3h3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {stage === "code" && (
            <>
              <button className="btn btn-outline" onClick={nextHint} disabled={!diag || working}>Next hint</button>
              <button className="btn btn-solid" onClick={run} disabled={working}>
                <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg>
                Run code
              </button>
            </>
          )}
          <span className={s.sep} aria-hidden="true" />
          <span className={s.avatar} aria-hidden="true">S</span>
        </div>
      </header>

      <div className={s.body}>
        <main className={s.main}>
          <h1 className={s.srOnly}>Socratic debugging tutor</h1>
          <p className={s.status} role="status" aria-live="polite">{starting ? "Starting Python…" : (busy ?? "")}</p>
          {error && <p className={s.alert} role="alert">{error}</p>}

          <section aria-label="Your plan" className={`card ${s.plan}`}>
            <p className="label" style={{ color: "var(--green)" }}>Your plan</p>
            <div className={s.fields}>
              <div className={s.wide}>
                <label htmlFor="what" className="label">What should your program do?</label>
                <textarea id="what" ref={whatRef} className={`field ${s.area}`} rows={3} value={spec.what} onChange={set("what")} readOnly={locked} />
              </div>
              <div>
                <label htmlFor="takes" className="label">What does it take in?</label>
                <input id="takes" type="text" className="field" value={spec.takes} onChange={set("takes")} readOnly={locked} />
              </div>
              <div>
                <label htmlFor="prints" className="label">What should it print?</label>
                <input id="prints" type="text" className="field" value={spec.prints} onChange={set("prints")} readOnly={locked} />
              </div>
              <div>
                <label htmlFor="sample" className="label">Sample input (exactly as typed)</label>
                <textarea id="sample" className={`field ${s.area}`} rows={2} value={spec.input} onChange={set("input")} readOnly={locked} />
              </div>
              <div>
                <label htmlFor="expected" className="label">Expected output for that input</label>
                <textarea id="expected" className={`field ${s.area}`} rows={2} value={spec.expected} onChange={set("expected")} readOnly={locked} />
              </div>
            </div>
            {stage === "spec" && (
              <div className={s.actions}>
                <button className="btn btn-outline" onClick={check} disabled={checks >= 2 || !spec.what.trim() || working}>
                  {checks === 0 ? "Check my plan" : "Re-check revised plan"}
                </button>
                {checks >= 1 && (
                  <button className="btn btn-solid" onClick={() => setStage("code")}>Continue to code →</button>
                )}
              </div>
            )}
            <div aria-live="polite" aria-busy={busy !== null}>
              {nudge && <p className={`card ${s.nudge}`}>{nudge}</p>}
            </div>
          </section>

          {stage === "code" && (
            <>
              <section aria-label="Your code" className={s.editor}>
                <div className={s.editorBar}>
                  <label htmlFor="code">Your code</label>
                  <span>Python 3 · runs in a sandbox</span>
                </div>
                <textarea
                  id="code"
                  ref={codeRef}
                  className={s.codeInput}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  spellCheck={false}
                  rows={12}
                />
              </section>

              <section aria-label="Run result" className={s.result}>
                <div className="card">
                  <p className="label">Input (stdin)</p>
                  <pre>{spec.input}</pre>
                </div>
                {fixed && (
                  <div className={`card ${s.fixed}`} role="status">
                    <p className="label">Fixed</p>
                    <p className={s.fixedText}>Fixed! Your output matches your sample.</p>
                  </div>
                )}
                {diag && (
                  <div className={`card ${s.error}`}>
                    <h2 className={`label ${s.debugHead}`}>
                      {`Debugging: ${diag.category} (${diag.type}${diag.line != null ? ` on line ${diag.line}` : ""})`}
                    </h2>
                    <pre>{diag.msg}</pre>
                    {diag.stdout && (
                      <details className={s.details}>
                        <summary>Program output</summary>
                        <pre className={s.output}>{diag.stdout}</pre>
                      </details>
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </main>

        {stage === "code" && (
          <aside aria-label="Tutor" className={s.tutor}>
            <div className={s.tutorHead}>
              <p className="label">Tutor</p>
              <div className={s.meter} role="img" aria-label={`Hint level ${level} of 3`}>
                {[1, 2, 3].map((n) => <span key={n} className={n <= level ? s.on : undefined} />)}
              </div>
            </div>
            {diag && <p className={s.levelText}>Hint level {level}/3</p>}
            <div aria-live="polite" aria-busy={busy !== null} className={s.hintList}>
              {hints.map((h, i) => (
                <div key={i} className={`card ${i === hints.length - 1 ? s.current : s.past}`}>
                  <p className={s.hintTag}>
                    {`Hint ${h.level} · ${h.category}${h.line != null ? ` · line ${h.line}` : ""}`.toUpperCase()}
                  </p>
                  <p className={s.hintText}>{h.text || "…"}</p>
                </div>
              ))}
            </div>
            {diag && level < 3 && (
              <div className={s.locked}>Hint 3 · Trace unlocks with “Next hint”, or when a run gives the same error again.</div>
            )}
            <div className={s.ask}>
              <label htmlFor="ask" className="label" style={{ display: "block", marginBottom: 8 }}>Ask the tutor a question</label>
              <div className={s.askRow}>
                <input
                  id="ask"
                  className="field"
                  type="text"
                  placeholder="Why does line 2 fail?"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={onAskKey}
                  readOnly={working}
                  disabled={!diag}
                />
                <button className="btn btn-solid" style={{ minHeight: 48 }} onClick={ask} disabled={!diag || working}>Ask</button>
              </div>
              <p className={s.askNote}>The tutor answers with questions. It won&apos;t write the fix.</p>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
