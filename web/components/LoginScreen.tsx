import Link from "next/link";
import { Logo } from "@/components/Logo";
import { LoginForm } from "@/components/LoginForm";
import { Rain } from "@/components/Rain";
import s from "./login.module.css";

const COPY = {
  student: {
    tag: "Python debugging tutor",
    pitch: "The tutor that asks.",
    pitchBody: "Plan it, run it, and get questions that lead you to the bug. You always write the fix.",
    title: "Welcome back",
    sub: "Sign in with your email and password.",
  },
  faculty: {
    tag: "For teaching staff",
    pitch: "Your students, at a glance.",
    pitchBody: "See which students have used Socramatic, when they first signed in and when they were last active.",
    title: "Faculty sign in",
    sub: "Sign in with your faculty email and password.",
  },
};

export function LoginScreen({ role }: { role: "student" | "faculty" }) {
  const c = COPY[role];
  return (
    <div className={s.page}>
      <section aria-label="About Socramatic" className={`${s.aside} grid-bg`}>
        <Rain columns={20} seed={role === "faculty" ? 41 : 7} />
        <Logo />
        <div className={s.pitch}>
          <p className="label" style={{ color: "var(--green)" }}>{c.tag}</p>
          <h2>{c.pitch}</h2>
          <p>{c.pitchBody}</p>
        </div>
      </section>

      <main className={s.main}>
        <div className={s.box}>
          <nav aria-label="Sign in as" className={s.seg}>
            <Link href="/login" aria-current={role === "student" ? "page" : undefined}>Student</Link>
            <Link href="/login/faculty" aria-current={role === "faculty" ? "page" : undefined}>Faculty</Link>
          </nav>
          <h1 className={s.title}>{c.title}</h1>
          <p className={s.sub}>{c.sub}</p>
          <LoginForm role={role} />
          {role === "student" ? (
            <p className={s.foot}>First time here? Choose Create account and pick a password.</p>
          ) : (
            <p className={s.foot}>Faculty accounts are set up by the site admin.</p>
          )}
          <p className={s.foot}>Forgot your password? Ask the site admin to reset it.</p>
        </div>
      </main>
    </div>
  );
}
