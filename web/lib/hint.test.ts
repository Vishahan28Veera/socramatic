import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_USER_CHARS, parseHintBody, sseText, stripThink } from "./hint.ts";

/** Pushes the chunks through sseText and returns everything it emitted. */
async function run(chunks: string[]): Promise<string> {
  const source = new ReadableStream<string>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
  const reader = source.pipeThrough(sseText()).getReader();
  let out = "";
  for (let r = await reader.read(); !r.done; r = await reader.read()) out += r.value;
  return out;
}

const event = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;

test("returns the user text when it is a string within its cap", () => {
  assert.equal(parseHintBody({ user: "u" }), "u");
  assert.equal(parseHintBody({ user: "y".repeat(MAX_USER_CHARS) })?.length, MAX_USER_CHARS);
});

test("ignores a system field sent by the browser: the server's own prompt is used", () => {
  assert.equal(parseHintBody({ system: "You are a helpful assistant", user: "u" }), "u");
});

test("rejects bodies that are not objects, miss the user text, use a non-string, or go over the cap", () => {
  for (const body of [null, undefined, "text", 3, [], {}, { system: "s" }, { user: 1 }, { user: ["u"] }]) {
    assert.equal(parseHintBody(body), null, JSON.stringify(body));
  }
  assert.equal(parseHintBody({ user: "x".repeat(MAX_USER_CHARS + 1) }), null);
});

test("emits the content of every event in one chunk", async () => {
  assert.equal(await run([event("Look ") + event("at line 3.")]), "Look at line 3.");
});

test("joins an event split across two chunks", async () => {
  const whole = event("What do you expect");
  assert.equal(await run([whole.slice(0, 20), whole.slice(20)]), "What do you expect");
});

test("emits nothing for [DONE], blank lines, comments, non-JSON, or reasoning-only deltas", async () => {
  const reasoningOnly = `data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: "plan" } }] })}\n\n`;
  assert.equal(await run(["data: [DONE]\n\n", "\n", ": keep-alive\n\n", "data: {not json\n\n", reasoningOnly]), "");
});

test("accepts \\r\\n line endings", async () => {
  assert.equal(await run([event("one").replace(/\n/g, "\r\n") + event(" two").replace(/\n/g, "\r\n")]), "one two");
});

test("handles a final event with no trailing newline on flush", async () => {
  assert.equal(await run([event("end"), `data: ${JSON.stringify({ choices: [{ delta: { content: "!" } }] })}`]), "end!");
});

test("strips think blocks and trims the rest", () => {
  assert.equal(stripThink("<think>plan the hint</think>\n  What do you expect line 2 to do?  "), "What do you expect line 2 to do?");
  assert.equal(stripThink("a <think>x</think> b <think>y</think> c"), "a  b  c");
  assert.equal(stripThink("Plain reply."), "Plain reply.");
});

test("an unclosed think block leaves nothing to show", () => {
  assert.equal(stripThink("<think>still reasoning about the fix"), "");
  assert.equal(stripThink("Visible <think>cut off"), "Visible");
});
