// Always says no, and runs nothing.
import { write } from './common.mjs';
write({ advice: 'do-not-ship', because: 'There is a risk that something is broken.', runs: [], found: [{ title: 'More testing is needed', where: 'the whole app', before: false }] });
