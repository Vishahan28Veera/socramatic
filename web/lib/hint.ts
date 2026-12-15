// Pure parts of the NVIDIA hint route (app/api/hint/route.ts). No imports, so the node test can load it.

export const HINT_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
export const MAX_SYSTEM_CHARS = 4000;
export const MAX_USER_CHARS = 20000;

/** The request body if it has the two string fields within their caps, otherwise null. */
export function parseHintBody(body: unknown): { system: string; user: string } | null {
  if (!body || typeof body !== "object") return null;
  const { system, user } = body as Record<string, unknown>;
  if (typeof system !== "string" || typeof user !== "string") return null;
  if (system.length > MAX_SYSTEM_CHARS || user.length > MAX_USER_CHARS) return null;
  return { system, user };
}

/** Turns decoded SSE text from an OpenAI-style stream into the visible reply text. Reasoning fields are ignored. */
export function sseText(): TransformStream<string, string> {
  let pending = "";
  return new TransformStream<string, string>({
    transform(chunk, controller) {
      // A line can be split across network chunks, so keep the unfinished tail for the next one.
      const lines = (pending + chunk).split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) emit(line, controller);
    },
    flush(controller) {
      emit(pending, controller);
      pending = "";
    },
  });
}

function emit(line: string, controller: TransformStreamDefaultController<string>) {
  if (!line.startsWith("data:")) return;
  const data = line.slice(5).trim();
  if (!data || data === "[DONE]") return;
  let content: unknown;
  try {
    content = (JSON.parse(data) as { choices?: { delta?: { content?: unknown } }[] } | null)?.choices?.[0]?.delta?.content;
  } catch {
    return;
  }
  if (typeof content === "string" && content) controller.enqueue(content);
}

/** Drops reasoning blocks. An unclosed <think> means the model stopped mid-thought, so its tail is dropped too. */
export function stripThink(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/<think>[\s\S]*$/, "").trim();
}
