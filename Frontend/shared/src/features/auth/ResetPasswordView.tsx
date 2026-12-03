import { MailCheck } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  Button,
  Field,
  NavHeader,
  Reveal,
  Screen,
  stampIn,
  SWText,
  TextField,
} from '../../components';
import { themedStyles, tokens, useTheme, useThemedStyles } from '../../design';
import { looksLikeEmail, suggestEmailFix } from './email-typos';
import type { VerifyCodeOutcome } from './email-code';
import type { ResetLinkOutcome } from './password-reset';
import { VerifyEmailView } from './VerifyEmailView';

export interface ResetPasswordViewProps {
  readonly onBack?: () => void;
  /** Sends the reset link (see `requestPasswordReset`). */
  readonly onSendLink?: (email: string) => Promise<ResetLinkOutcome> | ResetLinkOutcome;
  readonly onBackToLogin?: () => void;
  /** No server to send from (a build without Supabase): says so instead of offering to send. */
  readonly unavailable?: boolean;
  /**
   * Checks the code from the reset email (`verifyEmailCode(email, code, 'recovery')`). With it,
   * the screen asks for the code after sending; without it (the website), it says to open the
   * email's link.
   */
  readonly onVerifyCode?: (email: string, code: string) => Promise<VerifyCodeOutcome>;
}

type Status = 'idle' | 'sending' | 'sent' | 'error' | 'too-soon' | 'unavailable';

export function ResetPasswordView({
  onBack,
  onSendLink,
  onBackToLogin,
  unavailable = false,
  onVerifyCode,
}: ResetPasswordViewProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(stylesFor);
  const [email, setEmail] = useState('');
  const [sendStatus, setStatus] = useState<Status>('idle');
  const status: Status = unavailable ? 'unavailable' : sendStatus;
  const valid = looksLikeEmail(email);
  const suggestion = suggestEmailFix(email);

  const send = async () => {
    if (!valid || status === 'sending' || status === 'unavailable') return;
    setStatus('sending');
    const outcome = onSendLink ? await onSendLink(email.trim()) : 'sent';
    setStatus(
      outcome === 'sent' || outcome === 'too-soon' || outcome === 'unavailable' ? outcome : 'error',
    );
  };

  if (status === 'sent' && onVerifyCode) {
    const sentTo = email.trim();
    return (
      <VerifyEmailView
        purpose="reset"
        email={sentTo}
        onVerify={(code) => onVerifyCode(sentTo, code)}
        onResend={async () => {
          const outcome = onSendLink ? await onSendLink(sentTo) : 'sent';
          return outcome === 'sent' ? 'sent' : outcome === 'too-soon' ? 'too-soon' : 'failed';
        }}
        onChangeEmail={() => setStatus('idle')}
        onBack={() => setStatus('idle')}
      />
    );
  }

  if (status === 'sent') {
    return (
      <Screen
        ambient="calm"
        quiet
        header={<NavHeader title="" onBack={onBack} />}
        contentStyle={styles.content}
      >
        <Reveal index={0} style={styles.intro}>
          <Animated.View entering={stampIn} style={styles.icon}>
            <MailCheck size={24} strokeWidth={1.75} color={colors.success} />
          </Animated.View>
          <SWText variant="displayHero" accessibilityRole="header">
            Check your inbox.
          </SWText>
          <SWText variant="bodyLarge" tone="textSecondary" accessibilityLiveRegion="polite">
            {`If ${email.trim()} has an account, a reset link is on its way. It expires in one hour.`}
          </SWText>
        </Reveal>
        <Reveal index={1} style={styles.actions}>
          <Button label="Back to log in" onPress={onBackToLogin} />
          <Button
            label="Use a different email"
            variant="tertiary"
            onPress={() => setStatus('idle')}
          />
        </Reveal>
      </Screen>
    );
  }

  return (
    <Screen
      ambient="calm"
      quiet
      header={<NavHeader title="" onBack={onBack} />}
      contentStyle={styles.content}
    >
      <Reveal index={0} style={styles.intro}>
        <SWText variant="displayHero" accessibilityRole="header">
          Reset your password.
        </SWText>
        <SWText variant="bodyLarge" tone="textSecondary">
          {status === 'unavailable'
            ? 'Password reset isn’t available in this build: it isn’t connected to the SnapWorth server, so there’s no email to send.'
            : onVerifyCode
              ? 'Enter the email you signed up with and we will send you a code to choose a new one.'
              : 'Enter the email you signed up with and we will send you a link to choose a new one.'}
        </SWText>
      </Reveal>

      <Reveal index={1} style={styles.form}>
        <Field
          label="Email"
          helper={status === 'error' ? undefined : 'We never say whether an email has an account.'}
        >
          <TextField
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (status === 'error' || status === 'too-soon') setStatus('idle');
            }}
            onSubmitEditing={send}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="send"
            accessibilityLabel="Email address"
          />
        </Field>
        {suggestion ? (
          <View style={styles.suggestion}>
            <SWText variant="bodySmall" tone="textSecondary">
              {`Did you mean ${suggestion}?`}
            </SWText>
            <Button label="Use it" size="small" onPress={() => setEmail(suggestion)} />
          </View>
        ) : null}
        {status === 'error' ? (
          <SWText variant="bodySmall" tone="danger" accessibilityLiveRegion="assertive">
            The link could not be sent. Check your connection and try again.
          </SWText>
        ) : status === 'too-soon' ? (
          <SWText variant="bodySmall" tone="danger" accessibilityLiveRegion="assertive">
            An email was just sent to this address. Check your inbox (and Spam), or try again in a
            minute.
          </SWText>
        ) : null}
      </Reveal>

      <Reveal index={2} style={styles.actions}>
        <Button
          label={status === 'sending' ? 'Sending…' : onVerifyCode ? 'Send code' : 'Send reset link'}
          loading={status === 'sending'}
          disabled={!valid || status === 'unavailable'}
          onPress={send}
        />
      </Reveal>
    </Screen>
  );
}

const stylesFor = themedStyles((colors) => ({
  content: {
    paddingTop: tokens.spacing[6],
    gap: tokens.spacing[10],
  },
  intro: {
    gap: tokens.spacing[3],
  },
  icon: {
    width: tokens.spacing[12],
    height: tokens.spacing[12],
    borderRadius: tokens.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sunken,
    marginBottom: tokens.spacing[2],
  },
  form: {
    gap: tokens.spacing[3],
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: tokens.spacing[2],
  },
  actions: {
    gap: tokens.spacing[3],
  },
}));
