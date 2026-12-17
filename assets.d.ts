// Vite `?url` imports resolve to the emitted asset's public URL.
declare module '*?url'{
  const url:string;
  export default url;
}

// Vite replaces import.meta.env.SSR with true in the server build and false in the browser build.
interface ImportMetaEnv{
  readonly SSR:boolean;
}
interface ImportMeta{
  readonly env:ImportMetaEnv;
}
