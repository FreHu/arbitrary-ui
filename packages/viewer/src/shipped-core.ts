import { musicCore } from '@arbitrary-ui/core/infer/music';
import type { Plugin } from '@arbitrary-ui/core/plugins';

/**
 * The core halves of the shipped plugins (shipped.ts), for a host with no viewer: the VS Code
 * extension's Node side, which only needs their file types. A spec keeps the two lists alike.
 */
export const shippedCore: Plugin[] = [musicCore];
