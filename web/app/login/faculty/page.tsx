import type { Metadata } from "next";
import { LoginScreen } from "@/components/LoginScreen";

export const metadata: Metadata = { title: "Faculty sign in · Socramatic" };

export default function FacultyLogin() {
  return <LoginScreen role="faculty" />;
}
