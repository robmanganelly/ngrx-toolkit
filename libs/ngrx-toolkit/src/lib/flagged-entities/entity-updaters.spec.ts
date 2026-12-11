import { Signal } from '@angular/core';
import { getState, patchState, signalStore, type } from '@ngrx/signals';
import { EntityId, EntityMap, SelectEntityId } from '@ngrx/signals/entities';
import * as devMode from '../immutable-state/is-dev-mode';
import { capitalize } from '../with-data-service';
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
import { flagEntities, unflagEntities } from './flag-updaters';
import { withFlaggedEntities } from './with-flagged-entities';

type Item = { id: number; title: string };
type Keyed = { key: string; title: string };
type TestEntity = { title: string; id?: number; key?: string };
type TestConfig = {
  entity: TestEntity;
  flags: readonly ['selected', 'dirty'];
  collection?: string;
  selectId?: SelectEntityId<never>;
};

const variants: [string, TestConfig, (n: number) => EntityId][] = [
  [
    'unnamed, default selectId',
    flaggedEntityConfig({ entity: type<Item>(), flags: ['selected', 'dirty'] }),
    (n) => n,
  ],
  [
    'named, default selectId',
    flaggedEntityConfig({
      entity: type<Item>(),
      flags: ['selected', 'dirty'],
      collection: 'todo',
    }),
    (n) => n,
  ],
  [
    'unnamed, custom selectId',
    flaggedEntityConfig({
      entity: type<Keyed>(),
      flags: ['selected', 'dirty'],
      selectId: (entity) => entity.key,
    }),
    (n) => `k${n}`,
  ],
  [
    'named, custom selectId',
    flaggedEntityConfig({
      entity: type<Keyed>(),
      flags: ['selected', 'dirty'],
      collection: 'todo',
      selectId: (entity) => entity.key,
    }),
    (n) => `k${n}`,
  ],
];

