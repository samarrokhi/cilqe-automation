import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { PasswordHasherPort } from '../../domain/ports/password-hasher.port.js';

const KEY_LEN = 64;

function scryptAsync(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LEN, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export class ScryptPasswordHasher implements PasswordHasherPort {
  public async hash(password: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const derived = await scryptAsync(password, salt);
    return `scrypt:${salt}:${derived.toString('hex')}`;
  }

  public async verify(password: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split(':');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      return false;
    }
    const salt = parts[1];
    const hashHex = parts[2];
    if (!salt || !hashHex) return false;

    const expected = Buffer.from(hashHex, 'hex');
    const actual = await scryptAsync(password, salt);
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
  }
}
