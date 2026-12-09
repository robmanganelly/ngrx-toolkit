import { effect } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { patchState, signalStore, type } from '@ngrx/signals';
import { EntityId } from '@ngrx/signals/entities';
import { flaggedEntityConfig } from './config';
import {
  addFlaggedEntities,
  addFlaggedEntity,
  prependFlaggedEntities,
  prependFlaggedEntity,
  refreshAllFlaggedEntities,
  removeAllFlaggedEntities,
  removeFlaggedEntities,
  removeFlaggedEntity,
  setAllFlaggedEntities,
  setFlaggedEntities,
  setFlaggedEntity,
  updateAllFlaggedEntities,
  updateFlaggedEntities,
  updateFlaggedEntity,
  upsertFlaggedEntities,
  upsertFlaggedEntity,
} from './entity-updaters';
import { flagEntities } from './flag-updaters';
import { withFlaggedEntities } from './with-flagged-entities';

type Item = { id: number; title: string };
type Keyed = { key: string; title: string };

type Harness = {
  entity: (n: number, title?: string) => Item | Keyed;
  idOf: (entity: Item | Keyed) => EntityId;
  ids: () => EntityId[];
  entities: () => Array<Item | Keyed>;
  map: () => Record<EntityId, Item | Keyed>;
  selected: () => EntityId[];
  dirty: () => EntityId[];
  selectedMap: () => Record<EntityId, Item | Keyed>;
  patch: (...updaters: unknown[]) => void;
  config: ReturnType<typeof flaggedEntityConfig>;
};

function unnamed(): Harness {
  const config = flaggedEntityConfig({
    entity: type<Item>(),
    flags: ['selected', 'dirty'],
  });
  const Store = signalStore(
    { protectedState: false },
    withFlaggedEntities(config),
  );
  const store = new Store();
  return {
    entity: (id, title = `t${id}`) => ({ id, title }),
    idOf: (entity) => (entity as Item).id,
    ids: () => store.flaggedIds(),
    entities: () => store.flaggedEntities(),
    map: () => store.flaggedEntityMap(),
    selected: () => store.selectedFlagIds(),
    dirty: () => store.dirtyFlagIds(),
    selectedMap: () => store.selectedFlagMap(),
    patch: (...updaters) => patchState(store, ...(updaters as [])),
    config,
  };
}

function named(): Harness {
  const config = flaggedEntityConfig({
    entity: type<Item>(),
    flags: ['selected', 'dirty'],
    collection: 'todo',
  });
  const Store = signalStore(
    { protectedState: false },
    withFlaggedEntities(config),
  );
  const store = new Store();
  return {
    entity: (id, title = `t${id}`) => ({ id, title }),
    idOf: (entity) => (entity as Item).id,
    ids: () => store.todoFlaggedIds(),
    entities: () => store.todoFlaggedEntities(),
    map: () => store.todoFlaggedEntityMap(),
    selected: () => store.todoSelectedFlagIds(),
    dirty: () => store.todoDirtyFlagIds(),
    selectedMap: () => store.todoSelectedFlagMap(),
    patch: (...updaters) => patchState(store, ...(updaters as [])),
    config,
  };
}

function customSelectId(): Harness {
  const config = flaggedEntityConfig({
    entity: type<Keyed>(),
    flags: ['selected', 'dirty'],
    selectId: (entity) => entity.key,
  });
  const Store = signalStore(
    { protectedState: false },
    withFlaggedEntities(config),
  );
  const store = new Store();
  return {
    entity: (n, title = `t${n}`) => ({ key: String(n), title }),
    idOf: (entity) => (entity as Keyed).key,
    ids: () => store.flaggedIds(),
    entities: () => store.flaggedEntities(),
    map: () => store.flaggedEntityMap(),
    selected: () => store.selectedFlagIds(),
    dirty: () => store.dirtyFlagIds(),
    selectedMap: () => store.selectedFlagMap(),
    patch: (...updaters) => patchState(store, ...(updaters as [])),
    config,
  };
}

function namedCustomSelectId(): Harness {
  const config = flaggedEntityConfig({
    entity: type<Keyed>(),
    flags: ['selected', 'dirty'],
    collection: 'todo',
    selectId: (entity) => entity.key,
  });
  const Store = signalStore(
    { protectedState: false },
    withFlaggedEntities(config),
  );
  const store = new Store();
  return {
    entity: (n, title = `t${n}`) => ({ key: String(n), title }),
    idOf: (entity) => (entity as Keyed).key,
    ids: () => store.todoFlaggedIds(),
    entities: () => store.todoFlaggedEntities(),
    map: () => store.todoFlaggedEntityMap(),
    selected: () => store.todoSelectedFlagIds(),
    dirty: () => store.todoDirtyFlagIds(),
    selectedMap: () => store.todoSelectedFlagMap(),
    patch: (...updaters) => patchState(store, ...(updaters as [])),
    config,
  };
}

