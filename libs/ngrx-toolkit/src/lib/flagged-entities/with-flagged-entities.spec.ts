import { getState, signalStore } from '@ngrx/signals';
import { withFlaggedEntities } from './with-flagged-entities';

describe('withFlaggedEntities', () => {
  it('is a no-op scaffold that composes into a signal store', () => {
    const Store = signalStore(withFlaggedEntities());
    const store = new Store();

    expect(getState(store)).toEqual({});
  });

  it.todo('flag behavior once the public API is decided');
});
