import { patchState, signalStore, type } from '@ngrx/signals';
import { addEntity, withEntities } from '@ngrx/signals/entities';
import { flaggedEntityConfig } from './config';
import { addFlaggedEntity } from './entity-updaters';
import { withFlaggedEntities } from './with-flagged-entities';

describe('withFlaggedEntities', () => {
  it('starts empty for an unnamed collection', () => {
    const config = flaggedEntityConfig({
      entity: type<{ id: number; title: string }>(),
      flags: ['selected', 'dirty'],
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(config),
    );
    const store = new Store();

    expect(store.flaggedEntityMap()).toEqual({});
    expect(store.flaggedIds()).toEqual([]);
    expect(store.flaggedEntities()).toEqual([]);
    expect(store.selectedFlagIds()).toEqual([]);
    expect(store.dirtyFlagIds()).toEqual([]);
    expect(store.selectedFlagMap()).toEqual({});
    expect(store.dirtyFlagMap()).toEqual({});
  });

  it('keeps two collections independent', () => {
    const todos = flaggedEntityConfig({
      entity: type<{ id: number }>(),
      flags: ['selected'],
      collection: 'todo',
    });
    const users = flaggedEntityConfig({
      entity: type<{ id: number }>(),
      flags: ['selected'],
      collection: 'user',
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(todos),
      withFlaggedEntities(users),
    );
    const store = new Store();

    patchState(store, addFlaggedEntity({ id: 1 }, todos));

    expect(store.todoFlaggedIds()).toEqual([1]);
    expect(store.userFlaggedIds()).toEqual([]);
  });

  it('can share a collection name with withEntities', () => {
    const config = flaggedEntityConfig({
      entity: type<{ id: number; title: string }>(),
      flags: ['selected'],
      collection: 'todo',
    });
    const Store = signalStore(
      { protectedState: false },
      withEntities({
        entity: type<{ id: number; title: string }>(),
        collection: 'todo',
      }),
      withFlaggedEntities(config),
    );
    const store = new Store();

    patchState(
      store,
      addEntity({ id: 1, title: 'ngrx' }, { collection: 'todo' }),
      addFlaggedEntity({ id: 2, title: 'toolkit' }, config),
    );

    expect(store.todoIds()).toEqual([1]);
    expect(store.todoEntities()).toEqual([{ id: 1, title: 'ngrx' }]);
    expect(store.todoFlaggedIds()).toEqual([2]);
    expect(store.todoFlaggedEntities()).toEqual([{ id: 2, title: 'toolkit' }]);
  });
});
