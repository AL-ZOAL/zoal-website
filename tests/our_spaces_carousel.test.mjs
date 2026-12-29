import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const carouselSource = fs.readFileSync(new URL('../src/components/OurSpacesCarousel.tsx', import.meta.url), 'utf8');
const heroSource = fs.readFileSync(new URL('../src/components/Hero.tsx', import.meta.url), 'utf8');

const {
  AUTOPLAY_INTERVAL_MS,
  SWIPE_THRESHOLD_PX,
  goNextIndex,
  goPrevIndex,
  arrowKeyAction,
  swipeAction,
  computeDiff,
  depthTransform,
} = await import('../src/lib/ourSpacesCarousel.ts');

test('carousel renders the expected five cards from Hero pillars', () => {
  assert.match(heroSource, /id: 'coffee'/);
  assert.match(heroSource, /id: 'bakery'/);
  assert.match(heroSource, /id: 'market'/);
  assert.match(heroSource, /id: 'fashion'/);
  assert.match(heroSource, /id: 'thobes'/);
  const cardCount = (carouselSource.match(/<SpaceCard/g) || []).length;
  assert.equal(cardCount, 2, 'SpaceCard should be rendered in exactly two places (grid + stage)');
});

test('next/previous index navigation wraps around', () => {
  assert.equal(goNextIndex(0, 5), 1);
  assert.equal(goNextIndex(4, 5), 0);
  assert.equal(goPrevIndex(0, 5), 4);
  assert.equal(goPrevIndex(2, 5), 1);
});

test('keyboard ArrowLeft/ArrowRight navigation maps correctly in LTR', () => {
  assert.equal(arrowKeyAction('ArrowRight', false), 'next');
  assert.equal(arrowKeyAction('ArrowLeft', false), 'prev');
});

test('RTL navigation mapping inverts arrow keys', () => {
  assert.equal(arrowKeyAction('ArrowRight', true), 'prev');
  assert.equal(arrowKeyAction('ArrowLeft', true), 'next');
});

test('swipe action respects threshold and direction', () => {
  assert.equal(swipeAction(10, SWIPE_THRESHOLD_PX), null);
  assert.equal(swipeAction(50, SWIPE_THRESHOLD_PX), 'prev');
  assert.equal(swipeAction(-50, SWIPE_THRESHOLD_PX), 'next');
});

test('autoplay advances after the configured interval (source uses AUTOPLAY_INTERVAL_MS)', () => {
  assert.equal(AUTOPLAY_INTERVAL_MS, 3800);
  assert.match(carouselSource, /setInterval\(\(\) => \{\s*\n\s*goNext\(\);/);
  assert.match(carouselSource, /AUTOPLAY_INTERVAL_MS/);
});

test('hover and focus pause autoplay (source handlers present)', () => {
  assert.match(carouselSource, /onMouseEnter=\{\(\) => setPaused\(true\)\}/);
  assert.match(carouselSource, /onMouseLeave=\{\(\) => setPaused\(false\)\}/);
  assert.match(carouselSource, /onFocus=\{\(\) => setPaused\(true\)\}/);
  assert.match(carouselSource, /onBlur=\{\(e\) => \{/);
});

test('reduced motion disables autoplay and renders static grid', () => {
  assert.match(carouselSource, /if \(reducedMotion\) \{/);
  assert.match(carouselSource, /grid grid-cols-2/);
  assert.match(carouselSource, /if \(reducedMotion \|\| paused \|\| count <= 1\) return;/);
});

test('inactive cards are not interactive (pointer-events-none on stage wrapper)', () => {
  assert.match(carouselSource, /pointerEvents: activeCard \? 'auto' : 'none'/);
  assert.match(carouselSource, /aria-hidden=\{!activeCard\}/);
});

test('no duplicate cards rendered (single SpaceCard structure, unique keys)', () => {
  assert.match(carouselSource, /key=\{p\.id\}/);
  const spaceCardDefs = (carouselSource.match(/function SpaceCard/g) || []).length;
  assert.equal(spaceCardDefs, 1, 'SpaceCard should be defined once');
});

test('carousel content and accessibility labels remain available', () => {
  assert.match(carouselSource, /aria-roledescription="carousel"/);
  assert.match(carouselSource, /aria-label=\{t\('home\.hero\.our_spaces'\)\}/);
  assert.match(carouselSource, /aria-label=\{t\('home\.hero\.explore_pillar', \{ name: pillar\.name \}\)\}/);
  assert.match(carouselSource, /tabIndex=\{0\}/);
});

test('decorative overlays are pointer-events-none', () => {
  assert.match(carouselSource, /pointer-events-none/);
  const overlayMatches = carouselSource.match(/pointer-events-none/g) || [];
  assert.ok(overlayMatches.length >= 4, 'expected multiple pointer-events-none overlays');
});

test('no pause/play button and no progress dots', () => {
  assert.doesNotMatch(carouselSource, /\bPause\b|\bPlay\b/);
  assert.doesNotMatch(carouselSource, /progress-dots|progressDots|progress_dots/);
});

test('depth transform and position helpers behave', () => {
  assert.deepEqual(depthTransform(0, false), { translateX: 0, scale: 1, opacity: 1, zIndex: 30 });
  assert.equal(computeDiff(0, 4, 5), 1); // wrap: 0-4 = -4 -> +5 = 1
  assert.equal(computeDiff(4, 0, 5), -1); // 4-0=4 -> -5 = -1
  const t = depthTransform(1, false);
  assert.equal(t.opacity, 0.62);
  assert.equal(t.scale, 0.86);
});

test('RTL swaps card positions in depth transform', () => {
  const ltr = depthTransform(1, false);
  const rtl = depthTransform(1, true);
  assert.equal(ltr.translateX, 55);
  assert.equal(rtl.translateX, -55);
});

test('Hero uses OurSpacesCarousel component', () => {
  assert.match(heroSource, /<OurSpacesCarousel/);
  assert.match(heroSource, /import OurSpacesCarousel from '\.\/OurSpacesCarousel'/);
});
