import { OneCall } from './client.js';
import { useClient } from './hook.js';

export const useOneCall = (options) => useClient(OneCall, options);
