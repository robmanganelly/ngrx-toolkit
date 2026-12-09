# withFlaggedEntities — design

Status: design complete, ready to implement. The exported `withFlaggedEntities` is still a no-op scaffold.

## Summary

`withFlaggedEntities` is a Signal Store feature that owns an entity collection plus a closed set of boolean flags per entity (for example `selected`, `dirty`). It is self-contained: it does not use `withEntities` from `@ngrx/signals/entities`, and it ships its own entity and flag updaters. Every write to the collection goes through code that also maintains the flags, so removing or replacing entities updates flags in the same `patchState`, with no effects, pruning or read-time filtering.

Trade-off: stock `@ngrx/signals/entities` updaters cannot be used on this collection, and features that expect `EntityState` (`withEntityResources`, `withDataService`) do not compose with it.

## Consumer view

```ts
import { inject } from '@angular/core';
import { patchState, signalStore, type, withMethods } from '@ngrx/signals';
import { flaggedEntityConfig, flagEntities, refreshAllFlaggedEntities, removeFlaggedEntities, setAllFlaggedEntities, toggleEntityFlag, unflagEntities, updateFlaggedEntity, withFlaggedEntities } from '@ngrx-toolkit/core';

export type Todo = { key: string; title: string; done: boolean };

export const todoConfig = flaggedEntityConfig({
  entity: type<Todo>(),
  flags: ['selected', 'dirty'],
  collection: 'todo', // optional
  selectId: (todo) => todo.key, // optional, defaults to entity.id
});

export const TodoStore = signalStore(
  { providedIn: 'root' },
  withFlaggedEntities(todoConfig),
  withMethods((store, api = inject(TodoApi)) => ({
    async load() {
      patchState(store, setAllFlaggedEntities(await api.getAll(), todoConfig));
    },
    async reload() {
      patchState(store, refreshAllFlaggedEntities(await api.getAll(), todoConfig));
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
        flagEntities('selected', (t) => t.done, todoConfig),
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

## Config

```ts
export function flaggedEntityConfig<Config extends FlaggedEntityConfig<any, any, any>>(config: Config): Config;
```

Like NgRx's `entityConfig`, it returns its argument unchanged and exists to carry the types. The same object goes to the feature and, as the last argument, to every updater.

| Field        | Required | Type                         | Notes                                                                 |
| ------------ | -------- | ---------------------------- | --------------------------------------------------------------------- |
| `entity`     | yes      | `E` (pass `type<E>()`)       | Type carrier; `undefined` at runtime.                                 |
| `flags`      | yes      | `readonly [F, ...F[]]`       | Const type parameter. Non-empty, closed list of camelCase names.      |
| `collection` | no       | `C extends string`           | Prefix for every member. Omitted means unprefixed. `''` is not valid. |
| `selectId`   | no       | `SelectEntityId<NoInfer<E>>` | Required at the type level when `E` has no `id: EntityId`.            |

Overloads cover the four combinations of `collection` / `selectId` present or absent, so `C` stays a literal and a missing `selectId` is a compile error for entities without `id`.

Dev-mode checks in `flaggedEntityConfig` (and again in `withFlaggedEntities`, for configs built by hand): `flags` is non-empty, has no duplicates, and each name is a valid identifier; `collection`, if given, is non-empty. Violations throw.

## Members

Shown for `collection: 'todo'` and flags `selected`, `dirty`. Without a collection the prefix is dropped and the next letter is lowercase (`flaggedEntityMap`, `flaggedIds`, `flaggedEntities`, `selectedFlagIds`, `selectedFlagMap`). Any member ending in `Map` is a record.

| Member                 | Kind     | Type                      | Meaning                                 |
| ---------------------- | -------- | ------------------------- | --------------------------------------- |
| `todoFlaggedEntityMap` | state    | `EntityMap<Todo>`         | Every entity by id                      |
| `todoFlaggedIds`       | state    | `EntityId[]`              | Every id, in collection order           |
| `todoSelectedFlagIds`  | state    | `EntityId[]`              | Ids with the flag; order unspecified    |
| `todoDirtyFlagIds`     | state    | `EntityId[]`              | Ids with the flag; order unspecified    |
| `todoFlaggedEntities`  | computed | `Signal<Todo[]>`          | `flaggedIds.map((id) => entityMap[id])` |
| `todoSelectedFlagMap`  | computed | `Signal<EntityMap<Todo>>` | Subset of the entity map with the flag  |
| `todoDirtyFlagMap`     | computed | `Signal<EntityMap<Todo>>` | Subset of the entity map with the flag  |

Naming rules:

- Entity members carry `Flagged`, so they never collide with `withEntities` members (`todoEntityMap`, `todoIds`, `todoEntities`). A store may hold both features on the same collection name.
- Flag members carry `Flag`, so they never collide with `withDataService` (`selectedIds`, `selectedEntities`).
- Collection first, then flag, then kind: `todo` + `Selected` + `FlagIds`.
- Calling `withFlaggedEntities` twice with the same collection (or twice unnamed) is a user error. NgRx's dev-mode override warning reports it.

State is public, as in `withEntities`. `protectedState` (on by default) blocks writes from outside the store. Inside the store, a raw `patchState` on these keys can break the invariants below; the updaters are the supported way to write. The state shape is public API.

There is no per-flag entity list. Flagged entities in collection order: `todoFlaggedIds().filter((id) => todoDirtyFlagMap()[id])`. Ids are arrays, not `Set`s; callers build a `Set` for set logic.

Ids are typed `EntityId` (`string | number`) everywhere, as in NgRx. They are not narrowed to the `selectId` return type. Ids passed to updaters must match the stored ids exactly (`===`), as in NgRx. An id that reaches an entity only after string conversion (`'1'` when the stored id is `1`) is ignored like an absent id, and dev mode logs a warning. Converting external ids, such as route params, is the caller's job.

## Invariants

Every updater preserves these:

1. `flaggedIds` and the keys of `flaggedEntityMap` are the same set, with no duplicate ids.
2. Every `{flag}FlagIds` is a subset of `flaggedIds`, with no duplicates.
3. An updater that changes nothing returns `{}`, so no slice signal is written. An updater returns only the slices it changed.
4. Updaters never mutate the incoming state; they copy what they change.

## Updaters

Every updater is a standalone function returning `PartialStateUpdater<FlaggedEntityState<Config>>`, applied with `patchState`, with the config last. Several can run in one `patchState`; each sees the state produced by the previous one. Below, `E` is the entity type, `Id` is `EntityId`, `F` is `FlagOf<Config>`, and `Changes` is NgRx's `EntityChanges<E>` (`Partial<E> | ((entity: E) => Partial<E>)`).

### Entity updaters

| Updater                     | Arguments                                                                       | Entities                                                                       | Flags                                           |
| --------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------- |
| `addFlaggedEntity`          | `(entity: E, config)`                                                           | Append. No-op if the id exists.                                                | New entity starts unflagged.                    |
| `addFlaggedEntities`        | `(entities: E[], config)`                                                       | Append each. Existing ids, and repeats within the input, skipped (first wins). | New entities start unflagged.                   |
| `prependFlaggedEntity`      | `(entity: E, config)`                                                           | Insert at the start. No-op if the id exists.                                   | New entity starts unflagged.                    |
| `prependFlaggedEntities`    | `(entities: E[], config)`                                                       | Insert at the start, keeping input order. Existing ids and repeats skipped.    | New entities start unflagged.                   |
| `setFlaggedEntity`          | `(entity: E, config)`                                                           | Add, or replace whole in place.                                                | Kept on replace.                                |
| `setFlaggedEntities`        | `(entities: E[], config)`                                                       | Add or replace each. Repeats within the input: last wins.                      | Kept on replace.                                |
| `setAllFlaggedEntities`     | `(entities: E[], config)`                                                       | Replace the collection (new dataset). Repeats: last wins.                      | **All flags cleared.**                          |
| `refreshAllFlaggedEntities` | `(entities: E[], config)`                                                       | Replace the collection (same dataset, reloaded).                               | **Kept for ids still present**; others dropped. |
| `upsertFlaggedEntity`       | `(entity: E, config)`                                                           | Add, or shallow-merge into the existing entity.                                | Kept.                                           |
| `upsertFlaggedEntities`     | `(entities: E[], config)`                                                       | Add or merge each.                                                             | Kept.                                           |
| `updateFlaggedEntity`       | `({ id: Id; changes: Changes }, config)`                                        | Shallow-merge into one entity. No-op if the id is absent.                      | Kept.                                           |
| `updateFlaggedEntities`     | `({ ids: Id[]; changes } \| { predicate: (e: E) => boolean; changes }, config)` | Merge into matches.                                                            | Kept.                                           |
| `updateAllFlaggedEntities`  | `(changes: Changes, config)`                                                    | Merge into every entity.                                                       | Kept.                                           |
| `removeFlaggedEntity`       | `(id: Id, config)`                                                              | Remove one. No-op if absent.                                                   | Removed from every flag in the same write.      |
| `removeFlaggedEntities`     | `(ids: Id[] \| ((e: E) => boolean), config)`                                    | Remove matches.                                                                | Removed from every flag in the same write.      |
| `removeAllFlaggedEntities`  | `(config)`                                                                      | Empty the collection.                                                          | All flags cleared.                              |

`refreshAllFlaggedEntities` keeps every flag, including ones like `dirty` that a reload may make untrue. Docs show clearing such a flag in the same `patchState`.

**Id changes in updates.** Updating is not a way to change an id.

- With the default `selectId` (`entity.id`), `changes` cannot contain `id` at the type level (`Partial<Omit<E, 'id'>>`).
- With a custom `selectId` the key cannot be expressed in the type. At runtime, if `selectId(updated)` differs from the old id, the entity is moved to the new id (keeping its position in `flaggedIds`) and its flags are dropped. In dev mode this also logs a warning.

### Flag updaters

`Target` is `Id | Id[] | ((entity: E) => boolean)`. Predicates run against the entities in the accumulated state.

| Updater             | Arguments                   | Behavior                                                                                                                                                                   |
| ------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flagEntities`      | `(flag: F, target, config)` | Set the flag. Ids not in the collection are ignored. Already-flagged ids are skipped.                                                                                      |
| `flagOnlyEntities`  | `(flag: F, target, config)` | Set the flag on exactly the target and clear it on every other entity, in one write. Ids not in the collection are ignored. `{}` when the flagged set is already the same. |
| `unflagEntities`    | `(flag: F, target, config)` | Clear the flag. Unflagged ids are skipped.                                                                                                                                 |
| `toggleEntityFlag`  | `(flag: F, target, config)` | Flip the flag per id. Ids not in the collection are ignored. A repeated id flips once.                                                                                     |
| `flagAllEntities`   | `(flag: F, config)`         | Set the flag on every entity.                                                                                                                                              |
| `unflagAllEntities` | `(flag: F, config)`         | Clear the flag from every entity. Other flags untouched.                                                                                                                   |
| `clearAllFlags`     | `(config)`                  | Clear every flag of this collection. Entities untouched.                                                                                                                   |

