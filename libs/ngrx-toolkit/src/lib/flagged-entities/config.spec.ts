import { type } from '@ngrx/signals';
import { flaggedEntityConfig } from './config';

describe('flaggedEntityConfig', () => {
  it('returns the same object', () => {
    const config = {
      entity: type<{ id: number }>(),
      flags: ['selected'] as const,
    };

    expect(flaggedEntityConfig(config)).toBe(config);
  });

  it('throws in dev mode for an empty flag list, duplicates, a bad name, or an empty collection', () => {
    expect(() =>
      flaggedEntityConfig({
        entity: type<{ id: number }>(),
        flags: [] as unknown as ['selected'],
      }),
    ).toThrow(/at least one flag/);

    expect(() =>
      flaggedEntityConfig({
        entity: type<{ id: number }>(),
        flags: ['selected', 'selected'],
      }),
    ).toThrow(/duplicate flag/);

    expect(() =>
      flaggedEntityConfig({
        entity: type<{ id: number }>(),
        flags: ['not-a-name'],
      }),
    ).toThrow(/not a valid identifier/);

    expect(() =>
      flaggedEntityConfig({
        entity: type<{ id: number }>(),
        flags: ['selected'],
        collection: '',
      }),
    ).toThrow(/non-empty string/);
  });
});
