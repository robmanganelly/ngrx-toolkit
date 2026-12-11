import { Signal } from '@angular/core';
import { patchState, signalStore, type } from '@ngrx/signals';
import {
  EntityChanges,
  EntityId,
  EntityMap,
  removeEntity,
  withEntities,
} from '@ngrx/signals/entities';
import { Assert, IsEqual } from '../test-utils/types';
import { flaggedEntityConfig } from './config';
import { addFlaggedEntity, updateFlaggedEntity } from './entity-updaters';
import { flagEntities, flagOnlyEntities } from './flag-updaters';
import {
  FlaggedEntityChanges,
  FlaggedEntityConfig,
  FlaggedEntityProps,
  FlaggedEntityState,
  FlagOf,
} from './models';
import { withFlaggedEntities } from './with-flagged-entities';

type Todo = { id: number; title: string };
type Keyed = { key: string; title: string };

const unnamed = flaggedEntityConfig({
  entity: type<Todo>(),
  flags: ['selected', 'dirty'],
});
const named = flaggedEntityConfig({
  entity: type<Todo>(),
  flags: ['selected', 'dirty'],
  collection: 'todo',
});
const keyed = flaggedEntityConfig({
  entity: type<Keyed>(),
  flags: ['selected'],
  selectId: (entity) => entity.key,
});

