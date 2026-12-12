// Applies the saved color mode and city theme before the first paint, so pages do not flash.
// Dark mode is only used inside the app itself (/tourist, /partner, /admin); the stand-alone
// pages (sign-in, privacy, account deletion, security) are designed for the light theme.
(function () {
  var root = document.documentElement;
  try {
    var theme = localStorage.getItem('city-guide-theme');
    if (theme === 'pink' || theme === 'blue' || theme === 'green') root.dataset.cityTheme = theme;
    var inApp = /^\/(tourist|partner|admin)(\/|$)/.test(location.pathname);
    var mode = 'light';
    if (inApp) {
      mode = localStorage.getItem('city-guide-mode');
      if (mode !== 'dark' && mode !== 'light') {
        mode = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
    }
    root.dataset.mode = mode;
    root.style.colorScheme = mode;
  } catch (e) {
    root.dataset.mode = 'light';
  }
})();
