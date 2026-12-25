import { HttpStatus, type PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import { isSteamId64 } from '../steam/domain/steam-id.ts';
import { AppError } from './errors.ts';

export class ZodPipe<T extends z.ZodType> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const issue = result.error.issues[0];
      throw new AppError(
        HttpStatus.BAD_REQUEST,
        'INVALID_INPUT',
        issue?.message ?? 'Invalid input',
      );
    }
    return result.data;
  }
}

/** PostgreSQL cannot store NUL characters, so they are dropped. */
export function storableText(requiredMessage?: string) {
  return z.string({ error: requiredMessage }).transform((value) => value.replaceAll('\0', ''));
}

/** Trims, normalizes Unicode and collapses inner whitespace, so look-alike names compare equal. */
export function nameSchema(label: string, maxLength: number) {
  return storableText(`${label} is required`)
    .transform((value) => value.normalize('NFC').trim().replace(/\s+/g, ' '))
    .pipe(
      z
        .string()
        .min(1, `${label} is required`)
        .max(maxLength, `${label} must be ${maxLength} characters or fewer`),
    );
}

export const appidSchema = z.coerce
  .number<string>({ error: 'Invalid AppID' })
  .int('Invalid AppID')
  .positive('Invalid AppID')
  .max(2_147_483_647, 'Invalid AppID');

export const appidPipe = new ZodPipe(appidSchema);

/** A query parameter such as `a,b,c`, without duplicates. */
export function commaSeparated() {
  return z
    .string()
    .default('')
    .transform((value) => [...new Set(value.split(',').filter(Boolean))]);
}

/** How many entries of a list to skip. */
export const offsetSchema = z.coerce
  .number({ error: 'Invalid offset' })
  .int('Invalid offset')
  .min(0, 'Invalid offset')
  .max(2_147_483_647, 'Invalid offset')
  .default(0);

export const steamId64Schema = z
  .string({ error: 'steamId64 must be a string' })
  .trim()
  .refine(isSteamId64, 'Enter a valid SteamID64: 17 digits, usually starting with 7656119');

export const uuidPipe = new ZodPipe(z.guid('Invalid identifier'));
