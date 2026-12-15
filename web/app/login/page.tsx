import type { Metadata } from "next";
import { LoginScreen } from "@/components/LoginScreen";

export const metadata: Metadata = { title: "Student sign in · Socramatic" };

export default function StudentLogin() {
  return <LoginScreen role="student" />;
}
