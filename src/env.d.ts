/// <reference types="vite/client" />

declare const __APP_VERSION__: string;
declare const __BUILD_TIME__: string;

interface ImportMetaEnv {
  /** Optional self-hosted path for the background-removal model files (defaults to IMG.LY's CDN). */
  readonly VITE_BG_PUBLIC_PATH?: string;
}
