import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Rain } from "@/components/Rain";
import s from "./page.module.css";

const STEPS = [
  ["[01] PLAN", "Write what it should do, with one sample input and the output you expect."],
  ["[02] RUN", "Your code runs in a sandbox and is checked against your plan."],
  ["[03] THINK", "Up to three hints, each a question. You write the fix."],
];

export default function Home() {
  return (
    <div className={`${s.page} glow-bg`}>
      <Rain />
      <div className={s.wrap}>
        <header className={s.header}>
          <Logo />
          <nav aria-label="Main" className={s.nav}>
            <a href="#how">How it works</a>
            <a href="#faculty">Faculty</a>
          </nav>
          <div className={s.actions}>
            <Link href="/login/faculty" className="btn btn-outline">Faculty login</Link>
            <Link href="/login" className="btn btn-solid">Student login</Link>
          </div>
        </header>

        <main>
          <section className={s.hero}>
            <p className={s.eyebrow}>Python debugging tutor</p>
            <h1 className={`${s.title} glitch`}>The tutor<br />that asks.</h1>
            <p className={s.lede}>Plan your program, run your code, and get questions that lead you to the bug. Never the answer.</p>
            <div className={s.ctas}>
              <Link href="/login" className="btn btn-solid btn-lg btn-glow">
                Start debugging <span aria-hidden="true">→</span>
              </Link>
              <a href="#how" className={`btn btn-outline btn-lg ${s.ghostCta}`}>How it works</a>
            </div>
          </section>

          <section aria-label="Product preview" className={s.preview}>
            <div className={s.previewBar}><span>age_label.py</span><span style={{ color: "var(--green)" }}>Hint 2 of 3</span></div>
            <div className={s.previewBody}>
              <div className={s.previewCode}>
                <div className="code" style={{ padding: 0 }}>
                  <div className="code-line"><span className="ln">1</span>age = int(input())</div>
                  <div className="code-line hit"><span className="ln">2</span>print(&quot;Age: &quot; + age)</div>
                </div>
                <div className={s.previewError}>TypeError: can only concatenate str (not &quot;int&quot;) to str</div>
              </div>
              <div className={s.previewHint}>
                <p className="label" style={{ color: "var(--green)" }}>Tutor · compare</p>
                <p>Your plan says it prints text. One value on line 2 is a number. Can Python join those directly?</p>
              </div>
            </div>
          </section>

          <section id="how" className={s.how}>
            <h2 className={s.howTitle}>How a session goes</h2>
            <ol className={s.steps}>
              {STEPS.map(([tag, text]) => (
                <li key={tag} className={s.step}><p>{tag}</p><p>{text}</p></li>
              ))}
            </ol>
          </section>

          <section id="faculty" className={s.faculty}>
            <div>
              <h2>For faculty</h2>
              <p>Sign in with your email to see which students have used Socramatic and when each was last active. An admin sets who has faculty access.</p>
            </div>
            <Link href="/login/faculty" className={`btn btn-lg ${s.dark}`}>Faculty login</Link>
          </section>
        </main>

        <footer className={s.footer}>
          <span>© Socramatic</span>
          <span>For KCT students and faculty</span>
        </footer>
      </div>
    </div>
  );
}
