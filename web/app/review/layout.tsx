import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Backup to proxy.ts: the proxy already redirects signed-out visitors, this covers any path it misses.
export default function ReviewLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <ReviewGate>{children}</ReviewGate>
    </Suspense>
  );
}

async function ReviewGate({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Records this visit after the response is sent. A failure here should not block the page, so the result is not checked.
  after(async () => {
    await supabase.rpc("touch");
  });

  // Sign out lives in the page's top bar.
  return children;
}
