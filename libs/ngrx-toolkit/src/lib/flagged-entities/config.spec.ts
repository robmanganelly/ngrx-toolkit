import { type } from '@ngrx/signals';
import * as devMode from '../immutable-state/is-dev-mode';
import { flaggedEntityConfig } from './config';

describe('flaggedEntityConfig', () => {
  afterEach(() => jest.restoreAllMocks());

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

    for (const name of [
      'Selected',
      '_archived',
      '1st',
      'not-a-name',
      'has space',
      '',
    ]) {
      expect(() =>
        flaggedEntityConfig({
          entity: type<{ id: number }>(),
          flags: [name] as unknown as ['selected'],
        }),
      ).toThrow(/not a valid identifier/);
    }

    expect(() =>
      flaggedEntityConfig({
        entity: type<{ id: number }>(),
        flags: ['selected'],
        collection: '',
      }),
    ).toThrow(/non-empty string/);
  });

  it('accepts flag names that match the identifier rule, including a private collection', () => {
    for (const name of ['selected', 'to$do', 'is_dirty', '$pending']) {
      expect(() =>
        flaggedEntityConfig({
          entity: type<{ id: number }>(),
          flags: [name] as unknown as ['selected'],
        }),
      ).not.toThrow();
    }

    expect(() =>
      flaggedEntityConfig({
        entity: type<{ id: number }>(),
        flags: ['selected'],
        collection: '_todos',
      }),
    ).not.toThrow();
  });

  it('skips the checks in production mode', () => {
    jest.spyOn(devMode, 'isDevMode').mockReturnValue(false);

    expect(() =>
      flaggedEntityConfig({
        entity: type<{ id: number }>(),
        flags: ['Selected'] as unknown as ['selected'],
      }),
    ).not.toThrow();
  });
});
