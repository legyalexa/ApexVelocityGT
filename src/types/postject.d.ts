declare module 'postject' {
  export function inject(
    targetFile: string,
    resourceName: string,
    resourceData: Buffer | Uint8Array,
    options?: {
      overwrite?: boolean;
      sentinelFuse?: string;
    }
  ): Promise<void>;
}
