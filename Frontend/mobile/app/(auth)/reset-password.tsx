import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';

import {
  ResetPasswordView,
  isSupabaseConfigured,
  newPasswordPath,
  requestPasswordReset,
  verifyEmailCode,
} from '@snapworth/shared/features/auth';

export default function ResetPasswordRoute() {
  const router = useRouter();
  const toLogin = () => (router.canGoBack() ? router.back() : router.replace('/login'));

  // The email carries a code (asked for here) and a link: the link opens the app at
  // /new-password (snapworth://new-password) directly.
  return (
    <ResetPasswordView
      onBack={toLogin}
      onBackToLogin={toLogin}
      unavailable={!isSupabaseConfigured()}
      onSendLink={(email) => requestPasswordReset(email, Linking.createURL(newPasswordPath))}
      // A right code signs the person in for the reset: the new password is chosen next.
      onVerifyCode={async (email, code) => {
        const outcome = await verifyEmailCode(email, code, 'recovery');
        if (outcome.kind === 'verified') {
          router.replace({ pathname: '/new-password', params: { from: 'code' } });
        }
        return outcome;
      }}
    />
  );
}
