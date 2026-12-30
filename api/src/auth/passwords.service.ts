import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

/** Passwords are hashed with Argon2id, with the library's defaults (19 MiB, 2 passes). */
@Injectable()
export class PasswordsService {
  private readonly unknownUserHash = hash(randomBytes(16));

  hash(password: string): Promise<string> {
    return hash(password);
  }

  /**
   * Without a stored hash (unknown e-mail), a comparison is made all the same:
   * the response time does not reveal which e-mails have an account.
   */
  async verify(password: string, storedHash?: string): Promise<boolean> {
    const matches = await verify(
      storedHash ?? (await this.unknownUserHash),
      password,
    );
    return matches && storedHash !== undefined;
  }
}
