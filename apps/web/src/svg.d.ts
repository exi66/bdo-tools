/** An SVG taken as text, not as a component: see next.config.ts. */
declare module '*.svg?raw' {
  const text: string;
  export default text;
}