describe.each(variants)('entity updaters (%s)', (_, config, idOf) => {
  const key = (name: string) =>
    config.collection === undefined
      ? name
      : `${config.collection}${capitalize(name)}`;
  const entity = (n: number, title = `t${n}`): TestEntity =>
    config.selectId ? { key: idOf(n) as string, title } : { id: n, title };

  function setup(...seed: number[]) {
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(config),
    );
    const store = new Store();
    patchState(
      store,
      addFlaggedEntities(
        seed.map((n) => entity(n)),
        config,
      ),
    );
    const state = () => getState(store) as Record<string, unknown>;
    const signals = store as unknown as Record<string, Signal<unknown>>;
    return {
      store,
      state,
      ids: () => state()[key('flaggedIds')] as EntityId[],
      entityMap: () =>
        state()[key('flaggedEntityMap')] as EntityMap<TestEntity>,
      entities: () => signals[key('flaggedEntities')]() as TestEntity[],
      selectedIds: () => state()[key('selectedFlagIds')] as EntityId[],
      dirtyIds: () => state()[key('dirtyFlagIds')] as EntityId[],
      selectedMap: () =>
        signals[key('selectedFlagMap')]() as EntityMap<TestEntity>,
    };
  }

  describe('add and prepend', () => {
    it('appends, skips existing ids and repeats, and starts unflagged', () => {
      const { store, ids, entities, selectedIds } = setup(1);
      const first = entity(2);

      patchState(
        store,
        addFlaggedEntities([first, entity(3), entity(2, 'repeat')], config),
        addFlaggedEntity(entity(1, 'existing'), config),
      );

      expect(ids()).toEqual([idOf(1), idOf(2), idOf(3)]);
      expect(entities()[1]).toBe(first);
      expect(entities()[0].title).toBe('t1');
      expect(selectedIds()).toEqual([]);
    });

    it('prepends in input order and skips existing ids and repeats', () => {
      const { store, ids } = setup(1);

      patchState(
        store,
        prependFlaggedEntities(
          [entity(2), entity(3), entity(2), entity(1)],
          config,
        ),
        prependFlaggedEntity(entity(4), config),
        prependFlaggedEntity(entity(3), config),
      );

      expect(ids()).toEqual([idOf(4), idOf(2), idOf(3), idOf(1)]);
    });
  });

  describe('set and upsert', () => {
    it('replaces in place, keeps flags, and lets the last repeat win', () => {
      const { store, ids, entityMap, selectedIds } = setup(1, 2);
      patchState(store, flagEntities('selected', idOf(1), config));
      const last = entity(1, 'last');

      patchState(
        store,
        setFlaggedEntities([entity(1, 'first'), last, entity(3)], config),
        setFlaggedEntity(entity(4), config),
      );

      expect(ids()).toEqual([idOf(1), idOf(2), idOf(3), idOf(4)]);
      expect(entityMap()[idOf(1)]).toBe(last);
      expect(selectedIds()).toEqual([idOf(1)]);
    });

    it('shallow-merges, keeps flags, and appends new entities', () => {
      const { store, ids, entityMap, selectedIds } = setup(1);
      patchState(store, flagEntities('selected', idOf(1), config));

      patchState(
        store,
        upsertFlaggedEntities([{ ...entity(1), title: 'merged' }], config),
        upsertFlaggedEntity(entity(2), config),
      );

      expect(entityMap()[idOf(1)]).toEqual(entity(1, 'merged'));
      expect(ids()).toEqual([idOf(1), idOf(2)]);
      expect(selectedIds()).toEqual([idOf(1)]);
    });
  });

  describe('setAll and refreshAll', () => {
    it('setAll replaces the collection and clears every flag', () => {
      const { store, ids, entityMap, selectedIds, dirtyIds } = setup(1, 2);
      patchState(
        store,
        flagEntities('selected', idOf(2), config),
        flagEntities('dirty', idOf(1), config),
      );

      patchState(
        store,
        setAllFlaggedEntities(
          [entity(2, 'old'), entity(3), entity(2, 'new')],
          config,
        ),
      );

      expect(ids()).toEqual([idOf(2), idOf(3)]);
      expect(entityMap()[idOf(2)].title).toBe('new');
      expect(selectedIds()).toEqual([]);
      expect(dirtyIds()).toEqual([]);
    });

    it('refreshAll keeps flags for ids that remain and drops the rest', () => {
      const { store, ids, entityMap, selectedIds, dirtyIds } = setup(1, 2);
      patchState(
        store,
        flagEntities('selected', [idOf(1), idOf(2)], config),
        flagEntities('dirty', idOf(1), config),
      );

      patchState(
        store,
        refreshAllFlaggedEntities([entity(2, 'reloaded'), entity(3)], config),
      );

      expect(ids()).toEqual([idOf(2), idOf(3)]);
      expect(entityMap()[idOf(2)].title).toBe('reloaded');
      expect(selectedIds()).toEqual([idOf(2)]);
      expect(dirtyIds()).toEqual([]);
    });
  });

  describe('update', () => {
    it('updates by id, ids, predicate, and all, and keeps flags', () => {
      const { store, entities, dirtyIds } = setup(1, 2, 3);
      patchState(store, flagEntities('dirty', idOf(1), config));

      patchState(
        store,
        updateFlaggedEntity({ id: idOf(1), changes: { title: 'a' } }, config),
        updateFlaggedEntities(
          { ids: [idOf(2), idOf(9)], changes: { title: 'b' } },
          config,
        ),
        updateFlaggedEntities(
          {
            predicate: (todo) => todo.title === 't3',
            changes: (todo) => ({ title: `${todo.title}!` }),
          },
          config,
        ),
      );

      expect(entities().map((todo) => todo.title)).toEqual(['a', 'b', 't3!']);

      patchState(store, updateAllFlaggedEntities({ title: 'all' }, config));

      expect(entities().map((todo) => todo.title)).toEqual([
        'all',
        'all',
        'all',
      ]);
      expect(dirtyIds()).toEqual([idOf(1)]);
    });

    it('treats nullish changes as no changes, without throwing', () => {
      const { store } = setup(1, 2);
      const before: Record<string, unknown> = getState(store);

      expect(() =>
        patchState(
          store,
          updateFlaggedEntity(
            { id: idOf(1), changes: undefined as never },
            config,
          ),
          updateFlaggedEntities(
            { ids: [idOf(1), idOf(2)], changes: (() => null) as never },
            config,
          ),
          updateAllFlaggedEntities((() => undefined) as never, config),
        ),
      ).not.toThrow();

      const after: Record<string, unknown> = getState(store);
      for (const key of Object.keys(before)) {
        expect(after[key]).toBe(before[key]);
      }
    });

    it('applies changes once for a repeated id', () => {
      const { store, entityMap } = setup(1);

      patchState(
        store,
        updateFlaggedEntities(
          {
            ids: [idOf(1), idOf(1)],
            changes: (todo) => ({ title: `${todo.title}!` }),
          },
          config,
        ),
      );

      expect(entityMap()[idOf(1)].title).toBe('t1!');
    });

    it('shows the updated entity in the flag map', () => {
      const { store, selectedMap } = setup(1);
      patchState(store, flagEntities('selected', idOf(1), config));

      patchState(
        store,
        updateFlaggedEntity(
          { id: idOf(1), changes: { title: 'fresh' } },
          config,
        ),
      );

      expect(selectedMap()[idOf(1)].title).toBe('fresh');
    });
  });

  describe('remove', () => {
    it('removes by id, ids, and predicate, and clears their flags', () => {
      const { store, ids, entityMap, selectedIds, dirtyIds } = setup(
        1,
        2,
        3,
        4,
      );
      patchState(
        store,
        flagEntities('selected', [idOf(1), idOf(2), idOf(3)], config),
        flagEntities('dirty', idOf(4), config),
      );

      patchState(
        store,
        removeFlaggedEntity(idOf(2), config),
        removeFlaggedEntities([idOf(3), idOf(9)], config),
        removeFlaggedEntities((todo) => todo.title === 't4', config),
      );

      expect(ids()).toEqual([idOf(1)]);
      expect(Object.keys(entityMap())).toEqual([String(idOf(1))]);
      expect(selectedIds()).toEqual([idOf(1)]);
      expect(dirtyIds()).toEqual([]);
    });

    it('removes every entity and every flag', () => {
      const { store, ids, entityMap, selectedIds } = setup(1, 2);
      patchState(store, flagEntities('selected', idOf(1), config));

      patchState(store, removeAllFlaggedEntities(config));

      expect(ids()).toEqual([]);
      expect(entityMap()).toEqual({});
      expect(selectedIds()).toEqual([]);
    });
  });

  describe('writes', () => {
    it('returns {} when nothing changes', () => {
      const { store, state, entityMap } = setup(1, 2);
      patchState(store, flagEntities('selected', idOf(1), config));
      const existing = entityMap()[idOf(1)];
      const current = state();

      for (const updater of [
        addFlaggedEntity(entity(1, 'ignored'), config),
        prependFlaggedEntities([entity(2)], config),
        setFlaggedEntity(existing, config),
        upsertFlaggedEntity({ ...existing }, config),
        refreshAllFlaggedEntities([existing, entityMap()[idOf(2)]], config),
        updateFlaggedEntity({ id: idOf(1), changes: { title: 't1' } }, config),
        updateFlaggedEntity({ id: idOf(9), changes: { title: 'x' } }, config),
        updateAllFlaggedEntities((todo) => ({ title: todo.title }), config),
        removeFlaggedEntity(idOf(9), config),
        removeFlaggedEntities(() => false, config),
      ]) {
        expect(updater(current as never)).toEqual({});
      }
      expect(
        removeAllFlaggedEntities(config)(setup().state() as never),
      ).toEqual({});
    });

    it('returns only the slices that change', () => {
      const { store, state, entityMap } = setup(1, 2);
      patchState(
        store,
        flagEntities('selected', idOf(1), config),
        flagEntities('dirty', idOf(2), config),
      );
      const current = state() as never;

      expect(
        Object.keys(
          updateFlaggedEntity(
            { id: idOf(1), changes: { title: 'x' } },
            config,
          )(current),
        ),
      ).toEqual([key('flaggedEntityMap')]);
      expect(
        Object.keys(removeFlaggedEntity(idOf(1), config)(current)).sort(),
      ).toEqual(
        [
          key('flaggedEntityMap'),
          key('flaggedIds'),
          key('selectedFlagIds'),
        ].sort(),
      );
      expect(
        Object.keys(
          setAllFlaggedEntities(
            [entityMap()[idOf(1)], entityMap()[idOf(2)]],
            config,
          )(current),
        ).sort(),
      ).toEqual([key('dirtyFlagIds'), key('selectedFlagIds')].sort());
    });

    it('does not mutate the previous state', () => {
      const { store, state } = setup(1, 2);
      patchState(store, flagEntities('selected', [idOf(1), idOf(2)], config));
      const before = state();
      const snapshot = structuredClone(before);

      patchState(
        store,
        addFlaggedEntity(entity(3), config),
        updateFlaggedEntity({ id: idOf(1), changes: { title: 'x' } }, config),
        removeFlaggedEntity(idOf(2), config),
        refreshAllFlaggedEntities([entity(1), entity(4)], config),
      );

      expect(before).toEqual(snapshot);
    });
  });
});