The "not in the collection" check reads the state accumulated so far in the same `patchState`, so `addFlaggedEntity(...)` followed by `flagEntities(...)` in one call works. Newly flagged ids are appended; cleared ids are filtered out. Callers must not rely on that order.

## Public types

Exported from `@ngrx-toolkit/core`:

```ts
// The config shape accepted by flaggedEntityConfig and withFlaggedEntities.
export type FlaggedEntityConfig<
  E,
  F extends string,
  C extends string | undefined = undefined,
> = {
  entity: E;
  flags: readonly [F, ...F[]];
  collection?: C;
  selectId?: SelectEntityId<E>;
};

// Union of the declared flag names.
export type FlagOf<Config> = /* Config['flags'][number] */;

// The state slices, keyed per the naming rules.
export type FlaggedEntityState<Config> = /* entity map, ids, one FlagIds per flag */;

// The computed members.
export type FlaggedEntityProps<Config> = /* flaggedEntities, one FlagMap per flag */;
```

`FlaggedEntityState` and `FlaggedEntityProps` let downstream features require a flagged collection as input, for example `signalStoreFeature({ state: type<FlaggedEntityState<typeof todoConfig>>() }, ...)`. Internal helper types and functions (key derivation, cloning) are not exported.

Feature signature:

```ts
export function withFlaggedEntities<Config extends FlaggedEntityConfig<any, any, any>>(
  config: Config,
): SignalStoreFeature<
  EmptyFeatureResult,
  {
    state: FlaggedEntityState<Config>;
    props: FlaggedEntityProps<Config>;
    methods: {};
  }
>;
```

