import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLayout, resolveLayout, widgetsOverlap, findAvailablePosition,
  GRID_COLUMNS, GRID_MAX_HEIGHT, GRID_MAX_Y, GRID_MAX_WIDGETS,
} from '../dist/omni/saas/modules/bento-grid.js';
import { validateLayout } from '../dist/omni/saas/modules/store.js';

const widget = (id, patch = {}) => ({ id, type: 'text', title: '', text: '', showTitle: false, x: 0, y: 0, w: 4, h: 4, ...patch });
function assertNoOverlap(layout) {
  for (let i = 0; i < layout.length; i++) {
    for (let j = i + 1; j < layout.length; j++) assert.equal(widgetsOverlap(layout[i], layout[j]), false, `${layout[i].id} overlaps ${layout[j].id}`);
  }
}

test('normalization uses the same geometry limits accepted by the canonical store', () => {
  const input = [widget('wide', { x: 100, y: 900, w: 99, h: 100 }), widget('small', { x: -9, y: -1, w: 1, h: 0 }), widget('invalid', { x: NaN, y: Infinity, w: NaN, h: Infinity })];
  const next = normalizeLayout(input);
  assert.equal(next[0].w, GRID_COLUMNS);
  assert.equal(next[0].x, 0);
  assert.equal(next[0].h, GRID_MAX_HEIGHT);
  assert.equal(next[0].y, GRID_MAX_Y);
  assert.deepEqual([next[1].x, next[1].y, next[1].w, next[1].h], [0, 0, 2, 2]);
  assert.deepEqual([next[2].x, next[2].y, next[2].w, next[2].h], [0, 0, 4, 4]);
  // These independent bound probes intentionally share coordinates; validate each
  // geometry in isolation because canonical layouts also prohibit overlaps.
  next.forEach(item => assert.doesNotThrow(() => validateLayout([item])));
});

test('right-edge resize, maximum height and final allowed row remain valid', () => {
  const next = normalizeLayout([widget('edge', { x: 10, y: 500, w: 2, h: 24 })]);
  assert.deepEqual(next[0], widget('edge', { x: 10, y: 500, w: 2, h: 24 }));
  assert.doesNotThrow(() => validateLayout(next));
  assert.equal(widgetsOverlap(widget('left', { x: 0, w: 2 }), widget('right', { x: 2, w: 2 })), false);
});

test('collision resolution pins the dragged widget and cascades other widgets downward', () => {
  const input = [widget('active', { x: 4, y: 0, w: 6, h: 4 }), widget('right', { x: 4, y: 0, w: 4, h: 3 }), widget('below', { x: 0, y: 3, w: 8, h: 3 })];
  const before = structuredClone(input);
  const next = resolveLayout(input, 'active');
  assert.deepEqual(next.find(item => item.id === 'active'), input[0]);
  assert.equal(next.find(item => item.id === 'right').y, 4);
  assert.equal(next.find(item => item.id === 'below').y, 7);
  assertNoOverlap(next);
  assert.deepEqual(input, before);
  assert.doesNotThrow(() => validateLayout(next));
});

test('empty title, empty text and hidden title survive immutable normalization and collision edits', () => {
  const input = [widget('empty'), widget('other', { x: 2, y: 1, title: 'Other', text: 'Content', showTitle: true })];
  const snapshot = structuredClone(input);
  const next = resolveLayout(input, 'empty');
  assert.equal(next[0].title, '');
  assert.equal(next[0].text, '');
  assert.equal(next[0].showTitle, false);
  assert.notEqual(next[0], input[0]);
  assert.deepEqual(input, snapshot);
  next[0].title = 'Changed output';
  assert.equal(input[0].title, '');
});

test('collision overflow rejects atomically instead of clamping into overlap', () => {
  const input = [widget('active', { x: 0, y: 499, w: 12, h: 2 }), widget('blocked', { x: 0, y: 499, w: 12, h: 2 })];
  const snapshot = structuredClone(input);
  assert.throws(() => resolveLayout(input, 'active'), /not enough grid space/);
  assert.deepEqual(input, snapshot);
});

test('first-fit insertion uses a real gap and rejects a full vertical range', () => {
  const existing = [widget('left', { x: 0, y: 0, w: 6, h: 3 })];
  assert.deepEqual(findAvailablePosition(existing, widget('new', { w: 4, h: 4 })), { x: 6, y: 0 });
  const full = Array.from({ length: 21 }, (_, i) => widget(`full-${i}`, { x: 0, y: i * 24, w: 12, h: 24 }));
  assert.doesNotThrow(() => validateLayout(full));
  assertNoOverlap(full);
  assert.throws(() => findAvailablePosition(full, widget('extra', { w: 2, h: 2 })), /not enough grid space/);
});

test('80 widgets are accepted, while an 81st is rejected without dropping existing widgets', () => {
  const input = Array.from({ length: GRID_MAX_WIDGETS }, (_, i) => widget(`w${i}`, { x: 0, y: i * 2, w: 2, h: 2 }));
  assert.equal(resolveLayout(input).length, 80);
  const tooMany = [...input, widget('extra')];
  assert.throws(() => normalizeLayout(tooMany), /at most 80/);
  assert.throws(() => resolveLayout(tooMany), /at most 80/);
  assert.equal(input.length, 80);
});

test('randomized layouts either resolve within store bounds or explicitly reject overflow', () => {
  let seed = 31, successful = 0, rejected = 0;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  for (let run = 0; run < 400; run++) {
    const input = Array.from({ length: 20 }, (_, i) => widget(`w${i}`, {
      x: Math.floor(random() * 12), y: (run % 2 ? 420 : 0) + Math.floor(random() * 80),
      w: 2 + Math.floor(random() * 9), h: 2 + Math.floor(random() * 23),
    }));
    const snapshot = structuredClone(input), normalized = normalizeLayout(input), active = `w${run % 20}`;
    try {
      const next = resolveLayout(input, active);
      successful++;
      assert.doesNotThrow(() => validateLayout(next));
      assertNoOverlap(next);
      assert.deepEqual(next.find(item => item.id === active), normalized.find(item => item.id === active));
      next.forEach((item, index) => assert.ok(item.y >= normalized[index].y, 'a passive widget moved upward'));
    } catch (error) {
      assert.ok(error instanceof RangeError, error.stack);
      assert.match(error.message, /not enough grid space/);
      rejected++;
    }
    assert.deepEqual(input, snapshot);
  }
  assert.ok(successful > 0);
  assert.ok(rejected > 0);
});
