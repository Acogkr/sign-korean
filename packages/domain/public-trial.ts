export type PublicTrial = {
  ids: string[];
  answers: { known: boolean; hinted: boolean }[];
  region: string;
  hinted?: boolean;
};

export function restorePublicTrial(raw: string | null): PublicTrial | null {
  try {
    if (!raw || raw.length > 16000) return null;
    const value = JSON.parse(raw);
    if (!value || !Array.isArray(value.ids) || value.ids.length < 1 || value.ids.length > 5 ||
      !value.ids.every((id: unknown) => typeof id === "string" && id.length > 0 && id.length <= 200) ||
      new Set(value.ids).size !== value.ids.length || !Array.isArray(value.answers) ||
      value.answers.length > value.ids.length ||
      !value.answers.every((a: unknown) => !!a && typeof a === "object" &&
        typeof (a as any).known === "boolean" && typeof (a as any).hinted === "boolean") ||
      typeof value.region !== "string" || (value.hinted !== undefined && typeof value.hinted !== "boolean")) return null;
    return { ids: value.ids, answers: value.answers, region: value.region, hinted: value.hinted === true };
  } catch { return null; }
}

export function hintPublicTrial(trial: PublicTrial | null): PublicTrial | null {
  return trial && trial.answers.length < trial.ids.length ? { ...trial, hinted: true } : trial;
}

export function answerPublicTrial(trial: PublicTrial | null, known: boolean): PublicTrial | null {
  return trial && trial.answers.length < trial.ids.length
    ? { ...trial, answers: [...trial.answers, { known, hinted: trial.hinted === true }], hinted: false }
    : trial;
}
