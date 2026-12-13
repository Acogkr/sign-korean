import { GoogleOneTapSignIn, isSuccessResponse, isNoSavedCredentialFoundResponse } from "react-native-nitro-google-signin";
import type { User } from "../../../packages/domain";
import { ApiError, request } from "./api";

export type SessionPair = { accessToken: string; refreshToken: string; user: User };
// Returns credentials only. Callers verify the expected account before accepting them.
export async function googleSession(): Promise<SessionPair | null> {
  const config = await request("/auth/config");
  if (!config.googleEnabled) throw new ApiError("provider_not_configured", 503);
  const c = await request("/auth/native/challenge", "POST", { provider: "google" });
  GoogleOneTapSignIn.configure({ webClientId: config.googleWebClientId, nonce: c.nonce });
  await GoogleOneTapSignIn.checkPlayServices();
  let result = await GoogleOneTapSignIn.signIn();
  if (isNoSavedCredentialFoundResponse(result)) result = await GoogleOneTapSignIn.createAccount();
  if (isNoSavedCredentialFoundResponse(result)) result = await GoogleOneTapSignIn.presentExplicitSignIn();
  if (!isSuccessResponse(result)) return null;
  if (!result.data.idToken) throw new ApiError("invalid_identity", 401);
  return request<SessionPair>("/auth/native/login", "POST", { idToken: result.data.idToken, challengeId: c.challengeId });
}
