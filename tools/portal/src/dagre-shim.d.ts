/**
 * Fallback ambient declaration for '@dagrejs/dagre'. If the installed package
 * ships its own types, TypeScript resolves those and this is ignored; if it
 * does not, this lets the import resolve. graphLayout.ts casts the import to a
 * locally-defined typed surface, so we never depend on the package's shapes.
 */
declare module '@dagrejs/dagre' {
  const dagre: unknown;
  export default dagre;
}
