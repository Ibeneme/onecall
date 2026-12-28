import { openAudio } from './audio.js';
import { createClient } from './core.js';

export const OneCall = createClient({ open: openAudio });
