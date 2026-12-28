import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderScreen } from '../../testing/render-screen';
import { VerifyEmailView } from './VerifyEmailView';

it('checks the code once it is complete, and says when it is wrong', async () => {
  const onVerify = jest.fn(async () => ({ kind: 'wrong' as const }));
  renderScreen(
    <VerifyEmailView email="pia@example.com" onVerify={onVerify} onResend={jest.fn()} />,
  );

  expect(screen.getByText(/We sent a code to pia@example.com/)).toBeTruthy();
  const field = screen.getByLabelText('Code from the email');
  fireEvent.changeText(field, '123');
  fireEvent.press(screen.getByText('Verify and continue'));
  expect(onVerify).not.toHaveBeenCalled();

  fireEvent.changeText(field, '123 456');
  await act(async () => {
    fireEvent.press(screen.getByText('Verify and continue'));
  });
  expect(onVerify).toHaveBeenCalledWith('123456');
  expect(
    screen.getByText(
      'That code isn’t right. Use the code in the newest email: each new code replaces the last.',
    ),
  ).toBeTruthy();
});

it('lets a new code be asked for after a minute', async () => {
  jest.useFakeTimers();
  const onResend = jest.fn(async () => 'sent' as const);
  renderScreen(
    <VerifyEmailView email="pia@example.com" onVerify={jest.fn()} onResend={onResend} />,
  );

  expect(screen.getByText('Send a new code in 60s')).toBeTruthy();
  for (let second = 0; second < 60; second += 1) {
    act(() => jest.advanceTimersByTime(1000));
  }
  await act(async () => {
    fireEvent.press(screen.getByText('Send a new code'));
  });
  expect(onResend).toHaveBeenCalledTimes(1);
  expect(screen.getByText('A new code is on its way to pia@example.com.')).toBeTruthy();
  jest.useRealTimers();
});
