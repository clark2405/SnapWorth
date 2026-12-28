import type { User } from '@supabase/supabase-js';

import { getSupabase, isSupabaseConfigured } from '../../adapters/supabaseClient';

/**
 * Confirming a new account's email with the code Supabase sends. It sends one when "Confirm
 * email" is on and the "Confirm signup" template carries `{{ .Token }}` (see Backend/README.md,
 * "Email codes"). Until then a new account is signed in at once and no code is asked for.
 */

/** Supabase's codes are 6 digits by default, up to 10 if the project sets a longer one. */
export const emailCodePattern = /^\d{6,10}$/;

/** Only the digits of what was typed or pasted ("123 456" and "123-456" both work). */
export function cleanEmailCode(typed: string): string {
  return typed.replace(/\D/g, '').slice(0, 10);
}

export type VerifyCodeOutcome =
  | { readonly kind: 'verified'; readonly user: User }
  | { readonly kind: 'wrong' }
  | { readonly kind: 'expired' }
  | { readonly kind: 'failed'; readonly message: string };

interface AuthErrorLike {
  readonly code?: string;
  readonly message?: string;
  readonly status?: number;
}

/**
 * Checks the code sent to `email`; on success the person is signed in. `recovery` is a
 * password-reset code, after which they choose a new password.
 */
export async function verifyEmailCode(
  email: string,
  code: string,
  kind: 'email' | 'recovery' = 'email',
): Promise<VerifyCodeOutcome> {
  if (!isSupabaseConfigured()) {
    return { kind: 'failed', message: 'This build isn’t connected to the SnapWorth server.' };
  }
  try {
    const { data, error } = await getSupabase().auth.verifyOtp({
      email: email.trim(),
      token: cleanEmailCode(code),
      type: kind,
    });
    if (error) return outcomeOf(error);
    if (!data.user || !data.session) {
      return { kind: 'failed', message: 'That didn’t sign you in. Try the code again.' };
    }
    return { kind: 'verified', user: data.user };
  } catch (failure) {
    return {
      kind: 'failed',
      message: failure instanceof Error ? failure.message : 'Something went wrong. Try again.',
    };
  }
}

function outcomeOf(error: AuthErrorLike): VerifyCodeOutcome {
  const text = `${error.code ?? ''} ${error.message ?? ''}`.toLowerCase();
  // Supabase says "Token has expired or is invalid" for both: a code that was mistyped, or one
  // past its time. Tell them apart only when it's sure.
  if (error.code === 'otp_expired' && !text.includes('invalid')) return { kind: 'expired' };
  if (error.code === 'otp_expired' || text.includes('invalid') || text.includes('token')) {
    return { kind: 'wrong' };
  }
  return { kind: 'failed', message: error.message ?? 'Something went wrong. Try again.' };
}

export type ResendCodeOutcome = 'sent' | 'too-soon' | 'failed';

/** Sends a new code to an account that hasn't confirmed its email yet. */
export async function resendEmailCode(email: string): Promise<ResendCodeOutcome> {
  if (!isSupabaseConfigured()) return 'failed';
  try {
    const { error } = await getSupabase().auth.resend({ type: 'signup', email: email.trim() });
    if (!error) return 'sent';
    const code = (error as AuthErrorLike).code ?? '';
    return code === 'over_email_send_rate_limit' || error.status === 429 ? 'too-soon' : 'failed';
  } catch {
    return 'failed';
  }
}

/** Whether a password sign-in failed only because the account's email isn't confirmed yet. */
export function needsEmailCode(error: AuthErrorLike | null | undefined): boolean {
  if (!error) return false;
  return error.code === 'email_not_confirmed' || /email not confirmed/i.test(error.message ?? '');
}
