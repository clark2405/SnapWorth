import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderScreen } from '../../testing/render-screen';
import { useAccountGate, useSession } from '../session';
import { useLeaveWhenSignedIn } from './use-leave-when-signed-in';

// Whether the screen is the one in view; a test covers it with another screen.
let mockFocused = true;
jest.mock('expo-router', () => ({
  useIsFocused: () => mockFocused,
}));

beforeEach(() => {
  mockFocused = true;
});

interface Handle {
  session: ReturnType<typeof useSession>;
  signingIn: ReturnType<typeof useLeaveWhenSignedIn>;
}

/** Mounts the hook under the same providers a screen has, and hands back what it returns. */
function setup(leave: () => void) {
  const handle = {} as Handle;
  function Probe() {
    handle.session = useSession();
    handle.signingIn = useLeaveWhenSignedIn(leave);
    return null;
  }
  renderScreen(<Probe />);
  return handle;
}

describe('useLeaveWhenSignedIn', () => {
  it('leaves nobody alone who is only looking around', () => {
    const leave = jest.fn();
    setup(leave);

    expect(leave).not.toHaveBeenCalled();
  });

  it('sends a signed-in person away, however late their saved session arrives', () => {
    const leave = jest.fn();
    const handle = setup(leave);

    act(() => handle.session.startSession({ id: 'usr_1' }));

    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('stays out of the way of a sign-in made on the screen itself', async () => {
    const leave = jest.fn();
    const handle = setup(leave);
    const submit = jest.fn(async () => {
      handle.session.startSession({ id: 'usr_1' });
    });

    await act(async () => {
      await handle.signingIn(submit)();
    });

    expect(submit).toHaveBeenCalledTimes(1);
    expect(leave).not.toHaveBeenCalled();
  });

  it('passes the wrapped function’s arguments and answer through', () => {
    const handle = setup(jest.fn());

    expect(handle.signingIn((a: number, b: number) => a + b)(2, 3)).toBe(5);
  });
});

describe('what a guest was doing when asked for an account', () => {
  it('waits for the sign-in screen to close before carrying on', () => {
    jest.useFakeTimers();
    const resumed = jest.fn();
    const handle = {} as { gate: ReturnType<typeof useAccountGate>; session: Handle['session'] };
    function Page({ signingIn }: { readonly signingIn: boolean }) {
      handle.gate = useAccountGate();
      handle.session = useSession();
      return signingIn ? <SignInScreen /> : null;
    }
    function SignInScreen() {
      useLeaveWhenSignedIn(() => undefined);
      return null;
    }

    const view = renderScreen(<Page signingIn={false} />);
    act(() => handle.gate('profile', resumed));
    fireEvent.press(screen.getByText('I have an account'));
    view.rerender(<Page signingIn />);

    // Google's welcome animation can take well over a second: still on the sign-in screen.
    act(() => handle.session.startSession({ id: 'usr_2' }));
    act(() => jest.advanceTimersByTime(3000));
    expect(resumed).not.toHaveBeenCalled();

    // The sign-in screen closes; then, and only then, the profile opens.
    view.rerender(<Page signingIn={false} />);
    act(() => jest.advanceTimersByTime(500));
    expect(resumed).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});

describe('a sign-in screen with another screen over it', () => {
  it('stays put while a password-reset link signs the person in on the screen above', () => {
    const leave = jest.fn();
    mockFocused = false;
    const handle = setup(leave);

    act(() => handle.session.startSession({ id: 'usr_reset' }));

    expect(leave).not.toHaveBeenCalled();
  });
});
