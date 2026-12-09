import { Signal } from '@angular/core';
import { patchState, signalStore, type } from '@ngrx/signals';
import { EntityId, EntityMap, removeEntity } from '@ngrx/signals/entities';
import { Assert, IsEqual } from '../test-utils/types';
import { flaggedEntityConfig } from './config';
import { addFlaggedEntity, updateFlaggedEntity } from './entity-updaters';
import { flagEntities } from './flag-updaters';
import { FlagOf, FlaggedEntityProps, FlaggedEntityState } from './models';
import { withFlaggedEntities } from './with-flagged-entities';

describe('withFlaggedEntities types', () => {
  it('types unnamed and named members', () => {
    type Todo = { id: number; title: string };
    const unnamed = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected', 'dirty'],
    });
    const named = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected', 'dirty'],
      collection: 'todo',
    });
    const UnnamedStore = signalStore(withFlaggedEntities(unnamed));
    const NamedStore = signalStore(withFlaggedEntities(named));
    const unnamedStore = new UnnamedStore();
    const namedStore = new NamedStore();

    type _Flag = Assert<IsEqual<FlagOf<typeof unnamed>, 'selected' | 'dirty'>>;
    type _UnnamedIds = Assert<
      IsEqual<typeof unnamedStore.flaggedIds, Signal<EntityId[]>>
    >;
    type _UnnamedMap = Assert<
      IsEqual<typeof unnamedStore.flaggedEntityMap, Signal<EntityMap<Todo>>>
    >;
    type _UnnamedEntities = Assert<
      IsEqual<typeof unnamedStore.flaggedEntities, Signal<Todo[]>>
    >;
    type _UnnamedSelected = Assert<
      IsEqual<typeof unnamedStore.selectedFlagIds, Signal<EntityId[]>>
    >;
    type _UnnamedSelectedMap = Assert<
      IsEqual<typeof unnamedStore.selectedFlagMap, Signal<EntityMap<Todo>>>
    >;
    type _NamedIds = Assert<
      IsEqual<typeof namedStore.todoFlaggedIds, Signal<EntityId[]>>
    >;
    type _NamedEntities = Assert<
      IsEqual<typeof namedStore.todoFlaggedEntities, Signal<Todo[]>>
    >;
    type _NamedDirty = Assert<
      IsEqual<typeof namedStore.todoDirtyFlagIds, Signal<EntityId[]>>
    >;
    type _NamedDirtyMap = Assert<
      IsEqual<typeof namedStore.todoDirtyFlagMap, Signal<EntityMap<Todo>>>
    >;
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

    expect(unnamedStore.flaggedIds()).toEqual([]);
    expect(namedStore.todoFlaggedIds()).toEqual([]);
  });

  it('rejects an undeclared flag, another collection, id changes, a missing selectId, and stock removeEntity', () => {
    type Todo = { id: number; title: string };
    type Keyed = { key: string };
    const todos = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected'],
      collection: 'todo',
    });
    const users = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected'],
      collection: 'user',
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(todos),
    );
    const store = new Store();

    // Type-checked only. Calling these would use the wrong collection at runtime.
    function negativeTypes(): void {
      // @ts-expect-error 'bogus' is not a declared flag
      flagEntities('bogus', 1, todos);

      // @ts-expect-error user config is a different collection
      patchState(store, addFlaggedEntity({ id: 1, title: 'a' }, users));

      // @ts-expect-error default selectId cannot change id
      updateFlaggedEntity({ id: 1, changes: { id: 2 } }, todos);

      // @ts-expect-error entity has no id and selectId is missing
      flaggedEntityConfig({
        entity: type<Keyed>(),
        flags: ['selected'],
      });

      // @ts-expect-error stock removeEntity does not target flagged state keys
      patchState(store, removeEntity(1));
    }

    expect(negativeTypes).toEqual(expect.any(Function));
    expect(store.todoFlaggedIds()).toEqual([]);
  });

  it('rejects a leading uppercase or leading underscore flag name', () => {
    function rejectFlagNames(): void {
      // @ts-expect-error leading uppercase is not a flag name
      flaggedEntityConfig({
        entity: type<{ id: number }>(),
        flags: ['Selected'],
      });

      // @ts-expect-error leading underscore is not a flag name
      flaggedEntityConfig({
        entity: type<{ id: number }>(),
        flags: ['_archived'],
      });
    }

    expect(rejectFlagNames).toEqual(expect.any(Function));
  });
});
