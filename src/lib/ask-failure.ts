/**
 * WHEN ASK HAS NO ANSWER TO SHOW (big item 10): what the student reads, and
 * where. Pure, so scripts/verify-ask-failure.mjs runs it as it is. No text of
 * its own: every line comes from the dictionaries.
 */

/**
 * On every refusal /api/agent wrote for a student, and on nothing else. The
 * host in front of the route answers some faults itself (a timeout, a crash, a
 * throttle), in text/plain, English and with a request id. Each host marks
 * them its own way (Vercel: `x-vercel-error`) or not at all (Google), so what
 * is recognised is ours, not theirs.
 */
export const REFUSAL_MARK = 'X-KF-Said';

/** Marks a refusal of /api/agent. Every one is text/plain in the student's language; its faults are JSON. */
export function markRefusal<R extends Response>(response: R): R {
  if (!response.ok && /^text\/plain\b/i.test(response.headers.get('content-type') ?? '')) response.headers.set(REFUSAL_MARK, '1');
  return response;
}

/**
 * The body of a refused question, when it is a sentence WE wrote for a
 * student, else null. The chat used to draw any body, so a student read
 * {"error":"Internal Server Error"}, or the host's own page, as the answer.
 */
export function refusalSentence(headers: { get(name: string): string | null }, body: string): string | null {
  const type = headers.get('content-type') ?? '';
  if (!/^text\/plain\b/i.test(type) || !headers.get(REFUSAL_MARK)) return null;
  return body.trim() || null;
}

export interface StoredMessage {
  role: string;
  content: string;
  created_at?: string | null;
}

/**
 * How long a question may still be being answered, elsewhere or before the
 * student came back to it. An answer is at most 600 tokens: seconds.
 */
export const ANSWERING_MS = 2 * 60 * 1000;

/**
 * A stored conversation as the student should read it. An answer that died is
 * not stored (nor is one the model declined), so the question stood there with
 * nothing under it; before this change an answer that came back empty was
 * stored as an empty message, an empty card. Both read `line` instead. A
 * question asked moments ago is left alone: its answer may be on its way.
 */
export function withUnanswered<T extends StoredMessage>(messages: T[], line: string, now: number): { role: string; content: string }[] {
  const said = messages.filter((m) => m.role === 'user' || m.content.trim());
  return said.flatMap((m, i) => {
    if (m.role !== 'user' || said[i + 1]?.role === 'assistant') return [m];
    const asked = m.created_at ? Date.parse(m.created_at) : NaN;
    const maybeComing = i === said.length - 1 && now - asked < ANSWERING_MS;
    return maybeComing ? [m] : [m, { role: 'assistant', content: line }];
  });
}
