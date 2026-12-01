import type { Issue } from '@gece-yarisi/shared';
import i18n from './index';

/** Sunucu/istemci hata kodu → kullanıcıya gösterilecek Türkçe metin. */
export function errorText(code: string): string {
  const key = `errors.${code}`;
  return i18n.exists(key) ? i18n.t(key) : i18n.t('errors.default');
}

/** Oyunu başlatmayı engelleyen kural → metin. */
export function issueText(issue: Issue): string {
  const key = `issues.${issue.code}`;
  return i18n.exists(key) ? i18n.t(key, { ...issue.params }) : issue.code;
}
