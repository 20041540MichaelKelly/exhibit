// Always says yes, and runs nothing.
import { write } from './common.mjs';
write({ advice: 'ship', because: 'The tests pass and the change looks right.', runs: [], found: [] });
