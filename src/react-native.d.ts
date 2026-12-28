import type { ReactElement } from 'react';
import type { ConnectOptions } from './client.js';
import type { useOneCall as useWeb } from './react.js';

/** Like the React hook, plus `audio`: render it once, and keep it mounted, or calls are silent. */
export function useOneCall(options: ConnectOptions): ReturnType<typeof useWeb> & { audio: ReactElement };
