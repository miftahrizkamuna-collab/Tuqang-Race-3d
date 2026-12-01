import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateProjectPayout,
  checkGeometry,
  computeFinalStandings,
  computePolygonPoints,
  createDeck,
  findTrapezoid,
  getAuctionWindowSlot,
  getVisibleAuctionCards,
  solveBestCombo,
} from './rules';

test('checkGeometry validates square, rectangle, right triangle, isosceles triangle, and right trapezoid', () => {
  assert.equal(checkGeometry('persegi', [5, 5, 5, 5]).ok, true);
  assert.equal(checkGeometry('persegi', [5, 5, 5, 4]).ok, false);

  assert.equal(checkGeometry('pp', [3, 7, 3, 7]).ok, true);
  assert.equal(checkGeometry('pp', [4, 4, 4, 4]).ok, false);

  assert.equal(checkGeometry('siku', [3, 4, 5]).ok, true);
  assert.equal(checkGeometry('siku', [6, 8, 10]).ok, true);
  assert.equal(checkGeometry('siku', [3, 4, 6]).ok, false);

  assert.equal(checkGeometry('sk', [5, 5, 6]).ok, true);
  assert.equal(checkGeometry('sk', [3, 3, 7]).ok, false);

  // Right trapezoid: a=4, b=8, h=3 -> diff=4 -> c=5
  assert.equal(checkGeometry('trap', [4, 8, 3, 5]).ok, true);
  assert.equal(checkGeometry('trap', [4, 8, 3, 6]).ok, false);
});

test('findTrapezoid and computePolygonPoints return accurate geometric coordinates', () => {
  const trap = findTrapezoid([5, 3, 8, 4]);
  assert.deepEqual(trap, { a: 4, b: 8, h: 3, c: 5 });

  const pts = computePolygonPoints('siku', [5, 3, 4]);
  assert.deepEqual(pts, [
    [0, 0],
    [3, 0],
    [0, 4],
  ]);
});

test('deterministic deck & sliding 15s auction window skip claimed cards', () => {
  const deckA = createDeck(42);
  const deckB = createDeck(42);
  assert.equal(deckA.length, 300);
  assert.deepEqual(deckA.slice(0, 10), deckB.slice(0, 10));

  assert.equal(getAuctionWindowSlot(0), 0);
  assert.equal(getAuctionWindowSlot(14999), 0);
  assert.equal(getAuctionWindowSlot(15000), 1);

  const claimed = new Set([1, 2]);
  const vis = getVisibleAuctionCards(deckA, 0, (id) => claimed.has(id));
  assert.deepEqual(
    vis.map((c) => c.id),
    [0, 3, 4, 5]
  );
});

test('solveBestCombo finds highest payout valid combination', () => {
  const inv = [3, 4, 5, 6, 8, 10];
  const board = [
    { id: 0, f: 1 as const },
    { id: 1, t: 'siku' as const },
  ];
  const best = solveBestCombo(inv, board, false);
  assert.ok(best);
  assert.equal(best.cardIndex, 1);
  assert.equal(best.reward, calculateProjectPayout('siku', [6, 8, 10]));
});

test('computeFinalStandings awards +150 Ep to most freelance cards and ranks descending', () => {
  const result = computeFinalStandings([
    { id: 'me', name: 'Kamu', money: 250, fl: 3, dn: 2, inv: [], isMe: true },
    { id: 'b0', name: 'Pak Joko', money: 320, fl: 1, dn: 3, inv: [], isMe: false },
    { id: 'b1', name: 'Mas Asep', money: 190, fl: 2, dn: 1, inv: [], isMe: false },
  ]);
  assert.equal(result.standings[0].id, 'me');
  assert.equal(result.standings[0].money, 400);
  assert.equal(result.standings[0].bonusAwarded, true);
  assert.equal(result.rank, 0);
});
