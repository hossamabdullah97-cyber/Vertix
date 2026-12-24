let fresh = false;

/** The account was made a moment ago, on this phone: its first card comes next. */
export const beginFirstRun = () => void (fresh = true);

/** Said once. */
export function takeFirstRun(): boolean {
  const was = fresh;
  fresh = false;
  return was;
}
