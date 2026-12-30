/**
 * Council: Auto. Decide instantly (no extra AI call) whether a question benefits from
 * several heads debating: comparisons, decisions, pros & cons, fact checks, tricky
 * maths/logic, or long multi-part questions. Simple chat stays on one fast head.
 */
const PATTERNS: RegExp[] = [
  /\b(vs\.?|versus|compare|comparison|difference between|better than|which (one )?is (better|best)|best (way|option|choice))\b/i,
  /\b(should i|should we|is it (worth|wise|better|good idea)|worth it|recommend|advice on|help me (decide|choose))\b/i,
  /\b(pros and cons|advantages and disadvantages|benefits and (risks|drawbacks)|trade-?offs?)\b/i,
  /\b(is it true|true or false|fact[- ]check|myth|debunk|really true|did .* really)\b/i,
  /\b(prove|proof|derive|riddle|puzzle|paradox|brain ?teaser|logic(al)? (problem|question))\b/i,
  /\b(argue|argument for|debate|controversial|ethical|moral(ly)?|philosoph)/i,
  // Hinglish / Hindi decision words
  /\b(kya (karu|karun|karna chahiye)|kaun sa (better|accha|acha)|behtar|sahi rahega)\b/i,
  /(बेहतर|क्या करूँ|तुलना|फायदे और नुकसान)/,
];

const TRIVIAL = /^(hi|hello|hey|thanks|thank you|ok|okay|bye|good (morning|night|evening)|namaste|hii+)\b[\s!.?]*$/i;

export function needsCouncil(text: string): boolean {
  const t = text.trim();
  if (t.length < 12 || TRIVIAL.test(t)) return false;
  if (PATTERNS.some((p) => p.test(t))) return true;
  // long, multi-part questions also benefit from several perspectives
  const questions = (t.match(/\?/g) ?? []).length;
  return t.length > 420 || questions >= 3;
}

/**
 * "Ask all three heads" is a second opinion, so the heads must not see the first answer:
 * give them the conversation only up to the user's last question.
 */
export function upToLastQuestion<T extends { role: string }>(messages: T[]): T[] {
  const i = messages.map((m) => m.role).lastIndexOf("user");
  return messages.slice(0, i + 1);
}
