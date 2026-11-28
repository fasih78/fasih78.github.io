document.documentElement.classList.add('js');

// Mobile menu toggle
const menuToggle = document.getElementById('menu-toggle');
const nav = document.getElementById('nav');

menuToggle.addEventListener('click', () => {
  const isOpen = nav.classList.toggle('open');
  menuToggle.classList.toggle('open', isOpen);
  menuToggle.setAttribute('aria-expanded', isOpen);
});

nav.querySelectorAll('.nav__link').forEach(link => {
  link.addEventListener('click', () => {
    nav.classList.remove('open');
    menuToggle.classList.remove('open');
    menuToggle.setAttribute('aria-expanded', 'false');
  });
});

// Active nav link on scroll
const sections = document.querySelectorAll('section[id]');
const navLinks = document.querySelectorAll('.nav__link');

const observerNav = new IntersectionObserver(
  entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        navLinks.forEach(link => {
          link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`);
        });
      }
    });
  },
  { rootMargin: '-40% 0px -55% 0px' }
);

sections.forEach(section => observerNav.observe(section));

// Scroll reveal animation — softer easing + staggered milestones
const revealFadeEls = document.querySelectorAll('.section__header, .contact__info');
const revealSlideEls = document.querySelectorAll(
  '.skill-card, .timeline__item, .milestone, .education-item, .project-card, .contact__form, .seo-faq'
);

revealFadeEls.forEach(el => el.classList.add('reveal'));
revealSlideEls.forEach(el => el.classList.add('reveal', 'reveal--slide'));

const revealObserver = new IntersectionObserver(
  entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.08, rootMargin: '0px 0px -6% 0px' }
);

[...revealFadeEls, ...revealSlideEls].forEach(el => revealObserver.observe(el));

document.querySelectorAll('.skill-card').forEach((card, i) => {
  card.style.transitionDelay = `${i * 0.07}s`;
});

document.querySelectorAll('.milestone').forEach((item, i) => {
  item.style.transitionDelay = `${0.08 + i * 0.09}s`;
});

document.querySelectorAll('.education-item').forEach((item, i) => {
  item.style.transitionDelay = `${i * 0.06}s`;
});

document.querySelectorAll('.project-card').forEach((card, i) => {
  card.style.transitionDelay = `${i * 0.08}s`;
});

// Contact form — sends email via backend
const contactForm = document.getElementById('contact-form');
const submitBtn = contactForm.querySelector('button[type="submit"]');
const formStatus = document.createElement('p');
formStatus.className = 'form-status';
formStatus.hidden = true;
contactForm.appendChild(formStatus);

function setFormStatus(text, type) {
  formStatus.textContent = text;
  formStatus.className = `form-status form-status--${type}`;
  formStatus.hidden = false;
}

function openMailtoFallback(name, email, message) {
  const subject = encodeURIComponent(`Portfolio contact from ${name}`);
  const body = encodeURIComponent(`Name: ${name}\nEmail: ${email}\n\n${message}`);
  window.location.href = `mailto:ssmfaseh@gmail.com?subject=${subject}&body=${body}`;
}

contactForm.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  const name = form.name.value.trim();
  const email = form.email.value.trim();
  const message = form.message.value.trim();

  submitBtn.disabled = true;
  submitBtn.textContent = 'Sending…';
  formStatus.hidden = true;

  try {
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, message }),
    });

    const data = await res.json().catch(() => ({}));

    // Static hosts (e.g. GitHub Pages) have no API — fall back to email client
    if (!res.ok || !data.ok) {
      openMailtoFallback(name, email, message);
      setFormStatus('No server available — opened your email app to send the message.', 'success');
      return;
    }

    setFormStatus(data.message || 'Message sent! I will get back to you soon.', 'success');
    form.reset();
  } catch {
    openMailtoFallback(name, email, message);
    setFormStatus('Opened your email app to send the message. You can also reach me on LinkedIn.', 'success');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Send Message';
  }
});

// Header shadow / border on scroll
const header = document.querySelector('.header');
const onHeaderScroll = () => {
  header.classList.toggle('is-scrolled', window.scrollY > 12);
};
onHeaderScroll();
window.addEventListener('scroll', onHeaderScroll, { passive: true });

// Project gallery lightbox (scoped per project)
const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxCaption = document.getElementById('lightbox-caption');
const lightboxClose = document.getElementById('lightbox-close');
let activeGalleryItems = [];
let currentIndex = 0;
let lastFocusedEl = null;

function getGalleryItems(grid) {
  return [...grid.querySelectorAll('.project-gallery__item')];
}

function showLightbox(index) {
  const item = activeGalleryItems[index];
  const img = item.querySelector('img');
  currentIndex = index;
  lightboxImg.src = img.src;
  lightboxImg.alt = img.alt;
  lightboxCaption.textContent = item.dataset.caption || img.alt;
  lightbox.hidden = false;
  document.body.style.overflow = 'hidden';
  lightboxClose.focus();
}

function closeLightbox() {
  lightbox.hidden = true;
  document.body.style.overflow = '';
  lightboxImg.src = '';
  activeGalleryItems = [];
  if (lastFocusedEl) {
    lastFocusedEl.focus();
    lastFocusedEl = null;
  }
}

function navLightbox(dir) {
  if (!activeGalleryItems.length) return;
  const next = (currentIndex + dir + activeGalleryItems.length) % activeGalleryItems.length;
  showLightbox(next);
}

document.querySelectorAll('.project-gallery__grid').forEach(grid => {
  getGalleryItems(grid).forEach((item, i) => {
    if (!item.getAttribute('aria-label') && item.dataset.caption) {
      item.setAttribute('aria-label', item.dataset.caption.replace(/&amp;/g, '&'));
    }
    item.addEventListener('click', () => {
      lastFocusedEl = item;
      activeGalleryItems = getGalleryItems(grid);
      showLightbox(i);
    });
  });
});

lightboxClose.addEventListener('click', closeLightbox);
document.getElementById('lightbox-prev').addEventListener('click', () => navLightbox(-1));
document.getElementById('lightbox-next').addEventListener('click', () => navLightbox(1));

lightbox.addEventListener('click', e => {

  if (e.target === lightbox) closeLightbox();
});

document.addEventListener('keydown', e => {
  if (lightbox.hidden) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowLeft') navLightbox(-1);
  if (e.key === 'ArrowRight') navLightbox(1);
  if (e.key === 'Tab') {
    const focusable = [lightboxClose, document.getElementById('lightbox-prev'), document.getElementById('lightbox-next')];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
});