describe.each([
  ['unnamed default selectId', unnamed],
  ['named default selectId', named],
  ['unnamed custom selectId', customSelectId],
  ['named custom selectId', namedCustomSelectId],
])('entity updaters (%s)', (_label, make) => {
  function seed(h: Harness, ...ns: number[]) {
    h.patch(
      addFlaggedEntities(
        ns.map((n) => h.entity(n)),
        h.config,
      ),
    );
  }

  it('appends, skips existing ids and repeats, and leaves new entities unflagged', () => {
    const h = make();
    const first = h.entity(1);
    const second = h.entity(2);
    h.patch(addFlaggedEntities([first, second, first], h.config));
    h.patch(addFlaggedEntity(second, h.config));

    expect(h.ids()).toEqual([h.idOf(first), h.idOf(second)]);
    expect(h.entities()).toEqual([first, second]);
    expect(h.selected()).toEqual([]);
    expect(h.dirty()).toEqual([]);
  });

  it('prepends in input order and skips existing ids and repeats', () => {
    const h = make();
    seed(h, 1);
    h.patch(
      prependFlaggedEntities(
        [h.entity(2), h.entity(3), h.entity(2), h.entity(1)],
        h.config,
      ),
    );
    h.patch(prependFlaggedEntity(h.entity(3), h.config));

    expect(h.ids()).toEqual([
      h.idOf(h.entity(2)),
      h.idOf(h.entity(3)),
      h.idOf(h.entity(1)),
    ]);
  });

  it('replaces in place and keeps flags, with the last repeat winning', () => {
    const h = make();
    seed(h, 1);
    h.patch(flagEntities('selected', h.idOf(h.entity(1)), h.config));
    const replaced = h.entity(1, 'replaced');
    const later = h.entity(1, 'later');
    h.patch(setFlaggedEntities([replaced, later, h.entity(2)], h.config));
    h.patch(setFlaggedEntity(h.entity(2, 'two'), h.config));

    expect(h.ids()).toEqual([h.idOf(h.entity(1)), h.idOf(h.entity(2))]);
    expect(h.map()[h.idOf(h.entity(1))]).toEqual(later);
    expect(h.selected()).toEqual([h.idOf(h.entity(1))]);
    expect(h.map()[h.idOf(h.entity(2))]).toEqual(h.entity(2, 'two'));
  });

  it('setAll replaces the collection, lets the last repeat win, and clears flags', () => {
    const h = make();
    seed(h, 1, 2);
    h.patch(flagEntities('dirty', h.idOf(h.entity(1)), h.config));
    h.patch(
      setAllFlaggedEntities(
        [h.entity(2, 'old'), h.entity(3), h.entity(2, 'new')],
        h.config,
      ),
    );

    expect(h.ids()).toEqual([h.idOf(h.entity(2)), h.idOf(h.entity(3))]);
    expect(h.map()[h.idOf(h.entity(2))]).toEqual(h.entity(2, 'new'));
    expect(h.dirty()).toEqual([]);
    expect(h.selected()).toEqual([]);
  });

  it('refreshAll keeps flags for ids that remain and drops the rest', () => {
    const h = make();
    seed(h, 1, 2);
    h.patch(
      flagEntities(
        'selected',
        [h.idOf(h.entity(1)), h.idOf(h.entity(2))],
        h.config,
      ),
    );
    h.patch(
      refreshAllFlaggedEntities(
        [h.entity(2, 'reloaded'), h.entity(2, 'last'), h.entity(3)],
        h.config,
      ),
    );

    expect(h.ids()).toEqual([h.idOf(h.entity(2)), h.idOf(h.entity(3))]);
    expect(h.map()[h.idOf(h.entity(2))]).toEqual(h.entity(2, 'last'));
    expect(h.selected()).toEqual([h.idOf(h.entity(2))]);
  });

  it('upserts by shallow merge and keeps flags', () => {
    const h = make();
    seed(h, 1);
    h.patch(flagEntities('selected', h.idOf(h.entity(1)), h.config));
    h.patch(
      upsertFlaggedEntities(
        [h.entity(1, 'merged'), { ...h.entity(2), title: 'two' }],
        h.config,
      ),
    );
    h.patch(upsertFlaggedEntity(h.entity(2, 'two-b'), h.config));

    expect(h.map()[h.idOf(h.entity(1))].title).toBe('merged');
    expect(h.selected()).toEqual([h.idOf(h.entity(1))]);
    expect(h.map()[h.idOf(h.entity(2))].title).toBe('two-b');
    expect(h.ids()).toEqual([h.idOf(h.entity(1)), h.idOf(h.entity(2))]);
  });

  it('updates matches and keeps flags, and no-ops when the id is absent', () => {
    const h = make();
    seed(h, 1, 2);
    h.patch(flagEntities('dirty', h.idOf(h.entity(1)), h.config));
    h.patch(
      updateFlaggedEntity(
        { id: h.idOf(h.entity(1)), changes: { title: 'edited' } },
        h.config,
      ),
    );
    h.patch(
      updateFlaggedEntities(
        {
          ids: [h.idOf(h.entity(2)), h.idOf(h.entity(9))],
          changes: { title: 'bulk' },
        },
        h.config,
      ),
    );
    h.patch(
      updateFlaggedEntities(
        {
          predicate: (entity) => entity.title === 'bulk',
          changes: (entity) => ({ title: `${entity.title}!` }),
        },
        h.config,
      ),
    );
    h.patch(updateAllFlaggedEntities({ title: 'all' }, h.config));
    h.patch(
      updateFlaggedEntity(
        { id: h.idOf(h.entity(9)), changes: { title: 'missing' } },
        h.config,
      ),
    );

    expect(h.entities().map((entity) => entity.title)).toEqual(['all', 'all']);
    expect(h.dirty()).toEqual([h.idOf(h.entity(1))]);
    expect(h.selectedMap()[h.idOf(h.entity(1))]).toBeUndefined();
  });

  it('shows the latest entity in the flag map after an update', () => {
    const h = make();
    seed(h, 1);
    h.patch(flagEntities('selected', h.idOf(h.entity(1)), h.config));
    h.patch(
      updateFlaggedEntity(
        { id: h.idOf(h.entity(1)), changes: { title: 'fresh' } },
        h.config,
      ),
    );

    expect(h.selectedMap()[h.idOf(h.entity(1))].title).toBe('fresh');
  });

  it('removes entities and their flags', () => {
    const h = make();
    seed(h, 1, 2, 3);
    h.patch(
      flagEntities(
        'selected',
        [h.idOf(h.entity(1)), h.idOf(h.entity(2)), h.idOf(h.entity(3))],
        h.config,
      ),
    );
    h.patch(removeFlaggedEntity(h.idOf(h.entity(2)), h.config));
    h.patch(
      removeFlaggedEntities(
        (entity) => entity.title === h.entity(3).title,
        h.config,
      ),
    );
    h.patch(removeFlaggedEntity(h.idOf(h.entity(9)), h.config));

    expect(h.ids()).toEqual([h.idOf(h.entity(1))]);
    expect(h.selected()).toEqual([h.idOf(h.entity(1))]);

    h.patch(removeAllFlaggedEntities(h.config));
    expect(h.ids()).toEqual([]);
    expect(h.selected()).toEqual([]);
    expect(h.map()).toEqual({});
  });

  it('returns {} and does not mutate state when nothing changes', () => {
    const h = make();
    const entity = h.entity(1);
    h.patch(addFlaggedEntity(entity, h.config));
    h.patch(flagEntities('selected', h.idOf(entity), h.config));
    const state = {
      ...(h.config.collection
        ? {
            [`${h.config.collection}FlaggedEntityMap`]: h.map(),
            [`${h.config.collection}FlaggedIds`]: h.ids(),
            [`${h.config.collection}SelectedFlagIds`]: h.selected(),
            [`${h.config.collection}DirtyFlagIds`]: h.dirty(),
          }
        : {
            flaggedEntityMap: h.map(),
            flaggedIds: h.ids(),
            selectedFlagIds: h.selected(),
            dirtyFlagIds: h.dirty(),
          }),
    };
    const map = h.config.collection
      ? state[`${h.config.collection}FlaggedEntityMap`]
      : state['flaggedEntityMap'];

    expect(addFlaggedEntity(entity, h.config)(state)).toEqual({});
    expect(removeFlaggedEntity(h.idOf(h.entity(9)), h.config)(state)).toEqual(
      {},
    );
    expect(
      updateFlaggedEntity(
        { id: h.idOf(h.entity(9)), changes: {} },
        h.config,
      )(state),
    ).toEqual({});
    expect(
      h.config.collection
        ? state[`${h.config.collection}FlaggedEntityMap`]
        : state['flaggedEntityMap'],
    ).toBe(map);
  });
});

