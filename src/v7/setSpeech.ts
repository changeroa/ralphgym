export const prompt = "수행 횟수, 느낀 점, 궁금한 점을 말해주세요.";
export type Speech = { reps?: number; memo?: string; unavailable?: boolean };
export async function splitSpeech(
  text: string,
  token: string | null,
  base = "",
): Promise<Speech> {
  try {
    if (!token) throw Error("Not connected");
    const result = await fetch(base + "/api/set-note", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-G2-Polar": token },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(11000),
    });
    if (!result.ok) throw Error("Model unavailable");
    const { reps, memo } = await result.json();
    if (reps !== null && (!Number.isSafeInteger(reps) || reps < 0))
      throw Error("Invalid response");
    if (memo !== null && typeof memo !== "string")
      throw Error("Invalid response");
    return {
      reps: reps ?? undefined,
      memo: memo?.trim() || (reps === null ? text : undefined),
    };
  } catch {
    return { memo: text, unavailable: true };
  }
}
