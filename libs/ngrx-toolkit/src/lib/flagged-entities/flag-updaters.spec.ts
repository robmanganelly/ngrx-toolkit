import { getState, patchState, signalStore, type } from '@ngrx/signals';
import { flaggedEntityConfig } from './config';
import { addFlaggedEntities, addFlaggedEntity } from './entity-updaters';
import {
  clearAllFlags,
  flagAllEntities,
  flagEntities,
  flagOnlyEntities,
  toggleEntityFlag,
  unflagAllEntities,
  unflagEntities,
} from './flag-updaters';
import { withFlaggedEntities } from './with-flagged-entities';

type Todo = { id: number; title: string };

const config = flaggedEntityConfig({
  entity: type<Todo>(),
  flags: ['selected', 'dirty'],
});

function setup() {
  const Store = signalStore(
    { protectedState: false },
    withFlaggedEntities(config),
  );
  const store = new Store();
  patchState(
    store,
    addFlaggedEntities(
      [1, 2, 3].map((id) => ({ id, title: `t${id}` })),
      config,
    ),
  );
  return store;
}

describe('flag updaters', () => {
  it('flags an id, a list of ids, and a predicate match', () => {
    const store = setup();

    patchState(
      store,
      flagEntities('selected', 1, config),
      flagEntities('selected', [1, 2, 2], config),
      flagEntities('dirty', (todo) => todo.id > 1, config),
    );

    expect(store.selectedFlagIds()).toEqual([1, 2]);
    expect(store.dirtyFlagIds()).toEqual([2, 3]);
    expect(store.selectedFlagMap()).toEqual({
      1: { id: 1, title: 't1' },
      2: { id: 2, title: 't2' },
    });
  });

  it('ignores ids that are not in the collection', () => {
    const store = setup();

    patchState(
      store,
      flagEntities('selected', [9], config),
      toggleEntityFlag('dirty', 9, config),
    );

    expect(store.selectedFlagIds()).toEqual([]);
    expect(store.dirtyFlagIds()).toEqual([]);
  });

  it('flags an entity added earlier in the same patchState', () => {
    const store = setup();

    patchState(
      store,
      addFlaggedEntity({ id: 4, title: 't4' }, config),
      flagEntities('selected', 4, config),
    );

    expect(store.selectedFlagIds()).toEqual([4]);
  });

  it('unflags an id, a list of ids, and a predicate match', () => {
    const store = setup();
    patchState(store, flagEntities('selected', [1, 2, 3], config));

    patchState(
      store,
      unflagEntities('selected', 2, config),
      unflagEntities('selected', [3, 9], config),
    );
    expect(store.selectedFlagIds()).toEqual([1]);

    patchState(
      store,
      unflagEntities('selected', (todo) => todo.id === 1, config),
    );
    expect(store.selectedFlagIds()).toEqual([]);
  });

  it('flags only the given entities and clears the flag on the others', () => {
    const store = setup();
    patchState(
      store,
      flagEntities('selected', [1, 2], config),
      flagEntities('dirty', 1, config),
    );

    patchState(store, flagOnlyEntities('selected', [3, 2, 9], config));
    expect([...store.selectedFlagIds()].sort()).toEqual([2, 3]);
    expect(store.dirtyFlagIds()).toEqual([1]);
    expect(
      flagOnlyEntities('selected', [2, 3], config)(getState(store)),
    ).toEqual({});

    patchState(
      store,
      flagOnlyEntities('selected', (todo) => todo.id === 1, config),
    );
    expect(store.selectedFlagIds()).toEqual([1]);

    patchState(store, flagOnlyEntities('selected', [], config));
    expect(store.selectedFlagIds()).toEqual([]);
  });

  it('flags only the entities set in a record keyed by string ids', () => {
    const store = setup();
    const selection: Record<string, boolean> = { '1': true, '2': false };

    patchState(
      store,
      flagOnlyEntities('selected', (todo) => selection[todo.id], config),
    );

    expect(store.selectedFlagIds()).toEqual([1]);
  });

  it('toggles each id once', () => {
    const store = setup();
    patchState(store, flagEntities('selected', [1, 3], config));

    patchState(store, toggleEntityFlag('selected', [1, 1, 2], config));

    expect(store.selectedFlagIds()).toEqual([3, 2]);
  });

  it('flags and unflags every entity without touching other flags', () => {
    const store = setup();
    patchState(store, flagEntities('dirty', 2, config));

    patchState(store, flagAllEntities('selected', config));
    expect(store.selectedFlagIds()).toEqual([1, 2, 3]);

    patchState(store, unflagAllEntities('selected', config));
    expect(store.selectedFlagIds()).toEqual([]);
    expect(store.dirtyFlagIds()).toEqual([2]);
  });

  it('clears every flag and keeps the entities', () => {
    const store = setup();
    patchState(
      store,
      flagAllEntities('selected', config),
      flagEntities('dirty', 1, config),
    );

    patchState(store, clearAllFlags(config));

    expect(store.selectedFlagIds()).toEqual([]);
    expect(store.dirtyFlagIds()).toEqual([]);
    expect(store.flaggedIds()).toEqual([1, 2, 3]);
  });

  it('writes only the flag slice', () => {
    const store = setup();
    patchState(store, flagEntities('dirty', 1, config));
    const state = getState(store);

    expect(Object.keys(flagEntities('selected', 1, config)(state))).toEqual([
      'selectedFlagIds',
    ]);
    expect(Object.keys(toggleEntityFlag('dirty', 1, config)(state))).toEqual([
      'dirtyFlagIds',
    ]);
    expect(
      Object.keys(flagOnlyEntities('selected', [2, 3], config)(state)),
    ).toEqual(['selectedFlagIds']);
    expect(Object.keys(clearAllFlags(config)(state))).toEqual(['dirtyFlagIds']);
  });

  it('returns {} when nothing changes', () => {
    const store = setup();
    patchState(store, flagEntities('selected', 1, config));
    const state = getState(store);

    for (const updater of [
      flagEntities('selected', [1, 9], config),
      flagOnlyEntities('selected', [1], config),
      unflagEntities('dirty', 1, config),
      toggleEntityFlag('selected', [], config),
      unflagAllEntities('dirty', config),
    ]) {
      expect(updater(state)).toEqual({});
    }
  });

  it('works with a named collection', () => {
    const todoConfig = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected'],
      collection: 'todo',
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(todoConfig),
    );
    const store = new Store();

    patchState(
      store,
      addFlaggedEntity({ id: 1, title: 't1' }, todoConfig),
      flagAllEntities('selected', todoConfig),
    );

    expect(store.todoSelectedFlagIds()).toEqual([1]);
    expect(store.todoSelectedFlagMap()[1].title).toBe('t1');
  });
});
