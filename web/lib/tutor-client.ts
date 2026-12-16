// Browser API for the tutor engine. tutor_core runs in a Web Worker (public/tutor-worker.js).
import { stripThink } from "./hint.ts";

export type DiagKey = [string, number | null];

export type Diagnosis = {
  category: string;
  type: string;
  msg: string;
  line: number | null;
  context: string;
  broken_line: string;
  key: DiagKey;
  stdout?: string;
  expected?: string;
};

export type Spec = {
  what: string;
  takes: string;
  prints: string;
  input: string;
  expected: string;
};

export type HintState = { key: DiagKey; level: number };

export type HintSource = "llm" | "template" | "refusal";

const TIMEOUT_MS = 5000;
const TIMED_OUT = Symbol("timed out");
const RESTARTED = "tutor worker restarted";

type Engine = {
  worker: Worker;
  pending: Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>;
};

let engine: Engine | null = null;
let nextId = 1;

function start(): Engine {
  const worker = new Worker("/tutor-worker.js", { type: "module" });
  const e: Engine = { worker, pending: new Map() };
  worker.onmessage = ({ data }: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
    const p = e.pending.get(data.id);
    if (!p) return;
    e.pending.delete(data.id);
    if (data.error !== undefined) p.reject(new Error(data.error));
    else p.resolve(data.result);
  };
  worker.onerror = (ev) => {
    if (engine === e) engine = null;
    for (const p of e.pending.values()) p.reject(new Error(ev.message || "tutor worker failed"));
    e.pending.clear();
  };
  return e;
}

function call<T>(fn: string, args: unknown[] = []): Promise<T> {
  const e = (engine ??= start());
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    e.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    e.worker.postMessage({ id, fn, args });
  });
}

/** Resolves once Pyodide and the engine are loaded. */
export async function ready(): Promise<void> {
  await call<boolean>("ping");
}

/**
 * Runs the student code and diagnoses it. Null means the program ran and matched the sample.
 * Pyodide cannot be interrupted mid-run, so after 5 s (counted once loaded) the worker is
 * replaced and the timeout diagnosis is returned.
 */
export async function diagnose(code: string, input: string, expected: string): Promise<Diagnosis | null> {
  await ready();
  const used = engine;
  // A sibling's timeout can restart the worker under this call too: that is a timeout for this code as well.
  const run = call<Diagnosis | null>("diagnose", [code, input, expected]).catch((e: Error): typeof TIMED_OUT => {
    if (e.message === RESTARTED) return TIMED_OUT;
    throw e;
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), TIMEOUT_MS);
  });
  const result = await Promise.race([run, timeout]).finally(() => clearTimeout(timer));
  if (result !== TIMED_OUT) return result;

  if (used && engine === used) engine = null;
  if (used) {
    used.worker.terminate();
    for (const p of used.pending.values()) p.reject(new Error(RESTARTED));
    used.pending.clear();
  }
  const context = await call<string>("numbered", [code]);
  return {
    category: "Runtime hang", type: "Timeout", msg: "no output after 5 seconds", line: null,
    context, broken_line: "", key: ["Timeout", null],
  };
}

type Prompt = { user: string; broken: string; fallback: string };
type Plan = { text: string; source: "refusal" } | Prompt;
type Answer = { text: string; source: HintSource };
type OnText = (text: string) => void;

const HINT_TIMEOUT_MS = 25000;
const CHECK_INTERVAL_MS = 100; // one guard call costs ~36 ms of Python, so checking every token falls behind the model
const guard = (text: string, broken: string) => call<boolean>("guard", [text, broken]);

/**
 * What of a guard-approved prefix may be shown mid-stream. Every shown prefix passed guard as part of the
 * whole reply so far, so no finished violation is inside it; the held-back tail covers one still being written.
 */
export function visible(text: string, broken: string): string {
  let out = text;
  if (out.split("`").length % 2 === 0) out = out.slice(0, out.lastIndexOf("`")); // an open `fragment` may still become code
  const words = broken.split(/\s+/).filter(Boolean).length;
  if (words) {
    const starts = [...out.matchAll(/\S+/g)].map((m) => m.index ?? 0);
    const hold = words + 2;
    out = starts.length > hold ? out.slice(0, starts[starts.length - hold]) : "";
  }
  return out.trimEnd();
}

// Streams the model reply. Any network or stream failure falls back to the template; only worker errors reject.
async function stream(p: Prompt, onText?: OnText): Promise<Answer> {
  const fallback: Answer = { text: p.fallback, source: "template" };
  let reader: ReadableStreamDefaultReader<Uint8Array>;
  try {
    const res = await fetch("/api/hint", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user: p.user }),
      signal: AbortSignal.timeout(HINT_TIMEOUT_MS),
    });
    if (res.status !== 200 || !res.body) return fallback;
    reader = res.body.getReader();
  } catch {
    return fallback;
  }
  const decoder = new TextDecoder();
  let acc = "";
  let lastCheck = -Infinity;
  for (;;) {
    const next = await reader.read().catch(() => undefined);
    if (!next) return fallback;
    if (next.done) break;
    acc += decoder.decode(next.value, { stream: true });
    if (performance.now() - lastCheck < CHECK_INTERVAL_MS) continue;
    const clean = stripThink(acc);
    if (!(await guard(clean, p.broken))) {
      await reader.cancel().catch(() => {});
      return fallback;
    }
    onText?.(visible(clean, p.broken));
    lastCheck = performance.now();
  }
  acc += decoder.decode();
  const final = stripThink(acc);
  if (!final || !(await guard(final, p.broken))) return fallback;
  onText?.(final);
  return { text: final, source: "llm" };
}

// onText only ever receives model text; refusals and fallbacks come back in the return value.
async function answer(plan: Plan, onText?: OnText): Promise<Answer> {
  if ("source" in plan) return { text: plan.text, source: plan.source };
  return stream(plan, onText);
}

export type ChatLine = { from: string; text: string };

/** What the model sees of the chat: tutor and student messages since the last run, the newest 8, each cut to 500 characters. */
export function recentChat(msgs: ChatLine[]): ChatLine[] {
  return msgs
    .slice(msgs.findLastIndex((m) => m.from === "run") + 1)
    .filter((m) => (m.from === "tutor" || m.from === "you") && m.text)
    .slice(-8)
    .map(({ from, text }) => ({ from, text: text.slice(0, 500) }));
}

export async function getHint(
  spec: Spec, code: string, diag: Diagnosis, level: 1 | 2 | 3, question = "", onText?: OnText, history: ChatLine[] = [],
) {
  const { text, source } = await answer(await call<Plan>("hint_plan", [spec, code, diag, level, question, history]), onText);
  return { hint: text, source };
}

export async function checkSpec(spec: Spec, onText?: OnText): Promise<Answer> {
  return answer(await call<Plan>("spec_plan", [spec]), onText);
}

export function updateState(state: HintState | null, key: DiagKey) {
  return call<HintState>("update_state", [state, key]);
}
