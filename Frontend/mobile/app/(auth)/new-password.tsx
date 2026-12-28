import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { NewPasswordView, saveNewPassword, useRecoveryLink } from '@snapworth/shared/features/auth';

/**
 * Where a password-reset email's link opens the app, and where its code leads. The router keeps only the path, so the
 * tokens on the link are read from the link itself.
 */
export default function NewPasswordRoute() {
  const router = useRouter();
  // Reached from the reset code, the code has already signed the person in: there's no link to
  // read (and the link that opened the app, if any, is an old one).
  const { from } = useLocalSearchParams<{ from?: string }>();
  const linkingUrl = Linking.useLinkingURL();
  const { status, retry } = useRecoveryLink(from === 'code' ? null : linkingUrl);

  return (
    <NewPasswordView
      link={status}
      onSave={saveNewPassword}
      onRetry={retry}
      onRequestNewLink={() => router.replace('/reset-password')}
      onBackToLogin={() => router.replace('/login')}
      onDone={() => router.replace('/feed')}
    />
  );
}
