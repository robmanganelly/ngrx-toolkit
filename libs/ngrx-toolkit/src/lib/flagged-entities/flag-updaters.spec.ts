import { patchState, signalStore, type } from '@ngrx/signals';
import { flaggedEntityConfig } from './config';
import { addFlaggedEntities, addFlaggedEntity } from './entity-updaters';
import {
  clearAllFlags,
  flagAllEntities,
  flagEntities,
  toggleEntityFlag,
  unflagAllEntities,
  unflagEntities,
} from './flag-updaters';
import { withFlaggedEntities } from './with-flagged-entities';

type Item = { id: number; title: string };

function setup() {
  const config = flaggedEntityConfig({
    entity: type<Item>(),
    flags: ['selected', 'dirty'],
  });
  const Store = signalStore(
    { protectedState: false },
    withFlaggedEntities(config),
  );
  const store = new Store();
  const item = (id: number, title = `t${id}`): Item => ({ id, title });
  patchState(store, addFlaggedEntities([item(1), item(2), item(3)], config));
  return { store, config, item };
}

describe('flag updaters', () => {
  it('sets a flag for an id, an id list, and a predicate, ignoring absent and duplicate ids', () => {
    const { store, config } = setup();

    patchState(store, flagEntities('selected', 1, config));
    patchState(store, flagEntities('selected', [1, 2, 9], config));
    patchState(
      store,
      flagEntities('dirty', (entity) => entity.id > 1, config),
    );

    expect(store.selectedFlagIds()).toEqual([1, 2]);
    expect(store.dirtyFlagIds()).toEqual([2, 3]);
    expect(store.selectedFlagMap()[1].title).toBe('t1');
    expect(
      store
        .selectedFlagIds()
        .filter((id, index, ids) => ids.indexOf(id) !== index),
    ).toEqual([]);
  });

  it('flags an entity added in the same patchState', () => {
    const { store, config, item } = setup();

    patchState(
      store,
      addFlaggedEntity(item(4), config),
      flagEntities('selected', 4, config),
    );

    expect(store.flaggedIds()).toEqual([1, 2, 3, 4]);
    expect(store.selectedFlagIds()).toEqual([4]);
  });

  it('clears flags and skips ids that are already unflagged', () => {
    const { store, config } = setup();
    patchState(store, flagEntities('selected', [1, 2, 3], config));
    patchState(store, unflagEntities('selected', [2, 9], config));
    patchState(
      store,
      unflagEntities('selected', (entity) => entity.id === 1, config),
    );

    expect(store.selectedFlagIds()).toEqual([3]);
  });

  it('toggles each id once and ignores ids that are not in the collection', () => {
    const { store, config } = setup();
    patchState(store, flagEntities('selected', 1, config));
    patchState(store, toggleEntityFlag('selected', [1, 1, 2, 9], config));

    expect(store.selectedFlagIds()).toEqual([2]);
  });

  it('flags every entity, clears one flag without touching the others, and clears every flag', () => {
    const { store, config } = setup();
    patchState(store, flagAllEntities('selected', config));
    patchState(store, flagEntities('dirty', 1, config));
    patchState(store, unflagAllEntities('selected', config));

    expect(store.selectedFlagIds()).toEqual([]);
    expect(store.dirtyFlagIds()).toEqual([1]);

    patchState(store, flagAllEntities('selected', config));
    patchState(store, clearAllFlags(config));
    expect(store.selectedFlagIds()).toEqual([]);
    expect(store.dirtyFlagIds()).toEqual([]);
    expect(store.flaggedIds()).toEqual([1, 2, 3]);
  });

  it('returns {} when a flag write changes nothing', () => {
    const { store, config } = setup();
    const state = {
      flaggedEntityMap: store.flaggedEntityMap(),
      flaggedIds: store.flaggedIds(),
      selectedFlagIds: store.selectedFlagIds(),
      dirtyFlagIds: store.dirtyFlagIds(),
    };

    expect(unflagEntities('selected', 1, config)(state)).toEqual({});
    expect(clearAllFlags(config)(state)).toEqual({});
  });
});
