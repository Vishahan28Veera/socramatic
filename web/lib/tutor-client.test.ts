import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { diagnose, getHint, recentChat, visible, type Diagnosis, type Spec } from "./tutor-client.ts";

// Stands in for the browser Worker: diagnose never answers (like student code stuck in a loop).
class FakeWorker {
  static made: FakeWorker[] = [];
  static plan: unknown = null; // what hint_plan and spec_plan answer
  static guards = 0; // how many guard calls the engine made
  static planArgs: unknown[] = []; // the arguments of the last hint_plan call
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  terminated = false;

  constructor() {
    FakeWorker.made.push(this);
  }

  postMessage({ id, fn, args }: { id: number; fn: string; args: unknown[] }) {
    if (fn === "diagnose") return;
    if (fn === "guard") FakeWorker.guards++;
    if (fn === "hint_plan") FakeWorker.planArgs = args;
    const result =
      fn === "numbered" ? `numbered:${args[0]}`
      : fn === "guard" ? !String(args[0]).includes("```")
      : fn === "hint_plan" || fn === "spec_plan" ? FakeWorker.plan
      : true;
    queueMicrotask(() => this.onmessage?.({ data: { id, result } }));
  }

  terminate() {
    this.terminated = true;
  }
}

const timeoutFor = (code: string) => ({
  category: "Runtime hang", type: "Timeout", msg: "no output after 5 seconds", line: null,
  context: `numbered:${code}`, broken_line: "", key: ["Timeout", null],
});

test("two hanging diagnose calls each return the timeout for their own code", async () => {
  Object.assign(globalThis, { Worker: FakeWorker });
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const a = diagnose("while True: pass  # A", "", "x");
    const b = diagnose("while True: pass  # B", "", "x");
    await new Promise((resolve) => setImmediate(resolve)); // ready() done, both 5 s timers started
    mock.timers.tick(5000);
    const [ra, rb] = await Promise.all([a, b]);
    assert.deepEqual(ra, timeoutFor("while True: pass  # A"));
    assert.deepEqual(rb, timeoutFor("while True: pass  # B"));
    assert.equal(FakeWorker.made[0].terminated, true);
  } finally {
    mock.timers.reset();
    delete (globalThis as { Worker?: unknown }).Worker;
  }
});

test("visible cuts an open backtick fragment and holds back the words that could become the fixed line", () => {
  assert.equal(visible("use `x` and `y", ""), "use `x` and");
  assert.equal(visible("hello there world", ""), "hello there world");
  assert.equal(visible("a b c d e f g h", "one two three"), "a b c"); // 3-word broken line holds back 5 words
  assert.equal(visible("a b", "one two three"), "");
});

const FALLBACK = "Template hint.";
const PLAN = { user: "u", broken: "total = total + step", fallback: FALLBACK };
const spec: Spec = { what: "", takes: "", prints: "", input: "", expected: "" };
const diag: Diagnosis = {
  category: "Logic", type: "Wrong", msg: "", line: 1, context: "", broken_line: PLAN.broken, key: ["Wrong", 1],
};
const enc = new TextEncoder();

// The engine reads performance.now(); a fake clock moves forward by each chunk's gap, so spacing is deterministic.
let clock = 0;

let cancelled = false; // set when the engine cancels the body reader

// A /api/hint reply that hands out one chunk per read, each gapMs after the last; then it ends, or errors if asked.
function reply(chunks: string[], then: "end" | "error" = "end", gapMs = 150) {
  const parts = [...chunks];
  cancelled = false;
  return new Response(new ReadableStream<Uint8Array>({
    pull(c) {
      clock += gapMs;
      const part = parts.shift();
      if (part !== undefined) c.enqueue(enc.encode(part));
      else if (then === "error") c.error(new Error("stream broke"));
      else c.close();
    },
    cancel() {
      cancelled = true;
    },
  }), { status: 200 });
}

