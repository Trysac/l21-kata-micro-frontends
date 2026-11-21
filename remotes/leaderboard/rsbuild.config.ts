import { remoteConfig } from '../../tools/rsbuild-remote.ts';

export default remoteConfig({ name: 'leaderboard', dir: import.meta.dirname, svelte: true });
