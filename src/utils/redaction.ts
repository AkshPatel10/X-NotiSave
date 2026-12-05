import type { NotificationRecord } from '@/types/notification';

const OTP_CONTEXT_REGEX =
  /\b(otp|one[- ]time|verification|verify|passcode|pin|cvv|2fa|auth(?:entication)?\s*code|security\s*code|login\s*code)\b/i;

const CODE_DIGITS_REGEX = /\b(\d{4,8})\b/g;

export interface MaskedPreviewResult {
  title: string;
  body: string;
  isMasked: boolean;
  maskLabel: string | null;
}

export function redactOtpText(input: string): { text: string; wasRedacted: boolean } {
  if (!input || !OTP_CONTEXT_REGEX.test(input)) {
    return { text: input, wasRedacted: false };
  }

  let changed = false;
  const masked = input.replace(CODE_DIGITS_REGEX, (match) => {
    changed = true;
    return '•'.repeat(match.length);
  });

  return { text: masked, wasRedacted: changed };
}

export function getDisplayNotificationContent(
  record: NotificationRecord,
  options: {
    redactOtpInUi: boolean;
    hideSensitivePreviews: boolean;
    appRedactPreviews: boolean;
    revealOriginal?: boolean;
  },
): MaskedPreviewResult {
  const rawTitle =
    record.title ?? record.conversationTitle ?? record.sender ?? record.appName;
  const rawBody =
    record.bigText ??
    record.text ??
    record.textLines ??
    record.subText ??
    record.summaryText ??
    '(No message body)';

  if (record.isPermanentlyRedacted) {
    return {
      title: rawTitle,
      body: rawBody,
      isMasked: true,
      maskLabel: 'Permanently redacted',
    };
  }

  if (options.revealOriginal) {
    return {
      title: rawTitle,
      body: rawBody,
      isMasked: false,
      maskLabel: null,
    };
  }

  if (options.hideSensitivePreviews || options.appRedactPreviews) {
    return {
      title: record.appName,
      body: 'Preview hidden by privacy settings',
      isMasked: true,
      maskLabel: options.appRedactPreviews ? 'App preview hidden' : 'Preview hidden',
    };
  }

  if (options.redactOtpInUi && rawBody !== '(No message body)') {
    const titleRedaction = redactOtpText(rawTitle);
    const bodyRedaction = redactOtpText(rawBody);
    const wasRedacted = titleRedaction.wasRedacted || bodyRedaction.wasRedacted;
    return {
      title: titleRedaction.text,
      body: bodyRedaction.text,
      isMasked: wasRedacted,
      maskLabel: wasRedacted ? 'OTP masked in view' : null,
    };
  }

  return {
    title: rawTitle,
    body: rawBody,
    isMasked: false,
    maskLabel: null,
  };
}