async function streamed(res: Response) {
  const realFetch = globalThis.fetch;
  const now = mock.method(performance, "now", () => clock);
  clock = 0;
  Object.assign(globalThis, { Worker: FakeWorker, fetch: async () => res });
  FakeWorker.plan = PLAN;
  FakeWorker.guards = 0;
  const seen: string[] = [];
  try {
    const out = await getHint(spec, "code", diag, 1, "", (text) => seen.push(text));
    return { out, seen, guards: FakeWorker.guards };
  } finally {
    now.mock.restore();
    globalThis.fetch = realFetch;
    delete (globalThis as { Worker?: unknown }).Worker;
  }
}

test("a streamed reply shows growing guard-approved prefixes and returns the full text", async () => {
  const { out, seen } = await streamed(reply(["Look at ", "the loop ", "and check ", "the counter ", "variable."]));
  assert.deepEqual(out, { hint: "Look at the loop and check the counter variable.", source: "llm" });
  assert.equal(seen.at(-1), "Look at the loop and check the counter variable.");
  for (let i = 0; i + 1 < seen.length; i++) assert.ok(seen[i + 1].startsWith(seen[i]));
  // The last 6 words (the broken-line window) are only shown once the reply is complete.
  assert.ok(seen.slice(0, -1).every((text) => !/counter|variable/.test(text)));
});

test("a fence that appears mid-stream falls back, and no fence is ever shown", async () => {
  // The fence arrives in the second chunk, with text still to come: guard rejects it mid-stream and the read is cancelled.
  const { out, seen } = await streamed(reply(["Look at the loop and check the counter ", "```python x```", " and more"]));
  assert.deepEqual(out, { hint: FALLBACK, source: "template" });
  assert.ok(seen.every((text) => !text.includes("```")));
  assert.equal(cancelled, true, "the mid-stream guard must cancel the body, not wait for the end");
});

test("chunks that arrive faster than the check interval cause fewer guard calls than chunks", async () => {
  const words = Array.from({ length: 20 }, (_, i) => `w${i}`);
  const chunks = words.map((w, i) => (i ? ` ${w}` : w));
  const { out, guards } = await streamed(reply(chunks, "end", 10));
  assert.deepEqual(out, { hint: words.join(" "), source: "llm" });
  assert.ok(guards < chunks.length, `${guards} guard calls for ${chunks.length} chunks`);
});

test("a 204 from /api/hint falls back without showing any model text", async () => {
  const { out, seen } = await streamed(new Response(null, { status: 204 }));
  assert.deepEqual(out, { hint: FALLBACK, source: "template" });
  assert.deepEqual(seen, []);
});

test("a body stream that errors mid-way falls back instead of rejecting", async () => {
  const { out } = await streamed(reply(["Look at the loop and check the counter "], "error"));
  assert.deepEqual(out, { hint: FALLBACK, source: "template" });
});

test("recentChat keeps only tutor and student messages since the last run, the newest 8, each capped", () => {
  const msgs = [
    { from: "you", text: "before the run" },
    { from: "run", text: "Run: TypeError, line 2" },
    { from: "tutor", text: "" }, // a reply still streaming
    ...Array.from({ length: 9 }, (_, i) => ({ from: i % 2 ? "you" : "tutor", text: `m${i}`, tag: "x" })),
    { from: "you", text: "y".repeat(600) },
  ];
  const out = recentChat(msgs);
  assert.equal(out.length, 8);
  assert.deepEqual(out[0], { from: "tutor", text: "m2" });
  assert.equal(out[7].text.length, 500);
  assert.ok(out.every((m) => Object.keys(m).join() === "from,text"));
});

test("getHint passes the chat history to hint_plan", async () => {
  Object.assign(globalThis, { Worker: FakeWorker });
  FakeWorker.plan = { text: "refused", source: "refusal" };
  const history = [{ from: "tutor", text: "What does age hold?" }, { from: "you", text: "a number" }];
  await getHint({} as Spec, "code", {} as Diagnosis, 1, "the age", undefined, history);
  assert.deepEqual(FakeWorker.planArgs.slice(4), ["the age", history]);
});
