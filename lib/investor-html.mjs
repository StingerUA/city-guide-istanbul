/**
 * Applies the language defaults and per-response CSP nonces to the private
 * Investor Relations document before it is returned to the browser.
 */
export function prepareInvestorHtml(html, nonce) {
  if (typeof html !== 'string' || typeof nonce !== 'string' || !nonce) {
    throw new TypeError('invalid_investor_html');
  }

  const safeNonce = nonce.replace(/[^A-Za-z0-9+/_=-]/g, '');
  if (!safeNonce) throw new TypeError('invalid_investor_nonce');

  // The page's JavaScript must carry the nonce required by the Worker CSP.
  // External scripts and scripts with an existing nonce are left untouched.
  html = html.replace(
    /<script\b(?![^>]*\bsrc\s*=)(?![^>]*\bnonce\s*=)([^>]*)>/gi,
    '<script nonce="' + safeNonce + '"$1>'
  );

  // Turkish is the first/default language.
  html = html.replace(/<html\b([^>]*)>/i, (tag, attributes) => {
    const updated = /\blang=["'][^"']*["']/i.test(attributes)
      ? attributes.replace(/\blang=(["'])[^"']*\1/i, 'lang="tr"')
      : attributes + ' lang="tr"';
    return '<html' + updated + '>';
  });
  html = html.replace("let lang = 'ru';", "let lang = 'tr';");

  const languageSetter = 'function setLang(l) {\n  lang = l;\n  document.documentElement.lang = l;';
  const safeLanguageSetter = 'function setLang(l) {\n  if (!T[l]) return;\n  lang = l;\n  document.documentElement.lang = l;\n  try { localStorage.setItem("city-guide-investor-language", l); } catch (e) {}';
  if (html.includes(languageSetter)) html = html.replace(languageSetter, safeLanguageSetter);

  const oldButtons = '<button class="lang-btn active" data-lang="ru" onclick="setLang(\\'ru\\')">RU</button>\n      <button class="lang-btn" data-lang="tr" onclick="setLang(\\'tr\\')">TR</button>\n      <button class="lang-btn" data-lang="en" onclick="setLang(\\'en\\')">EN</button>';
  const orderedButtons = '<button class="lang-btn active" data-lang="tr" onclick="setLang(\\'tr\\')">TR</button>\n      <button class="lang-btn" data-lang="en" onclick="setLang(\\'en\\')">EN</button>\n      <button class="lang-btn" data-lang="ru" onclick="setLang(\\'ru\\')">RU</button>';
  if (html.includes(oldButtons)) html = html.replace(oldButtons, orderedButtons);

  html = html.replace(
    /\/\/ INIT\s*\nsetLang\('ru'\);/,
    '// INIT\nlet initialLanguage = "tr";\ntry {\n  const savedLanguage = localStorage.getItem("city-guide-investor-language");\n  if (savedLanguage && T[savedLanguage]) initialLanguage = savedLanguage;\n} catch (e) {}\nsetLang(initialLanguage);'
  );

  return html;
}
