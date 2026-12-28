const tiers = [...document.querySelectorAll('.machine details')];
const expand = document.querySelector('#expand');

function updateExpandButton() {
  const allOpen = tiers.every(tier => tier.open);
  expand.querySelector('span').textContent = allOpen ? '全部收起' : '全部展开';
  expand.classList.toggle('collapse', allOpen);
}

expand.addEventListener('click', () => {
  const open = tiers.some(tier => !tier.open);
  tiers.forEach(tier => { tier.open = open; });
});

tiers.forEach(tier => tier.addEventListener('toggle', updateExpandButton));
updateExpandButton();

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const guide = document.querySelector('.vita-guide');
const portrait = guide.querySelector('img');

guide.addEventListener('click', () => {
  for (const animation of portrait.getAnimations()) animation.cancel();
  if (reduceMotion.matches) {
    portrait.animate({ opacity: [1, 0.75, 1] }, 180);
    return;
  }
  portrait.animate([
    { transform: 'none' },
    { transform: 'scale(1.12, 0.83)', offset: 0.16 },
    { transform: 'translateY(-6%) scale(0.93, 1.09)', offset: 0.3 },
    { transform: 'translateY(-14%)', offset: 0.45 },
    { transform: 'scale(1.08, 0.9)', offset: 0.65 },
    { transform: 'translateY(-3%) scale(0.98, 1.03)', offset: 0.8 },
    { transform: 'none' }
  ], { duration: 560, easing: 'ease-in-out' });
});

const backToTop = document.querySelector('#back-to-top');
const banner = document.querySelector('.banner');
const bannerObserver = new IntersectionObserver(([entry]) => {
  backToTop.hidden = entry.isIntersecting;
});
bannerObserver.observe(banner);

backToTop.addEventListener('click', () => {
  banner.querySelector('h1').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
});
