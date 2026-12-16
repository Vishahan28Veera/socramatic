// Runs the tutor engine (tutor_core.py + runner.py) in Pyodide, off the main thread.
// Protocol: {id, fn, args} in, {id, result} or {id, error} out. Results are plain JSON.
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs";

// JSON has no tuples, so keys that arrive as arrays go back to tuples before the engine compares them.
const BRIDGE = `
import json
import sys
sys.path.insert(0, "/py")
import tutor_core
import runner  # noqa: installs runner.run as tutor_core.run

def _key(k):
    return tuple(k) if isinstance(k, list) else k

def _call(fn, args_json):
    a = json.loads(args_json)
    if fn == "diagnose":
        out = tutor_core.diagnose(*a)
    elif fn == "hint_plan":
        spec, code, diag, level, question, history = a
        if diag:
            diag = {**diag, "key": _key(diag.get("key"))}
        out = tutor_core.hint_plan(spec, code, diag, level, question, history)
    elif fn == "spec_plan":
        out = tutor_core.spec_plan(a[0])
    elif fn == "guard":
        out = tutor_core.guard(a[0], a[1])
    elif fn == "update_state":
        state = a[0]
        if state:
            state = {**state, "key": _key(state.get("key"))}
        out = tutor_core.update_state(state, _key(a[1]))
    elif fn == "numbered":
        out = tutor_core.numbered(a[0])
    else:
        raise ValueError("unknown function: " + fn)
    return json.dumps(out)
`;

const INDEX = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";

const ready = (async () => {
  const py = await loadPyodide({ indexURL: INDEX });
  py.FS.mkdirTree("/py");
  for (const name of ["tutor_core.py", "runner.py"]) {
    const res = await fetch(`/py/${name}`);
    if (!res.ok) throw new Error(`could not load /py/${name}: ${res.status}`);
    py.FS.writeFile(`/py/${name}`, await res.text());
  }
  py.runPython(BRIDGE);
  return py;
})();

self.onmessage = async ({ data: { id, fn, args } }) => {
  try {
    const py = await ready;
    if (fn === "ping") {
      self.postMessage({ id, result: true });
      return;
    }
    const call = py.globals.get("_call");
    const out = call(fn, JSON.stringify(args ?? []));
    call.destroy();
    self.postMessage({ id, result: JSON.parse(out) });
  } catch (e) {
    self.postMessage({ id, error: String((e && e.message) || e) });
  }
};
