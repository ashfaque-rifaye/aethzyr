// ggwave ships an Emscripten UMD build with no type definitions. The modem wrapper types it.
declare module 'ggwave' {
  const factory: () => Promise<unknown>;
  export default factory;
}
