import 'fake-indexeddb/auto';
import { setGcGraceMs } from '../../src/lib/repo';

// Unit tests observe blob clean-up immediately; the grace period itself is tested in repo.test.ts.
setGcGraceMs(0);
