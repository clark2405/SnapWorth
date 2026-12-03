import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import { useHoldAccountResume, useSession } from '../session';

/**
 * For the log in and sign up screens, which have nothing to offer someone who already has an
 * account: calls `leave` when the person turns out to be signed in, whether that was true on
 * arrival or the saved session is only restored a moment later.
 *
 * Signing in on the screen itself also makes the person a member, and the screen already knows
 * where to go next (back to what they were doing, or the Feed). So wrap each way of signing in
 * with the returned function: once the person has tried one, `leave` stays out of the way.
 */
export function useLeaveWhenSignedIn(leave: () => void) {
  const { status } = useSession();
  // While this screen is up, what the person was doing waits; it resumes once the screen closes.
  useHoldAccountResume();
  const triedHere = useRef(false);
  const latestLeave = useRef(leave);
  latestLeave.current = leave;

  // Only while this screen is the one in view. A password-reset link signs the person in on the
  // new-password screen opened over this one; leaving then would carry them off to the Feed before
  // they could choose a password. Come back to this screen still signed in, and it leaves then.
  const focused = useIsFocused();
  useEffect(() => {
    if (focused && status === 'member' && !triedHere.current) latestLeave.current();
  }, [focused, status]);

  return useCallback(
    <Args extends unknown[], Result>(attempt: (...args: Args) => Result) =>
      (...args: Args): Result => {
        triedHere.current = true;
        return attempt(...args);
      },
    [],
  );
}
