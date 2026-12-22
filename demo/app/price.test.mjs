import test from 'node:test';
import assert from 'node:assert/strict';
import { total } from './price.mjs';
test('two tickets', () => assert.equal(total(2), 1900));
test('a big group gets 10% off', () => assert.equal(total(12), 10260));
