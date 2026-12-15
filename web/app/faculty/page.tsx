import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { createClient } from "@/lib/supabase/server";
import s from "./faculty.module.css";

export const metadata: Metadata = { title: "Students · Socramatic" };

type Student = { email: string; first_seen: string; last_seen: string };

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default function FacultyPage() {
  return (
    <div className={`${s.page} grid-bg`}>
      <header className={s.top}>
        <Logo size={26} fontSize={18} />
        <form action="/auth/signout" method="post">
          <button className="btn btn-outline" type="submit">Sign out</button>
        </form>
      </header>
      <main className={s.main}>
        <h1 className={s.title}>Students</h1>
        <p className={s.sub}>Everyone who has used Socramatic, with when they first and last signed in.</p>
        <Suspense fallback={<p>Loading students…</p>}>
          <StudentList />
        </Suspense>
      </main>
    </div>
  );
}

async function StudentList() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login/faculty");

  // list_students() raises 42501 for anyone not on the faculty list, so the database is the real gate.
  const { data, error } = await supabase.rpc("list_students");
  if (error) {
    if (error.code === "42501") {
      return (
        <p className={s.notice}>
          This page is for faculty. Your account is not on the faculty list.
          <Link href="/review" className="link">Go to your review page</Link>
        </p>
      );
    }
    return <p className={s.notice}>Could not load the student list. Refresh the page to try again.</p>;
  }

  const students = (data ?? []) as Student[];
  if (students.length === 0) return <p className={s.empty}>No students have signed in yet.</p>;

  return (
    <>
      <p className={`label ${s.count}`}>{students.length} {students.length === 1 ? "student" : "students"}</p>
      <table className={s.table}>
        <caption>Students who have used the site</caption>
        <thead>
          <tr>
            <th scope="col">Email</th>
            <th scope="col">First seen</th>
            <th scope="col">Last seen</th>
          </tr>
        </thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.email}>
              <td>{student.email}</td>
              <td>{dateTime.format(new Date(student.first_seen))}</td>
              <td>{dateTime.format(new Date(student.last_seen))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
