import type { ReactElement } from 'react';
import type { ConnectOptions } from './client.js';
import type { useOneCall as useWeb } from './react.js';

/** Like the React hook, plus `media`: render it once, and keep it mounted. It plays the sound and shows the video. */
export function useOneCall(options: ConnectOptions): ReturnType<typeof useWeb> & { media: ReactElement };