The feature has no input requirements and adds no methods.

## Implementation notes

**Layout.** Everything lives in `libs/ngrx-toolkit/src/lib/flagged-entities/`:

| File                       | Contents                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------- |
| `models.ts`                | `FlaggedEntityConfig`, `FlagOf`, `FlaggedEntityState`, `FlaggedEntityProps`            |
| `config.ts`                | `flaggedEntityConfig` and its dev-mode checks                                          |
| `keys.ts` (internal)       | `getFlaggedEntityKeys(config)`: runtime key names matching the types                   |
| `helpers.ts` (internal)    | `selectIdOf`, clone/apply helpers shared by updaters                                   |
| `with-flagged-entities.ts` | `withFlaggedEntities` (`withState` + `withComputed`); replaces the scaffold's contents |
| `entity-updaters.ts`       | The 16 entity updaters                                                                 |
| `flag-updaters.ts`         | The 7 flag updaters                                                                    |
| `*.spec.ts`                | One spec per public file, plus a types spec                                            |

The feature stays in `with-flagged-entities.ts`, following the repo's `with-<name>.ts` convention for feature folders (`undo-redo/with-undo-redo.ts`, `storage-sync/with-storage-sync.ts`). Its existing export path in `src/index.ts` is unchanged; the other public functions and types listed above are added there.

