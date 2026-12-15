import type { Metadata } from "next";
import ReviewApp from "./ReviewApp";

export const metadata: Metadata = { title: "Code review · Socramatic" };

export default function Review() {
  return <ReviewApp />;
}
