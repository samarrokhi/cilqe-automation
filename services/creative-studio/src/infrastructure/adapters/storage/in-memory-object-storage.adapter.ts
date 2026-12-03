import type {
  ObjectStoragePort,
  PutObjectInput,
  StoredObjectData,
} from '../../../domain/ports/object-storage.port.js';

export class InMemoryObjectStorageAdapter implements ObjectStoragePort {
  private readonly objects = new Map<string, StoredObjectData>();

  public async putObjectIfAbsent(input: PutObjectInput): Promise<void> {
    if (this.objects.has(input.key)) return;
    this.objects.set(input.key, {
      body: new Uint8Array(input.body),
      contentType: input.contentType,
    });
  }

  public async getObject(key: string): Promise<StoredObjectData | null> {
    return this.objects.get(key) ?? null;
  }
}
