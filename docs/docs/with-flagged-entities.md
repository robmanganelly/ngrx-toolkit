---
title: withFlaggedEntities()
---

```typescript
import { flaggedEntityConfig, flagEntities, refreshAllFlaggedEntities, removeFlaggedEntities, setAllFlaggedEntities, toggleEntityFlag, unflagAllEntities, unflagEntities, updateFlaggedEntity, withFlaggedEntities } from '@ngrx-toolkit/core';
```

`withFlaggedEntities` adds an entity collection and a closed set of boolean flags on each entity (for example `selected` or `dirty`). The feature owns that collection. It does not call `withEntities`, and the stock `@ngrx/signals/entities` updaters do not read or write it.

Every write goes through a `patchState` updater, so removing or replacing entities updates flags in the same update. There is no effect and no separate prune step.

## Config

`flaggedEntityConfig` returns its argument. Pass that same object to the feature and, as the last argument, to every updater.

| Field        | Required | Notes                                                                                                                                           |
| ------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `entity`     | yes      | `type<Entity>()`. A type carrier; `undefined` at runtime.                                                                                       |
| `flags`      | yes      | Non-empty list of names matching `/^[a-z$][a-zA-Z0-9_$]*$/`, inferred as a string-literal union. A leading uppercase letter or `_` is rejected. |
| `collection` | no       | Prefix for every member. Omit it for unprefixed names. `''` is rejected.                                                                        |
| `selectId`   | no       | `(entity) => EntityId`. Required when the entity has no `id`. Defaults to `entity.id`.                                                          |

```typescript
export type Todo = { key: string; title: string; done: boolean };

export const todoConfig = flaggedEntityConfig({
  entity: type<Todo>(),
  flags: ['selected', 'dirty'],
  collection: 'todo',
  selectId: (todo) => todo.key,
});

export const TodoStore = signalStore({ providedIn: 'root' }, withFlaggedEntities(todoConfig));
```

In dev mode, an empty flag list, a duplicate name, a flag name outside `/^[a-z$][a-zA-Z0-9_$]*$/`, or an empty collection throws. A collection is not checked against that pattern: a leading `_` is a way to keep the collection private.

## Members

Names below use `collection: 'todo'` and flags `selected` and `dirty`. Without a collection the prefix is dropped and the next letter is lowercase (`flaggedEntityMap`, `flaggedIds`, `selectedFlagIds`).

| Member                 | Kind     | Meaning                                               |
| ---------------------- | -------- | ----------------------------------------------------- |
| `todoFlaggedEntityMap` | state    | Every entity by id                                    |
| `todoFlaggedIds`       | state    | Every id, in collection order                         |
| `todoSelectedFlagIds`  | state    | Ids with that flag. Order is not part of the contract |
| `todoDirtyFlagIds`     | state    | Ids with that flag. Order is not part of the contract |
| `todoFlaggedEntities`  | computed | `todoFlaggedIds` mapped through the entity map        |
| `todoSelectedFlagMap`  | computed | Subset of the entity map whose ids carry the flag     |
| `todoDirtyFlagMap`     | computed | Subset of the entity map whose ids carry the flag     |

`Flagged` keeps these entity members distinct from `withEntities` (`todoEntityMap`, `todoIds`), so both features can use the same collection name. `Flag` keeps flag members distinct from `withDataService` (`selectedIds`).

There is no per-flag entity array. Flagged entities in collection order:

```typescript
store
  .todoFlaggedIds()
  .filter((id) => store.todoDirtyFlagMap()[id])
  .map((id) => store.todoDirtyFlagMap()[id]);
```

Ids are `EntityId` (`string | number`). They are not narrowed to the `selectId` return type. Pass ids exactly as stored: `'1'` does not address an entity whose id is `1`. Such an id is ignored, and dev mode logs a warning.

State is public, and `protectedState` (the Signal Store default) still blocks writes from outside the store. The updaters are the supported way to change this state. A raw `patchState` on these keys can break the invariants the updaters maintain.

## Updaters

Each updater returns a `PartialStateUpdater` and takes the config last. Several can run in one `patchState`. Each sees the state produced by the previous updater. An updater that changes nothing returns `{}`.

### Entities