**Reuse from `@ngrx/signals`.** The updaters, key derivation and helpers are our own code; NgRx's updaters are not called or wrapped, so the behavior described here does not depend on NgRx internals. We reuse public NgRx types where they fit, so their meaning stays in step with NgRx:

| From `@ngrx/signals/entities` | Used for                                       |
| ----------------------------- | ---------------------------------------------- |
| `EntityId`                    | Every id                                       |
| `EntityMap<E>`                | `{prefix}FlaggedEntityMap` and every `FlagMap` |
| `SelectEntityId<E>`           | `selectId` in the config                       |
| `EntityChanges<E>`            | `changes` in the update updaters               |

| From `@ngrx/signals`                                                                          | Used for                    |
| --------------------------------------------------------------------------------------------- | --------------------------- |
| `PartialStateUpdater`                                                                         | Every updater's return type |
| `SignalStoreFeature`, `EmptyFeatureResult`, `signalStoreFeature`, `withState`, `withComputed` | The feature                 |
| `type`                                                                                        | The `entity` type carrier   |

`EntityState`, `NamedEntityState` and `EntityProps` are not reused: they generate `entityMap` / `ids` names, which this feature deliberately avoids. No NgRx internal types are copied, so `shared/signal-store-models.ts` is not involved. All of the above has been public since before v20, so the feature can be backported to older branches without changes.

**Key derivation.** One function maps a config to its key names and is the only place the naming rules live at runtime: `prefix = collection ?? ''`, then `${prefix}FlaggedEntityMap`, `${prefix}FlaggedIds`, `${prefix}FlaggedEntities`, `${prefix}${Flag}FlagIds`, `${prefix}${Flag}FlagMap`, with the first letter lowercased when the prefix is empty and the flag capitalized otherwise. The types use the same rule through template-literal mapped types.

**Writes.** Every updater checks what would change before it copies anything, and copies only the slices it changes. A flag write never copies the entity map or `ids`, and a no-op copies nothing. Flag writes build a `Set` from the current `FlagIds`, so each is O(f + k) for f flagged ids and k targets. Entity presence is an own-property check, so ids such as `constructor` are not mistaken for entities.

**Computeds.** `FlagMap` is built from `FlagIds` and the entity map, so it always shows the latest entity and needs no syncing.

## Tests

Runtime (Jest):

- Every entity updater, unnamed and named collection, default and custom `selectId`.
- Flags after each entity updater: unchanged on add/set/upsert/update, removed on remove/removeAll/setAll, kept for surviving ids on refreshAll.
- Repeats within batch inputs (first wins for add/prepend, last wins for set/setAll).
- Flag updaters with a single id, an id array and a predicate; absent ids ignored; add-then-flag in one `patchState`; toggle with repeated ids.
- `flagAllEntities`, `unflagAllEntities` (other flags untouched), `clearAllFlags`.
- `flagOnlyEntities`: replaces the flagged set, other flags untouched, `{}` for the same set in another order.
- No-op updaters return `{}` (no signal writes).
- `FlagMap` shows the latest entity after an update; `FlagIds` has no duplicates and only contains ids in the collection.
- Id change through a custom `selectId`: entity moved, flags dropped, dev warning.
- Two collections in one store stay independent; coexistence with `withEntities` on the same collection name.
- Dev-mode config checks throw.

Types (`Assert` / `IsEqual` from `test-utils/types.ts`):

- Member names and types for unnamed and named collections.
- `FlagOf`, `FlaggedEntityState`, `FlaggedEntityProps` for a sample config.
- Negative cases: an undeclared flag; an updater with another collection's config; `changes` containing `id` with the default `selectId`; missing `selectId` for an entity without `id`; a stock NgRx `removeEntity` against the store.

## Docs

`docs/docs/with-flagged-entities.md` is rewritten once the implementation lands: config, members table, updater tables, the consumer example, the `refreshAll` + `dirty` note, and the "flagged entities in collection order" filter pattern.

## Out of scope for v1

- Store methods wrapping the updaters.
- Registering flags after setup.
- Narrowing ids to the `selectId` return type.
- Interop with `withEntityResources` or `withDataService`.
- Moving flags when an id changes.
