import { cleanEmailCode, needsEmailCode, resendEmailCode, verifyEmailCode } from './email-code';

const mockVerifyOtp = jest.fn();
const mockResend = jest.fn();
jest.mock('../../adapters/supabaseClient', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({ auth: { verifyOtp: mockVerifyOtp, resend: mockResend } }),
}));

beforeEach(() => {
  mockVerifyOtp.mockReset();
  mockResend.mockReset();
});

it('keeps only the digits of what was typed or pasted', () => {
  expect(cleanEmailCode('123 456')).toBe('123456');
  expect(cleanEmailCode('12-34-56')).toBe('123456');
});

it('signs the person in with a right code', async () => {
  const user = { id: 'usr_1', user_metadata: { full_name: 'Pia' } };
  mockVerifyOtp.mockResolvedValue({ data: { user, session: { access_token: 't' } }, error: null });

  expect(await verifyEmailCode(' pia@example.com ', '123 456')).toEqual({
    kind: 'verified',
    user,
  });
  expect(mockVerifyOtp).toHaveBeenCalledWith({
    email: 'pia@example.com',
    token: '123456',
    type: 'email',
  });
});

it('says a wrong or expired code is wrong, and an outage is something else', async () => {
  mockVerifyOtp.mockResolvedValue({
    data: { user: null, session: null },
    error: { code: 'otp_expired', message: 'Token has expired or is invalid' },
  });
  expect(await verifyEmailCode('pia@example.com', '000000')).toEqual({ kind: 'wrong' });

  mockVerifyOtp.mockResolvedValue({
    data: { user: null, session: null },
    error: { code: 'unexpected_failure', message: 'Service unavailable' },
  });
  expect(await verifyEmailCode('pia@example.com', '000000')).toEqual({
    kind: 'failed',
    message: 'Service unavailable',
  });
});

it('sends a new code, or says to wait when asked too soon', async () => {
  mockResend.mockResolvedValue({ error: null });
  expect(await resendEmailCode('pia@example.com')).toBe('sent');
  expect(mockResend).toHaveBeenCalledWith({ type: 'signup', email: 'pia@example.com' });

  mockResend.mockResolvedValue({ error: { code: 'over_email_send_rate_limit', status: 429 } });
  expect(await resendEmailCode('pia@example.com')).toBe('too-soon');
});

it('knows a log in refused only for an unconfirmed email', () => {
  expect(needsEmailCode({ code: 'email_not_confirmed', message: 'Email not confirmed' })).toBe(
    true,
  );
  expect(needsEmailCode({ code: 'invalid_credentials', message: 'Invalid login' })).toBe(false);
  expect(needsEmailCode(null)).toBe(false);
});
