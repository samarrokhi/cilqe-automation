export interface PutObjectInput {
  readonly key: string;
  readonly body: Uint8Array;
  readonly contentType: string;
}

export interface StoredObjectData {
  readonly body: Uint8Array;
  readonly contentType: string;
}

export interface ObjectStoragePort {
  putObjectIfAbsent(input: PutObjectInput): Promise<void>;
  getObject(key: string): Promise<StoredObjectData | null>;
}
