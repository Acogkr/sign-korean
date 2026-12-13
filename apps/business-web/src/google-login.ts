import { ApiError } from "./api";

// Each rendered button is tied to one nonce. An expired token is never replayed
// with a different nonce; the next click must obtain a new Google credential.
export async function prepareGoogleLogin({ request, google, clientId, element, onLogin, run, active }: any): Promise<void> {
  const challenge = await request("/auth/web/challenge", "POST", { provider: "google" });
  if (!active()) return;
  google.accounts.id.initialize({
    client_id: clientId,
    nonce: challenge.nonce,
    callback: (credential: any) => run(async () => {
      if (!active()) return;
      try {
        const user = await request("/auth/web/login", "POST", { idToken: credential.credential, challengeId: challenge.challengeId });
        if (active()) onLogin(user);
      } catch (error) {
        if (active() && error instanceof ApiError && ["challenge_expired", "challenge_used"].includes(error.code)) {
          await prepareGoogleLogin({ request, google, clientId, element, onLogin, run, active });
        }
        throw error;
      }
    }),
  });
  element.replaceChildren();
  google.accounts.id.renderButton(element, { theme: "outline", size: "large", locale: "ko", width: 280, shape: "rectangular", text: "continue_with" });
}
