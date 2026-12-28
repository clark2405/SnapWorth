import { MailCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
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
import {
  cleanEmailCode,
  emailCodePattern,
  type ResendCodeOutcome,
  type VerifyCodeOutcome,
} from './email-code';

export interface VerifyEmailViewProps {
  /** Where the code went. */
  readonly email: string;
  /** Checks the code (see `verifyEmailCode`); the route moves on once it's `verified`. */
  readonly onVerify: (code: string) => Promise<VerifyCodeOutcome>;
  readonly onResend: () => Promise<ResendCodeOutcome>;
  /** Back to the form, to fix the email. */
  readonly onChangeEmail?: () => void;
  /** What the code is for: finishing a new account (default), or resetting a password. */
  readonly purpose?: 'signup' | 'reset';
  readonly onBack?: () => void;
}

/** How long before another code can be asked for: Supabase refuses sooner anyway. */
const resendWaitSeconds = 60;

const problemCopy: Record<'wrong' | 'expired' | 'failed' | 'too-soon' | 'resend-failed', string> = {
  wrong:
    'That code isn’t right. Use the code in the newest email: each new code replaces the last.',
  expired: 'That code has expired. Send a new one below.',
  failed: 'Couldn’t check the code. Check your connection and try again.',
  'too-soon': 'A code was sent a moment ago. Wait a minute before asking for another.',
  'resend-failed': 'Couldn’t send a new code. Check your connection and try again.',
};

/**
 * The step between creating an account and using it: the 6-digit code Supabase emailed. Typed or
 * pasted (iOS offers it from Mail above the keyboard), it signs the person in.
 */
export function VerifyEmailView({
  email,
  onVerify,
  onResend,
  onChangeEmail,
  onBack,
  purpose = 'signup',
}: VerifyEmailViewProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(stylesFor);
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<keyof typeof problemCopy | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [wait, setWait] = useState(resendWaitSeconds);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((left) => left - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const ready = emailCodePattern.test(code);

  const verify = async () => {
    if (!ready || checking) return;
    setChecking(true);
    setProblem(null);
    setNotice(null);
    const outcome = await onVerify(code);
    setChecking(false);
    if (outcome.kind !== 'verified') setProblem(outcome.kind);
  };

  const resend = async () => {
    if (wait > 0) return;
    setProblem(null);
    setNotice(null);
    const outcome = await onResend();
    if (outcome === 'sent') {
      setCode('');
      setNotice(`A new code is on its way to ${email}.`);
      setWait(resendWaitSeconds);
    } else {
      setProblem(outcome === 'too-soon' ? 'too-soon' : 'resend-failed');
      if (outcome === 'too-soon') setWait(resendWaitSeconds);
    }
  };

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
          Check your email.
        </SWText>
        <SWText variant="bodyLarge" tone="textSecondary">
          {purpose === 'reset'
            ? `If ${email} has an account, we sent it a code. Enter it here to choose a new password.`
            : `We sent a code to ${email}. Enter it here to finish creating your account.`}
        </SWText>
      </Reveal>

      <Reveal index={1} style={styles.form}>
        <Field label="Code">
          <TextField
            value={code}
            onChangeText={(value) => {
              setCode(cleanEmailCode(value));
              setProblem(null);
            }}
            onSubmitEditing={verify}
            placeholder="123456"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            returnKeyType="done"
            maxLength={10}
            autoFocus
            accessibilityLabel="Code from the email"
          />
        </Field>
        {problem ? (
          <SWText variant="bodySmall" tone="danger" accessibilityLiveRegion="assertive">
            {problemCopy[problem]}
          </SWText>
        ) : notice ? (
          <SWText variant="bodySmall" tone="textSecondary" accessibilityLiveRegion="polite">
            {notice}
          </SWText>
        ) : null}
      </Reveal>

      <Reveal index={2} style={styles.actions}>
        <Button
          label={checking ? 'Checking…' : purpose === 'reset' ? 'Continue' : 'Verify and continue'}
          loading={checking}
          disabled={!ready}
          onPress={verify}
        />
        <Button
          label={wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
          variant="secondary"
          disabled={wait > 0}
          onPress={() => void resend()}
        />
        {onChangeEmail ? (
          <Button label="Use a different email" variant="tertiary" onPress={onChangeEmail} />
        ) : null}
        <SWText variant="caption" tone="textMuted" align="center">
          Can’t find it? Check your spam folder.
        </SWText>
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
  actions: {
    gap: tokens.spacing[3],
  },
}));
