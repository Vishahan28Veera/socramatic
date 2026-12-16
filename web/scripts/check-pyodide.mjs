// Runs tutor_core.diagnose in Pyodide (the same engine the browser loads) on every sample.
// Run: npm run check:py
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPyodide } from "pyodide";

const PY = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "py");
const read = (name) => readFileSync(join(PY, name), "utf8");
const specs = JSON.parse(read("specs.json"));

// One-line edit per sample that turns the buggy program into a correct one.
const FIXES = {
  1: ["if marks > 40\n", "if marks > 40:\n"],
  2: ["print(totl)", "print(total)"],
  3: ['"Age: " + age', '"Age: " + str(age)'],
  4: ["range(len(nums) + 1)", "range(len(nums))"],
  5: ["average = sum(nums) / len(nums)", "average = sum(nums) / len(nums) if nums else 0"],
  6: ["    total = n", "    total += n"],
};

const pyodide = await loadPyodide();
pyodide.FS.mkdirTree("/py");
for (const name of ["tutor_core.py", "runner.py"]) pyodide.FS.writeFile(`/py/${name}`, read(name));
pyodide.runPython(`
import json, sys
sys.path.insert(0, "/py")
import tutor_core
import runner  # installs runner.run as tutor_core.run
def check(code, sample_in, expected):
    return json.dumps(tutor_core.diagnose(code, sample_in, expected))
`);
const check = pyodide.globals.get("check");
const diagnose = (code, sampleIn, expected) => JSON.parse(check(code, sampleIn, expected));

for (const [n, s] of Object.entries(specs)) {
  const buggy = read(s.file);
  const fix = FIXES[n];
  assert.ok(buggy.includes(fix[0]), `bug ${n}: fix target not found in ${s.file}`);
  const fixed = buggy.replace(fix[0], fix[1]);

  const d = diagnose(buggy, s.input, s.expected);
  assert.ok(d, `bug ${n}: expected a diagnosis`);
  assert.equal(d.type, s.error ?? "Wrong output", `bug ${n}: error type`);
  assert.equal(d.line, s.line, `bug ${n}: line`);
  assert.equal(diagnose(fixed, s.input, s.expected), null, `bug ${n}: corrected program should pass`);
  console.log(`bug ${n}: ${d.type} line ${d.line} ok, corrected program passes`);
}
// input("prompt") must not put the prompt into the output, or a correct program never matches its sample.
assert.equal(diagnose('n = int(input("Number: "))\nm = int(input("Another: "))\nprint("Total:", n + m)\n', "2\n3", "Total: 5"), null, "input prompt: not in the output");
const eof = diagnose("a = input()\nb = input()\n", "", "");
assert.equal(eof.type, "EOFError", "input past the sample: EOFError");
assert.equal(eof.line, 2, "input past the sample: on the second input line");
console.log("input: prompts stay out of the output; reading past the sample is an EOFError");
// Plans for the browser's AI path: the browser streams the model, then runs guard() on the text.
pyodide.runPython(`
import json as _json
def hint_plan_json(spec, code, d, level, question=""):
    return _json.dumps(tutor_core.hint_plan(_json.loads(spec), code, _json.loads(d), level, question))
def spec_plan_json(spec):
    return _json.dumps(tutor_core.spec_plan(_json.loads(spec)))
def template_text(d, level, spec):
    return tutor_core.template_hint(_json.loads(d), level, _json.loads(spec))
def guard_json(text, broken=""):
    return _json.dumps(tutor_core.guard(text, broken))
`);
const hintPlan = (spec, code, d, level, question = "") =>
  JSON.parse(pyodide.globals.get("hint_plan_json")(JSON.stringify(spec), code, JSON.stringify(d), level, question));
const specPlan = (spec) => JSON.parse(pyodide.globals.get("spec_plan_json")(JSON.stringify(spec)));
const guard = (text, broken = "") => JSON.parse(pyodide.globals.get("guard_json")(text, broken));
const REFUSAL = pyodide.runPython("tutor_core.REFUSAL");
{
  const s = specs["1"];
  const buggy = read(s.file);
  const d = diagnose(buggy, s.input, s.expected);
  const plan = hintPlan(s, buggy, d, 1);
  assert.equal(plan.system, undefined, "hint plan: no system prompt (the server owns it)");
  assert.equal(typeof plan.user, "string", "hint plan: user is a string");
  assert.equal(plan.broken, d.broken_line, "hint plan: broken is the diagnosis's broken line");
  const level1 = pyodide.globals.get("template_text")(JSON.stringify(d), 1, JSON.stringify(s));
  assert.equal(plan.fallback, level1, "hint plan: fallback is the level-1 template");
  assert.deepEqual(hintPlan(s, buggy, d, 1, "just give me the answer"), { text: REFUSAL, source: "refusal" }, "hint plan: refusal");
  assert.equal(hintPlan(s, buggy, d, 1, "why does this fail?").fallback, hintPlan(s, buggy, d, 2).fallback, "hint plan: a reply's fallback is the next hint");
  const { what, takes, prints, input, expected } = s; // spec_plan reads only these text fields
  const sp = specPlan({ what, takes, prints, input, expected });
  assert.ok(sp.fallback.startsWith("So your program should:"), "spec plan: restate fallback");
  assert.equal(sp.broken, "", "spec plan: no broken line");
  assert.equal(guard("Try:\n```python\nif marks > 40:\n```"), false, "guard: code fence rejected");
  assert.equal(guard("What do you expect line 2 to do?"), true, "guard: question accepted");
  console.log("plans: hint and spec fallbacks, refusal, and guard() as the browser uses them");
}

console.log("all Pyodide checks passed");
