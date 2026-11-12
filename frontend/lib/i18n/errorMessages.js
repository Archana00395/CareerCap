/** Convert server and validation messages into locale-owned copy before display. */
export function localizeErrorMessage(message, t) {
  if (!message) return '';
  const value = String(message).trim();
  if (value.startsWith('i18n:')) return t(value.slice(5));

  const normalized = value.toLowerCase();
  if (/network|fetch failed|connection|timed out|offline/.test(normalized)) {
    return t('errors.network', {}, 'Connection lost. Please check your internet connection.');
  }
  if (/consent/.test(normalized)) return t('auth.consentRequired', {}, value);
  if (/terms of service|terms and conditions/.test(normalized)) return t('auth.termsRequired', {}, value);
  if (/invalid|valid|please enter|please select|must|required|match|password|email|name|phone number|age/.test(normalized)) {
    return t('errors.validation', {}, 'Please review the highlighted information and try again.');
  }
  if (/sign.?in|credential|password/.test(normalized)) {
    return t('errors.signIn', {}, 'Unable to sign in. Check your email and password.');
  }
  if (/verification|otp|code/.test(normalized)) {
    return t('errors.verification', {}, 'Unable to verify your phone. Request a new code and try again.');
  }
  if (/account|register|profile|session/.test(normalized)) {
    return t('errors.account', {}, 'Unable to complete your account request. Please try again.');
  }

  // API providers return English prose that changes by provider/version. Never
  // expose an untranslated provider message when the active locale is not English.
  return t('errors.generic', {}, 'Something unexpected occurred. Please try again.');
}
