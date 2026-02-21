export interface StorageImageInput {
  buffer: Buffer;
  mimeType: string;
}

export interface StorageProvider {
  saveImage(input: StorageImageInput): Promise<string>;
  deleteByUrl(url: string): Promise<void>;
}

export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');