describe('entity ids', () => {
  const config = flaggedEntityConfig({
    entity: type<Item>(),
    flags: ['selected'],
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
        [
          { id: 1, title: 'a' },
          { id: 2, title: 'b' },
        ],
        config,
      ),
    );
    return store;
  }

  afterEach(() => jest.restoreAllMocks());

  it('ignores an id that matches only after string conversion, and warns in dev mode', () => {
    const warn = jest
      .spyOn(console, 'warn')
      .mockImplementation(() => undefined);
    const store = setup();

    patchState(
      store,
      flagEntities('selected', ['1', 2], config),
      removeFlaggedEntity('2', config),
      updateFlaggedEntity({ id: '1', changes: { title: 'x' } }, config),
    );

    expect(store.flaggedIds()).toEqual([1, 2]);
    expect(store.flaggedEntityMap()[1].title).toBe('a');
    expect(store.selectedFlagIds()).toEqual([2]);
    expect(warn).toHaveBeenCalledTimes(3);
    expect(warn).toHaveBeenCalledWith(
      '@ngrx-toolkit/core: withFlaggedEntities ignored id "1" (string): the entity\'s id is "1" (number). Pass ids exactly as stored.',
    );
  });

  it('ignores it without a warning in production mode', () => {
    jest.spyOn(devMode, 'isDevMode').mockReturnValue(false);
    const warn = jest.spyOn(console, 'warn');
    const store = setup();

    patchState(store, removeFlaggedEntity('1', config));

    expect(store.flaggedIds()).toEqual([1, 2]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('treats null and undefined targets from untyped code as no ids', () => {
    const store = setup();
    patchState(store, flagEntities('selected', 1, config));
    const state = getState(store);

    for (const target of [null, undefined, [null, undefined]] as never[]) {
      expect(flagEntities('selected', target, config)(state)).toEqual({});
      expect(unflagEntities('selected', target, config)(state)).toEqual({});
      expect(removeFlaggedEntities(target, config)(state)).toEqual({});
      expect(
        updateFlaggedEntities(
          { ids: target, changes: { title: 'x' } },
          config,
        )(state),
      ).toEqual({});
    }
    expect(removeFlaggedEntity(undefined as never, config)(state)).toEqual({});
  });

  it('treats ids named after Object.prototype members as ordinary ids', () => {
    const keyed = flaggedEntityConfig({
      entity: type<Keyed>(),
      flags: ['selected'],
      selectId: (entity) => entity.key,
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(keyed),
    );
    const store = new Store();

    patchState(
      store,
      flagEntities('selected', 'constructor', keyed),
      setFlaggedEntity({ key: 'constructor', title: 'a' }, keyed),
      upsertFlaggedEntity({ key: 'toString', title: 'b' }, keyed),
    );

    expect(store.flaggedIds()).toEqual(['constructor', 'toString']);
    expect(store.selectedFlagIds()).toEqual([]);
  });
});

describe('id changes', () => {
  const config = flaggedEntityConfig({
    entity: type<Keyed>(),
    flags: ['selected', 'dirty'],
    selectId: (entity) => entity.key,
  });

  function setup(...keys: string[]) {
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(config),
    );
    const store = new Store();
    patchState(
      store,
      addFlaggedEntities(
        keys.map((key) => ({ key, title: key.toUpperCase() })),
        config,
      ),
      flagEntities('selected', keys, config),
    );
    return store;
  }

  let error: jest.SpyInstance;
  beforeEach(() => {
    error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('skips an update that would change the id, and logs an error', () => {
    const store = setup('a', 'c');
    const before: Record<string, unknown> = getState(store);

    patchState(
      store,
      updateFlaggedEntity({ id: 'a', changes: { key: 'b' } }, config),
    );

    const after: Record<string, unknown> = getState(store);
    for (const key of Object.keys(before)) {
      expect(after[key]).toBe(before[key]);
    }
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('skips and logs an error in production mode too', () => {
    jest.spyOn(devMode, 'isDevMode').mockReturnValue(false);
    const store = setup('a');

    patchState(
      store,
      updateFlaggedEntity({ id: 'a', changes: { key: 'b' } }, config),
    );

    expect(store.flaggedIds()).toEqual(['a']);
    expect(store.flaggedEntityMap()).toEqual({ a: { key: 'a', title: 'A' } });
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('still updates the other entities in the same call, and keeps flags', () => {
    const store = setup('a', 'b');

    patchState(
      store,
      updateFlaggedEntities(
        {
          ids: ['a', 'b'],
          changes: (entity) =>
            entity.key === 'a' ? { key: 'x' } : { title: 'B2' },
        },
        config,
      ),
    );

    expect(store.flaggedIds()).toEqual(['a', 'b']);
    expect(store.flaggedEntityMap()).toEqual({
      a: { key: 'a', title: 'A' },
      b: { key: 'b', title: 'B2' },
    });
    expect(store.selectedFlagIds()).toEqual(['a', 'b']);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('skips updates that would make ids collide, without throwing', () => {
    const store = setup('a', 'b');

    expect(() =>
      patchState(store, updateAllFlaggedEntities({ key: 'c' }, config)),
    ).not.toThrow();
    expect(store.flaggedIds()).toEqual(['a', 'b']);
    expect(error).toHaveBeenCalledTimes(2);
  });

  it('skips an id in untyped changes with the default selectId', () => {
    const itemConfig = flaggedEntityConfig({
      entity: type<Item>(),
      flags: ['selected'],
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(itemConfig),
    );
    const store = new Store();
    patchState(store, addFlaggedEntity({ id: 1, title: 'a' }, itemConfig));

    patchState(
      store,
      updateFlaggedEntity(
        { id: 1, changes: { id: 2, title: 'b' } as never },
        itemConfig,
      ),
    );

    expect(store.flaggedIds()).toEqual([1]);
    expect(store.flaggedEntityMap()).toEqual({ 1: { id: 1, title: 'a' } });
    expect(error).toHaveBeenCalledTimes(1);
  });
});
