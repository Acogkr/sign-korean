import type { Draft, Language } from "./index";

export function resolveLanguage(preference?: string, deviceLanguage?: string | null): Language {
  const language = preference && preference !== "system" ? preference : deviceLanguage;
  const code = language?.toLowerCase().split(/[-_]/)[0];
  return code === "ko" || code === "ja" ? code : "en";
}

/** The learner interface explains Korean signs in English or Japanese. */
export function resolveLearnerLanguage(preference?: string, deviceLanguage?: string | null): "en" | "ja" {
  return resolveLanguage(preference, deviceLanguage) === "ja" ? "ja" : "en";
}

export function registrationDraft(preference: string, deviceLanguage?: string | null, saved: Draft = {}): Draft {
  const role = saved.role === "merchant" || saved.role === "learner" ? saved.role : undefined;
  return {
    nickname: "", wordId: "G", ...saved, role,
    languagePreference: role === "merchant" ? "ko" : role === "learner"
      ? resolveLearnerLanguage(saved.languagePreference || preference, deviceLanguage)
      : resolveLanguage(saved.languagePreference || preference, deviceLanguage),
    // Older versions used one long details form. Keep its inputs, resume details.
    step: role && saved.step !== 0 ? (saved.flowVersion === 2 && saved.step === 2 ? 2 : 1) : 0,
    flowVersion: 2,
  };
}

export function chooseAccountRole(draft: Draft, role: "merchant" | "learner", learnerPreference?: string): Draft {
  const preference = draft.languagePreference === "en" || draft.languagePreference === "ja" ? draft.languagePreference : learnerPreference;
  return { ...draft, role, step: 1, flowVersion: 2, languagePreference: role === "merchant" ? "ko" : resolveLearnerLanguage(preference) };
}

export function registrationDetailsValid(draft: Draft): boolean {
  return !!draft.nickname?.trim() && (draft.role === "learner" || (draft.role === "merchant" && !!draft.name?.trim() && !!draft.city?.trim() && !!draft.address?.trim()));
}