| Updater                                           | Entities                                                                              | Flags                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `addFlaggedEntity` / `addFlaggedEntities`         | Append. An id that already exists, or a repeat in the input, is skipped (first wins). | New entities start unflagged.                                |
| `prependFlaggedEntity` / `prependFlaggedEntities` | Insert at the start, keeping input order. Existing ids and repeats are skipped.       | New entities start unflagged.                                |
| `setFlaggedEntity` / `setFlaggedEntities`         | Add, or replace the whole entity in place. Repeats: last wins.                        | Kept on replace.                                             |
| `setAllFlaggedEntities`                           | Replace the collection. Repeats: last wins.                                           | **All flags cleared.**                                       |
| `refreshAllFlaggedEntities`                       | Replace the collection (a reload of the same dataset). Repeats: last wins.            | **Kept for ids that are still present.** Others are dropped. |
| `upsertFlaggedEntity` / `upsertFlaggedEntities`   | Add, or shallow-merge into the existing entity.                                       | Kept.                                                        |
| `updateFlaggedEntity`                             | Shallow-merge into one entity. No-op if the id is absent.                             | Kept.                                                        |
| `updateFlaggedEntities`                           | `{ ids, changes }` or `{ predicate, changes }`.                                       | Kept.                                                        |
| `updateAllFlaggedEntities`                        | Merge into every entity.                                                              | Kept.                                                        |
| `removeFlaggedEntity` / `removeFlaggedEntities`   | Remove one id, a list, or a predicate match.                                          | Removed from every flag in the same write.                   |
| `removeAllFlaggedEntities`                        | Empty the collection.                                                                 | All flags cleared.                                           |

`refreshAllFlaggedEntities` keeps every flag, including `dirty`, which a reload may have made untrue. Clear that flag in the same `patchState` when a reload should drop it:

```typescript
patchState(store, refreshAllFlaggedEntities(await api.getAll(), todoConfig), unflagAllEntities('dirty', todoConfig));
```

Updating is not a way to change an id.

- With the default `selectId`, `changes` cannot contain `id`.
- With a custom `selectId`, each updated entity moves when `selectId(updated)` differs from its current id. It keeps its position in `flaggedIds` and loses its flags. Dev mode logs a warning for each move.
- The updater then checks the ids that would result from every move in that call. If any id is repeated, it throws `@ngrx-toolkit/core: withFlaggedEntities cannot move entity "<old>" to id "<new>": that id is already in the collection.` This runs in production as well as dev mode. A throw cancels the whole `patchState`, including earlier updaters in the same call.
- A swap of two ids in one `updateFlaggedEntities` call is allowed, because the ids are still unique afterwards. Both entities lose their flags.

### Flags

`target` is an id, an array of ids, or `(entity) => boolean`. Predicates see the entities in the current collection. Ids that are not in the collection are ignored. Newly flagged ids are appended. Cleared ids are filtered out. Callers should not depend on flag-id order.

| Updater                                  | Behavior                                       |
| ---------------------------------------- | ---------------------------------------------- |
| `flagEntities(flag, target, config)`     | Set the flag. Already-flagged ids are skipped. |
| `unflagEntities(flag, target, config)`   | Clear the flag. Unflagged ids are skipped.     |
| `toggleEntityFlag(flag, target, config)` | Flip the flag. A repeated id flips once.       |
| `flagAllEntities(flag, config)`          | Set the flag on every entity.                  |
| `unflagAllEntities(flag, config)`        | Clear that flag. Other flags stay.             |
| `clearAllFlags(config)`                  | Clear every flag. Entities stay.               |

`addFlaggedEntity` followed by `flagEntities` in one `patchState` sees the entity that was just added.

## Example

```typescript
export const TodoStore = signalStore(
  { providedIn: 'root' },
  withFlaggedEntities(todoConfig),
  withMethods((store, api = inject(TodoApi)) => ({
    async load() {
      patchState(store, setAllFlaggedEntities(await api.getAll(), todoConfig));
    },
    async reload() {
      patchState(store, refreshAllFlaggedEntities(await api.getAll(), todoConfig), unflagAllEntities('dirty', todoConfig));
    },
    rename(key: string, title: string) {
      patchState(store, updateFlaggedEntity({ id: key, changes: { title } }, todoConfig), flagEntities('dirty', key, todoConfig));
    },
    toggleSelected(key: string) {
      patchState(store, toggleEntityFlag('selected', key, todoConfig));
    },
    selectDone() {
      patchState(
        store,
        flagEntities('selected', (todo) => todo.done, todoConfig),
      );
    },
    async saveDirty() {
      const ids = store.todoDirtyFlagIds();
      const map = store.todoDirtyFlagMap();
      await api.save(ids.map((id) => map[id]));
      patchState(store, unflagEntities('dirty', ids, todoConfig));
    },
    removeSelected() {
      patchState(store, removeFlaggedEntities(store.todoSelectedFlagIds(), todoConfig));
    },
  })),
);
```

```html
@for (todo of store.todoFlaggedEntities(); track todo.key) {
<li [class.selected]="store.todoSelectedFlagMap()[todo.key]" (click)="store.toggleSelected(todo.key)">{{ todo.title }}</li>
}
```

## Not in v1

Store methods that wrap the updaters, adding flags after setup, narrowing ids to the `selectId` return type, interop with `withEntityResources` or `withDataService`, and moving flags onto a new id.
