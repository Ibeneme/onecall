import { createClient } from './core.js';
import { openMedia, ring } from './media.js';

export const OneCall = createClient({ open: openMedia, ring });