describe('withFlaggedEntities types', () => {
  it('types the members of an unnamed collection', () => {
    const store = new (signalStore(withFlaggedEntities(unnamed)))();

    type _Flags = Assert<IsEqual<FlagOf<typeof unnamed>, 'selected' | 'dirty'>>;
    type _EntityMap = Assert<
      IsEqual<typeof store.flaggedEntityMap, Signal<EntityMap<Todo>>>
    >;
    type _Ids = Assert<IsEqual<typeof store.flaggedIds, Signal<EntityId[]>>>;
    type _Entities = Assert<
      IsEqual<typeof store.flaggedEntities, Signal<Todo[]>>
    >;
    type _FlagIds = Assert<
      IsEqual<typeof store.selectedFlagIds, Signal<EntityId[]>>
    >;
    type _FlagMap = Assert<
      IsEqual<typeof store.dirtyFlagMap, Signal<EntityMap<Todo>>>
    >;
    type _Props = Assert<
      IsEqual<
        FlaggedEntityProps<typeof unnamed>,
        {
          flaggedEntities: Signal<Todo[]>;
          selectedFlagMap: Signal<EntityMap<Todo>>;
          dirtyFlagMap: Signal<EntityMap<Todo>>;
        }
      >
    >;

    expect(store.flaggedIds()).toEqual([]);
  });

  it('types the members of a named collection', () => {
    type _State = Assert<
      IsEqual<
        FlaggedEntityState<typeof named>,
        {
          todoFlaggedEntityMap: EntityMap<Todo>;
          todoFlaggedIds: EntityId[];
          todoSelectedFlagIds: EntityId[];
          todoDirtyFlagIds: EntityId[];
        }
      >
    >;
    type _Props = Assert<
      IsEqual<
        FlaggedEntityProps<typeof named>,
        {
          todoFlaggedEntities: Signal<Todo[]>;
          todoSelectedFlagMap: Signal<EntityMap<Todo>>;
          todoDirtyFlagMap: Signal<EntityMap<Todo>>;
        }
      >
    >;

    const store = new (signalStore(withFlaggedEntities(named)))();
    expect(store.todoFlaggedIds()).toEqual([]);
  });

  it('types a config built with the FlaggedEntityConfig type', () => {
    const config: FlaggedEntityConfig<Todo, 'archived', 'item'> = {
      entity: type<Todo>(),
      flags: ['archived'],
      collection: 'item',
    };

    type _State = Assert<
      IsEqual<
        FlaggedEntityState<typeof config>,
        {
          itemFlaggedEntityMap: EntityMap<Todo>;
          itemFlaggedIds: EntityId[];
          itemArchivedFlagIds: EntityId[];
        }
      >
    >;

    const store = new (signalStore(withFlaggedEntities(config)))();
    expect(store.itemArchivedFlagIds()).toEqual([]);
  });

  it('keeps withEntities members next to a flagged collection of the same name', () => {
    const store = new (signalStore(
      withEntities({ entity: type<Todo>(), collection: 'todo' }),
      withFlaggedEntities(named),
    ))();

    type _Ids = Assert<IsEqual<typeof store.todoIds, Signal<EntityId[]>>>;
    type _FlaggedIds = Assert<
      IsEqual<typeof store.todoFlaggedIds, Signal<EntityId[]>>
    >;

    expect(store.todoIds()).toEqual([]);
  });

  it('accepts flag names that start with a lowercase letter or $', () => {
    const config = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected', '$pending', 'to$do', 'is_dirty', 'step2'],
    });

    type _Flags = Assert<
      IsEqual<
        FlagOf<typeof config>,
        'selected' | '$pending' | 'to$do' | 'is_dirty' | 'step2'
      >
    >;

    expect(config.flags).toHaveLength(5);
  });

  it('allows an id change with a custom selectId', () => {
    const updater = updateFlaggedEntity(
      { id: 'a', changes: { key: 'b' } },
      keyed,
    );

    expect(updater).toEqual(expect.any(Function));
  });

  it('types changes as EntityChanges, as in NgRx', () => {
    type Shape =
      | { id: number; kind: 'circle'; r: number }
      | { id: number; kind: 'rect'; w: number };
    const shapes = flaggedEntityConfig({
      entity: type<Shape>(),
      flags: ['selected'],
    });

    // Variant-only keys of a union entity are accepted.
    updateFlaggedEntity({ id: 1, changes: { r: 2 } }, shapes);
    // `id` compiles, as in NgRx; the update is skipped at runtime.
    updateFlaggedEntity({ id: 1, changes: { id: 2 } }, named);

    type _Changes = Assert<
      IsEqual<FlaggedEntityChanges<typeof named>, EntityChanges<Todo>>
    >;
  });

  it('rejects invalid configs and updaters', () => {
    const store = new (signalStore(
      { protectedState: false },
      withFlaggedEntities(named),
    ))();

    // Type-checked only.
    function negativeCases(): void {
      // @ts-expect-error 'archived' is not a declared flag
      flagEntities('archived', 1, named);

      // @ts-expect-error 'archived' is not a declared flag
      flagOnlyEntities('archived', [1], named);

      // @ts-expect-error the unnamed config targets other state keys
      patchState(store, addFlaggedEntity({ id: 1, title: 'a' }, unnamed));

      // @ts-expect-error stock updaters target `entityMap` and `ids`
      patchState(store, removeEntity(1));

      // @ts-expect-error the store has no index signature
      store.todoIds();

      flaggedEntityConfig({
        entity: type<Todo>(),
        // @ts-expect-error a leading uppercase letter is not a flag name
        flags: ['Selected'],
      });

      flaggedEntityConfig({
        entity: type<Todo>(),
        // @ts-expect-error a leading _ is not a flag name
        flags: ['_archived'],
      });

      flaggedEntityConfig({
        entity: type<Todo>(),
        // @ts-expect-error an empty string is not a flag name
        flags: [''],
      });

      flaggedEntityConfig({
        entity: type<Todo>(),
        // @ts-expect-error a leading digit is not a flag name
        flags: ['1st'],
      });

      flaggedEntityConfig({
        entity: type<Todo>(),
        // @ts-expect-error a space is not allowed in a flag name
        flags: ['has space'],
      });

      flaggedEntityConfig({
        entity: type<Todo>(),
        // @ts-expect-error a `-` is not allowed in a flag name
        flags: ['flag-ugly'],
      });

      flaggedEntityConfig({
        entity: type<Todo>(),
        // @ts-expect-error every name is checked, not only the first
        flags: ['selected', 'is dirty'],
      });

      // @ts-expect-error an entity without `id` needs selectId
      flaggedEntityConfig({ entity: type<Keyed>(), flags: ['selected'] });
    }

    expect(negativeCases).toEqual(expect.any(Function));
  });
});
