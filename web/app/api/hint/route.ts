import { createClient } from "@/lib/supabase/server";
import { HINT_MODEL, SYSTEM, parseHintBody, sseText } from "@/lib/hint";

const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";

// Order: sign-in, then body, then key, then the daily cap. A stranger never reaches the key, even with a bad body.
// 204 means "use the built-in templates"; the browser treats every failure that way, the cap included.
// A reply that errors mid-stream also makes the browser fall back to a template.
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return new Response(null, { status: 401 });

  const user = parseHintBody(await request.json().catch(() => null));
  if (user === null) return new Response(null, { status: 400 });

  const key = process.env.NVIDIA_API_KEY;
  if (!key) return new Response(null, { status: 204 });

  // take_hint() (supabase/migrations/0004_hint_limit.sql) counts this request; false means over today's limit.
  const { data: allowed, error } = await supabase.rpc("take_hint");
  if (error || allowed !== true) return new Response(null, { status: 204 });

  try {
    const res = await fetch(NVIDIA_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: HINT_MODEL,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: user },
        ],
        max_tokens: 1024,
        temperature: 0.3,
        stream: true,
        // Thinking would use up max_tokens before any visible hint is written.
        chat_template_kwargs: { enable_thinking: false },
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok || !res.body) {
      console.error(`hint: NVIDIA responded ${res.status}`);
      return new Response(null, { status: 204 });
    }
    // Errors in the upstream body propagate through the pipes, so the browser's reader rejects.
    const text = res.body.pipeThrough(new TextDecoderStream()).pipeThrough(sseText()).pipeThrough(new TextEncoderStream());
    return new Response(text, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (e) {
    // Log the error name only: it never carries the key, and the message may echo request details.
    console.error(`hint: upstream failed (${e instanceof Error ? e.name : "unknown"})`);
    return new Response(null, { status: 204 });
  }
}
