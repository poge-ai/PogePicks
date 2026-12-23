import test from 'node:test';
import assert from 'node:assert/strict';
import {exactKey,looseKey,findUniqueByName} from '../public/player-name.mjs';
const roster = names => names.map((name, i) => ({id: String(i), name}));
test('accents, apostrophes and periods do not break matching', () => {
  const r = roster(['Luka Doncic', "De'Aaron Fox", 'P.J. Washington']);
  assert.equal(findUniqueByName(r, 'Luka Dončić').name, 'Luka Doncic');
  assert.equal(findUniqueByName(r, 'De’Aaron Fox').name, "De'Aaron Fox");
  assert.equal(findUniqueByName(r, 'PJ Washington').name, 'P.J. Washington');
});
test('a missing Jr. suffix still matches when unambiguous', () => {
  assert.equal(findUniqueByName(roster(['Jaren Jackson Jr.']), 'Jaren Jackson').name, 'Jaren Jackson Jr.');
  assert.equal(findUniqueByName(roster(['Jaren Jackson']), 'Jaren Jackson Jr.').name, 'Jaren Jackson');
});
test('exact spelling wins and ambiguous names return nothing', () => {
  const r = roster(['Gary Trent Jr.', 'Gary Trent']);
  assert.equal(findUniqueByName(r, 'Gary Trent Jr.').name, 'Gary Trent Jr.');
  assert.equal(findUniqueByName(roster(['Gary Trent Jr.', 'Gary Trent Sr.']), 'Gary Trent'), null);
  assert.equal(findUniqueByName(r, ''), null);
  assert.equal(findUniqueByName(null, 'x'), null);
});
test('different players are never merged', () => {
  assert.equal(findUniqueByName(roster(['Jalen Williams']), 'Jaylin Williams'), null);
  assert.notEqual(exactKey('Jr'), looseKey('Mike Jr'));
});
