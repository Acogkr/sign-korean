/** Finish using the server's committed account state. Local cache cleanup must
 * never turn a successful account creation into a failed registration. */
export async function finishRegistration<T extends { id: string; onboardingComplete: boolean }>(steps: {
  accountId: string;
  save: () => Promise<unknown>;
  complete: () => Promise<T>;
  loadUser: () => Promise<T>;
  onComplete: (user: T) => void;
  cleanup?: () => Promise<unknown>;
}): Promise<T> {
  let user: T;
  try {
    await steps.save();
    user = await steps.complete();
  } catch (error) {
    // A response can be lost after commit; retry must recognize that account.
    const current = await steps.loadUser().catch(() => null);
    if (!current?.onboardingComplete || current.id !== steps.accountId) throw error;
    user = current;
  }
  if (user.id !== steps.accountId) throw new Error("session_changed");
  steps.onComplete(user);
  await steps.cleanup?.().catch(() => {});
  return user;
}
