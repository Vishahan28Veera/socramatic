// Pure parts of the NVIDIA hint route (app/api/hint/route.ts). No imports, so the node test can load it.

export const HINT_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
export const MAX_USER_CHARS = 20000;

// Fixed here, on the server, so a caller cannot swap the tutor rules for its own instructions.
export const SYSTEM =
  "You are a Socratic Python tutor. Never write corrected code, never quote the fixed line, " +
  "never say exactly what to type. Never name the missing or wrong symbol, keyword, name or value, " +
  "and never say what to add, remove or change: the student must spot it. " +
  "Ask at most one question per reply. Keep it under 60 words. " +
  "The student's own description of the program is their intended behaviour.";

/** The request's user text if it is a string within its cap, otherwise null. */
export function parseHintBody(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const { user } = body as Record<string, unknown>;
  return typeof user === "string" && user.length <= MAX_USER_CHARS ? user : null;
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
