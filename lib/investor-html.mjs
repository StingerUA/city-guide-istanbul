/**
 * Applies the language defaults and the per-response CSP nonce to the private
 * Investor Relations document before it is returned to the browser.
 */
export function prepareInvestorHtml(html, nonce) {
  if (typeof html !== 'string' || typeof nonce !== 'string' || !nonce) {
    throw new TypeError('invalid_investor_html');
  }

  const safeNonce = nonce.replace(/[^A-Za-z0-9+/_=-]/g, '');
  if (!safeNonce) throw new TypeError('invalid_investor_nonce');

  // CSP blocks inline JavaScript unless every inline script carries this nonce.
  // Do not add it to external scripts or to scripts that already have a nonce.
  html = html.replace(
    /<script\\b(?![^>]*\\bsrc\\s*=)(?![^>]*\\bnonce\\s*=)([^>]*)>/gi,
    '<script nonce="' + safeNonce + '"$1>'
  );

  // Turkish is the default, with English second and Russian retained as an option.
  html = html.replace(/<html\\b([^>]*)>/i, (tag, attributes) => {
    const updated = /\\blang=["'][^"']*["']/i.test(attributes)
      ? attributes.replace(/\\blang=(["'])[^"']*\\1/i, 'lang="tr"')
      : attributes + ' lang="tr"';
    return '<html' + updated + '>';
  });

  html = html.replace("let lang = 'ru';", "let lang = 'tr';");

  const languageSetter = `function setLang(l) {
  lang = l;
  document.documentElement.lang = l;`;
  const safeLanguageSetter = `function setLang(l) {
  if (!T[l]) return;
  lang = l;
  document.documentElement.lang = l;
  try { localStorage.setItem('city-guide-investor-language', l); } catch (e) {}`;
  if (html.includes(languageSetter)) html = html.replace(languageSetter, safeLanguageSetter);

  const oldButtons = `<button class="lang-btn active" data-lang="ru" onclick="setLang('ru')">RU</button>
      <button class="lang-btn" data-lang="tr" onclick="setLang('tr')">TR</button>
      <button class="lang-btn" data-lang="en" onclick="setLang('en')">EN</button>`;
  const orderedButtons = `<button class="lang-btn active" data-lang="tr" onclick="setLang('tr')">TR</button>
      <button class="lang-btn" data-lang="en" onclick="setLang('en')">EN</button>
      <button class="lang-btn" data-lang="ru" onclick="setLang('ru')">RU</button>`;
  if (html.includes(oldButtons)) html = html.replace(oldButtons, orderedButtons);

  html = html.replace(
    /\\/\\/ INIT\\s*\\nsetLang\\('ru'\\);/,
    `// INIT
let initialLanguage = 'tr';
try {
  const savedLanguage = localStorage.getItem('city-guide-investor-language');
  if (savedLanguage && T[savedLanguage]) initialLanguage = savedLanguage;
} catch (e) {}
setLang(initialLanguage);`
  );

  return html;
}
