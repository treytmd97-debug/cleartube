const buttons = [...document.querySelectorAll('[data-site]')];
for (const b of buttons) {
  b.addEventListener('click', () => window.cleartube.choose(b.dataset.site, document.getElementById('remember').checked));
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const i = buttons.indexOf(document.activeElement);
  buttons[(i + (e.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length].focus();
  e.preventDefault();
});
