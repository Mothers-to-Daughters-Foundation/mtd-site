/**
 * True when a mentee or mentor has not finished onboarding (name, age, profile
 * and plan). Admin-made mentors are marked done when created.
 */
export function needsOnboarding(
  role: string,
  onboardingCompleted: boolean
): boolean {
  return (role === 'mentee' || role === 'mentor') && onboardingCompleted === false;
}
