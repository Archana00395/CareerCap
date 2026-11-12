/** Translate a career catalog field through the active LanguageContext t(). */
export function careerTranslation(t, slug, section, field, sourceText, language = 'en', hasTranslation = () => false) {
  if (typeof sourceText !== 'string' || !sourceText || language === 'en') return sourceText;
  const key = `careerCatalog.${slug}.${section}.${field}`;
  return hasTranslation(key) ? t(key) : sourceText;
}

const untranslatedPath = (path) => {
  const joined = path.join('.').toLowerCase();
  return path.some((part) => ['slug', 'id', 'url', 'officialUrl', 'lastReviewedDate', 'reviewStatus', 'sourceNotes', 'relatedCareerSlugs'].includes(part))
    || joined.includes('institutes.') && (path.at(-1) === 'name' || path.at(-1) === 'location')
    || joined.includes('entranceexams.') && path.at(-1) === 'name'
    || joined.includes('scholarships.') && path.at(-1) === 'name';
};

/** Recursively translate display copy while leaving IDs, URLs, and official names intact. */
export function localizeCareerRecord(record, t, section = 'card', language = 'en', hasTranslation = () => false) {
  const slug = record?.slug || record?.id;
  if (!slug) return record;

  const visit = (value, path = []) => {
    if (typeof value === 'string') {
      if (untranslatedPath(path)) return value;
      return careerTranslation(t, slug, section, path.join('.'), value, language, hasTranslation);
    }
    if (Array.isArray(value)) return value.map((item, index) => visit(item, [...path, String(index)]));
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, visit(nested, [...path, key])]));
  };

  return visit(record);
}