describe('id changes', () => {
  it('moves the entity, keeps its position, drops its flags, and warns in dev mode', () => {
    const config = flaggedEntityConfig({
      entity: type<Keyed>(),
      flags: ['selected'],
      selectId: (entity) => entity.key,
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(config),
    );
    const store = new Store();
    patchState(
      store,
      addFlaggedEntities(
        [
          { key: 'a', title: 'A' },
          { key: 'c', title: 'C' },
        ],
        config,
      ),
      flagEntities('selected', 'a', config),
    );
    const warn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);

    patchState(
      store,
      updateFlaggedEntity({ id: 'a', changes: { key: 'b' } }, config),
    );

    expect(store.flaggedIds()).toEqual(['b', 'c']);
    expect(store.flaggedEntityMap()['b']).toEqual({ key: 'b', title: 'A' });
    expect(store.flaggedEntityMap()['a']).toBeUndefined();
    expect(store.selectedFlagIds()).toEqual([]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('throws when a move lands on an id that is already in the collection', () => {
    const config = flaggedEntityConfig({
      entity: type<Keyed>(),
      flags: ['selected'],
      selectId: (entity) => entity.key,
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(config),
    );
    const store = new Store();
    patchState(
      store,
      addFlaggedEntities(
        [
          { key: 'a', title: 'A' },
          { key: 'b', title: 'B' },
        ],
        config,
      ),
      flagEntities('selected', 'a', config),
    );

    expect(() =>
      patchState(
        store,
        updateFlaggedEntity({ id: 'a', changes: { key: 'b' } }, config),
      ),
    ).toThrow(
      '@ngrx-toolkit/core: withFlaggedEntities cannot move entity "a" to id "b": that id is already in the collection.',
    );
    expect(store.flaggedIds()).toEqual(['a', 'b']);
    expect(store.selectedFlagIds()).toEqual(['a']);
  });

  it('leaves state unchanged when an earlier updater in the same patchState precedes a duplicate move', () => {
    const config = flaggedEntityConfig({
      entity: type<Keyed>(),
      flags: ['selected', 'dirty'],
      selectId: (entity) => entity.key,
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(config),
    );
    const store = new Store();
    patchState(
      store,
      addFlaggedEntities(
        [
          { key: 'a', title: 'A' },
          { key: 'b', title: 'B' },
        ],
        config,
      ),
      flagEntities('selected', 'a', config),
    );

    expect(() =>
      patchState(
        store,
        addFlaggedEntity({ key: 'c', title: 'C' }, config),
        flagEntities('dirty', 'b', config),
        updateFlaggedEntity({ id: 'a', changes: { key: 'b' } }, config),
      ),
    ).toThrow(
      '@ngrx-toolkit/core: withFlaggedEntities cannot move entity "a" to id "b": that id is already in the collection.',
    );
    expect(store.flaggedIds()).toEqual(['a', 'b']);
    expect(store.flaggedEntityMap()['c']).toBeUndefined();
    expect(store.selectedFlagIds()).toEqual(['a']);
    expect(store.dirtyFlagIds()).toEqual([]);
  });

  it('swaps two ids in one update, and both entities lose their flags', () => {
    const config = flaggedEntityConfig({
      entity: type<Keyed>(),
      flags: ['selected'],
      selectId: (entity) => entity.key,
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(config),
    );
    const store = new Store();
    patchState(
      store,
      addFlaggedEntities(
        [
          { key: 'a', title: 'A' },
          { key: 'b', title: 'B' },
        ],
        config,
      ),
      flagEntities('selected', ['a', 'b'], config),
    );

    patchState(
      store,
      updateFlaggedEntities(
        {
          ids: ['a', 'b'],
          changes: (entity) => ({ key: entity.key === 'a' ? 'b' : 'a' }),
        },
        config,
      ),
    );

    expect(store.flaggedIds()).toEqual(['b', 'a']);
    expect(store.flaggedEntityMap()['b']).toEqual({ key: 'b', title: 'A' });
    expect(store.flaggedEntityMap()['a']).toEqual({ key: 'a', title: 'B' });
    expect(store.selectedFlagIds()).toEqual([]);
  });
});

describe('no-op signal writes', () => {
  it('does not notify when an add changes nothing', () => {
    const config = flaggedEntityConfig({
      entity: type<Item>(),
      flags: ['selected'],
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(config),
    );
    const store = new Store();
    const entity = { id: 1, title: 'a' };
    patchState(store, addFlaggedEntity(entity, config));

    let runs = 0;
    TestBed.runInInjectionContext(() => {
      effect(() => {
        store.flaggedIds();
        runs++;
      });
    });
    TestBed.flushEffects();
    expect(runs).toBe(1);

    patchState(store, addFlaggedEntity(entity, config));
    TestBed.flushEffects();
    expect(runs).toBe(1);
  });
});
