// Light or dark before the first paint (2026-12-05), so a dark choice never flashes light. The
// same rule as src/ui/app/theme.ts: Light unless Settings › Appearance stored "dark", or "device"
// while the device is set to dark. A separate file because the site allows no inline script.
try {
  var choice = localStorage.getItem('cbm.theme');
  var dark =
    choice === 'dark' ||
    (choice === 'device' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
} catch (error) {
  document.documentElement.dataset.theme = 'light';
}
