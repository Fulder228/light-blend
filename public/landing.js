/** Landing page behaviour: theme, hero scene, diagonal scroll reveals. */
import { initTheme } from './components/theme.js';
import { initShowcase } from './engine/showcase.js';

initTheme();
initShowcase(document.getElementById('showcase'));

/* Panels slide in along the diagonal as they enter the viewport. */
const targets = document.querySelectorAll(
  ['.hero__copy', '.hero__stage', '.section__head', '.steps', '.lessons', '.assistant > *', '.gallery', '.faq', '.lessons__foot'].join(',')
);

targets.forEach((node) => node.setAttribute('data-reveal', ''));

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
  );

  targets.forEach((node, index) => {
    node.style.transitionDelay = `${Math.min(index, 5) * 45}ms`;
    observer.observe(node);
  });
} else {
  targets.forEach((node) => node.classList.add('is-in'));
}
