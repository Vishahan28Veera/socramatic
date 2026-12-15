"""Pyodide runner: replaces tutor_core.run (which uses a subprocess Pyodide cannot start)."""
import io
import os
import runpy
import sys
import traceback

import tutor_core

PATH = "/tmp/student_code.py"  # tutor_core.parse matches this path in the traceback frames


def run(code, stdin):
    """Same return shape as tutor_core.run, minus the timeout (the browser client enforces it)."""
    stdin = stdin if stdin.endswith("\n") else stdin + "\n"  # input() on an empty sample reads ""
    os.makedirs("/tmp", exist_ok=True)
    with open(PATH, "w", encoding="utf-8") as f:
        f.write(code)
    out, err = io.StringIO(), io.StringIO()
    saved = sys.stdin, sys.stdout, sys.stderr
    sys.stdin, sys.stdout, sys.stderr = io.StringIO(stdin), out, err
    status = 0
    try:
        runpy.run_path(PATH, run_name="__main__")  # fresh globals on every run
    except SystemExit as e:
        if isinstance(e.code, str):
            print(e.code, file=err)
        status = 0 if e.code in (0, None) else (e.code if isinstance(e.code, int) else 1)
    except BaseException:
        traceback.print_exc()  # frames for PATH end up in stderr, where parse() reads the line
        status = 1
    finally:
        sys.stdin, sys.stdout, sys.stderr = saved
    return {"timeout": False, "stdout": out.getvalue(), "stderr": err.getvalue(), "code": status, "path": PATH}


tutor_core.run = run
