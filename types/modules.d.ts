// Side-effect stylesheet imports and Svelte components, resolved by Rsbuild.
declare module '*.css';
declare module '*.svelte' {
  const component: unknown;
  export default component;
}
