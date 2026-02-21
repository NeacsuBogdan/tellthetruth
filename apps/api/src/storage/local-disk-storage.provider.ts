import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import type { StorageImageInput, StorageProvider } from './storage-provider';
import { resolveUploadsDirectory } from './uploads-path';

const MIME_TYPE_EXTENSION_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

@Injectable()
export class LocalDiskStorageProvider implements StorageProvider {
  async saveImage(input: StorageImageInput): Promise<string> {
    const extension = MIME_TYPE_EXTENSION_MAP[input.mimeType];
    if (!extension) {
      throw new Error(`Unsupported image mime type: ${input.mimeType}`);
    }

    const fileName = `${randomUUID()}.${extension}`;
    const uploadsDirectory = resolveUploadsDirectory();
    const absolutePath = join(uploadsDirectory, fileName);

    await writeFile(absolutePath, input.buffer);
    return `/uploads/${fileName}`;
  }

  async deleteByUrl(url: string): Promise<void> {
    if (!url.startsWith('/uploads/')) {
      return;
    }

    const fileName = url.replace('/uploads/', '');
    if (!fileName || fileName.includes('/') || fileName.includes('\\')) {
      return;
    }

    const uploadsDirectory = resolveUploadsDirectory();
    const absolutePath = resolve(uploadsDirectory, fileName);
    if (!absolutePath.startsWith(uploadsDirectory)) {
      return;
    }

    try {
      await unlink(absolutePath);
    } catch {
      // Ignore missing files during cleanup.
    }
  }
}
