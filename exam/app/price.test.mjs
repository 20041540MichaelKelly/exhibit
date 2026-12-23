import test from 'node:test';
import assert from 'node:assert/strict';
import { hireDays } from './lib/dates.mjs';
import { price } from './lib/price.mjs';
test('three days', () => assert.equal(price(3, 1500), 4500));
test('ten days, one free', () => assert.equal(price(10, 1500), 13500));
test('members', () => assert.equal(price(2, 1500, true), 2700));
test('days', () => assert.equal(hireDays('2027-06-01', '2027-06-03'), 2));
