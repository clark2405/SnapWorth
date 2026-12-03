import { useLocalSearchParams } from 'expo-router';

import { VerifyEmailView } from '@snapworth/shared/features/auth';

import { useSignIn } from '../../src/use-sign-in';

/** The code Supabase emailed a new account, entered to finish signing up. */
export default function VerifyEmailRoute() {
  const signIn = useSignIn();
  const { email } = useLocalSearchParams<{ email?: string }>();
  const address = typeof email === 'string' ? email : '';

  return (
    <VerifyEmailView
      email={address}
      onVerify={(code) => signIn.verifyCode(address, code)}
      onResend={() => signIn.resendCode(address)}
      onChangeEmail={signIn.changeEmail}
      onBack={signIn.changeEmail}
    />
  );
}
