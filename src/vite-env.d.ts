/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MODEL_ENDPOINT: string;
  readonly VITE_ERP_BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
