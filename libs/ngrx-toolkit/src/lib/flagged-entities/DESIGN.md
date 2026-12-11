# withFlaggedEntities — design

Status: implemented. Consumer documentation is in `docs/docs/with-flagged-entities.md`.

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
export function flaggedEntityConfig<Entity extends { id: EntityId }, const Flags extends readonly [string, ...string[]]>(config: { entity: Entity; flags: Flags & ValidFlagNames<Flags> }): { entity: Entity; flags: Flags };
// ...plus overloads with `selectId`, with `collection`, and with both
```

Like NgRx's `entityConfig`, it returns its argument unchanged and exists to carry the types. The same object goes to the feature and, as the last argument, to every updater.

| Field        | Required | Type                         | Notes                                                                                       |
| ------------ | -------- | ---------------------------- | ------------------------------------------------------------------------------------------- |
| `entity`     | yes      | `E` (pass `type<E>()`)       | Type carrier; `undefined` at runtime.                                                       |
| `flags`      | yes      | `readonly [F, ...F[]]`       | Const type parameter. Non-empty, closed list. Each name matches `/^[a-z$][a-zA-Z0-9_$]*$/`. |
| `collection` | no       | `C extends string`           | Prefix for every member. Omitted means unprefixed. `''` is not valid.                       |
| `selectId`   | no       | `SelectEntityId<NoInfer<E>>` | Required at the type level when `E` has no `id: EntityId`.                                  |

Overloads cover the four combinations of `collection` / `selectId` present or absent, so `C` stays a literal and a missing `selectId` is a compile error for entities without `id`. `ValidFlagNames` applies the same rule as the dev-mode regex at compile time: a flag name is a JavaScript identifier, so every member works with dot access, and it starts with a lowercase letter or `$`. That rejects a leading uppercase letter (`Selected` and `selected` would generate the same members), a leading `_` (NgRx would make the member private only when there is no collection), a leading digit, spaces, `-`, and `''`.

Dev-mode checks in `flaggedEntityConfig` (and again in `withFlaggedEntities`, for configs built by hand): `flags` is non-empty, has no duplicates, and each name matches the regex above; `collection`, if given, is non-empty. Violations throw. `collection` is not matched against the regex: a leading `_` is a deliberate way to make the whole collection private.

## Members

Shown for `collection: 'todo'` and flags `selected`, `dirty`. Without a collection the prefix is dropped (`flaggedEntityMap`, `flaggedIds`, `flaggedEntities`, `selectedFlagIds`, `selectedFlagMap`). Any member ending in `Map` is a record.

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
- No separator sits between collection and flag, so two collections can generate the same flag member: collection `a` with flag `bC` and collection `aB` with flag `c` both give `aBCFlagIds`, and an unnamed collection with flag `todoSelected` collides with collection `todo` with flag `selected`. Calling `withFlaggedEntities` twice with the same collection (or twice unnamed) collides on every member.
- In dev mode, `withFlaggedEntities` adds a `withProps` step before its state that throws if the store already has any of its members, from another flagged collection or any other feature. Whether to add the step is decided when the store is defined, so production stores don't contain it.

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

| Updater                     | Arguments                                                                                | Entities                                                                       | Flags                                           |
| --------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------- |
| `addFlaggedEntity`          | `(entity: E, config)`                                                                    | Append. No-op if the id exists.                                                | New entity starts unflagged.                    |
| `addFlaggedEntities`        | `(entities: readonly E[], config)`                                                       | Append each. Existing ids, and repeats within the input, skipped (first wins). | New entities start unflagged.                   |
| `prependFlaggedEntity`      | `(entity: E, config)`                                                                    | Insert at the start. No-op if the id exists.                                   | New entity starts unflagged.                    |
| `prependFlaggedEntities`    | `(entities: readonly E[], config)`                                                       | Insert at the start, keeping input order. Existing ids and repeats skipped.    | New entities start unflagged.                   |
| `setFlaggedEntity`          | `(entity: E, config)`                                                                    | Add, or replace whole in place.                                                | Kept on replace.                                |
| `setFlaggedEntities`        | `(entities: readonly E[], config)`                                                       | Add or replace each. Repeats within the input: last wins.                      | Kept on replace.                                |
| `setAllFlaggedEntities`     | `(entities: readonly E[], config)`                                                       | Replace the collection (new dataset). Repeats: last wins.                      | **All flags cleared.**                          |
| `refreshAllFlaggedEntities` | `(entities: readonly E[], config)`                                                       | Replace the collection (same dataset, reloaded).                               | **Kept for ids still present**; others dropped. |
| `upsertFlaggedEntity`       | `(entity: E, config)`                                                                    | Add, or shallow-merge into the existing entity.                                | Kept.                                           |
| `upsertFlaggedEntities`     | `(entities: readonly E[], config)`                                                       | Add or merge each.                                                             | Kept.                                           |
| `updateFlaggedEntity`       | `({ id: Id; changes: Changes }, config)`                                                 | Shallow-merge into one entity. No-op if the id is absent.                      | Kept.                                           |
| `updateFlaggedEntities`     | `({ ids: readonly Id[]; changes } \| { predicate: (e: E) => boolean; changes }, config)` | Merge into matches. A repeated id is updated once.                             | Kept.                                           |
| `updateAllFlaggedEntities`  | `(changes: Changes, config)`                                                             | Merge into every entity.                                                       | Kept.                                           |
| `removeFlaggedEntity`       | `(id: Id, config)`                                                                       | Remove one. No-op if absent.                                                   | Removed from every flag in the same write.      |
| `removeFlaggedEntities`     | `(ids: readonly Id[] \| ((e: E) => boolean), config)`                                    | Remove matches.                                                                | Removed from every flag in the same write.      |
| `removeAllFlaggedEntities`  | `(config)`                                                                               | Empty the collection.                                                          | All flags cleared.                              |

`refreshAllFlaggedEntities` keeps every flag, including ones like `dirty` that a reload may make untrue. Docs show clearing such a flag in the same `patchState`.

**Id changes in updates.** Updating is not a way to change an id.

- `changes` is typed as NgRx's `EntityChanges<E>`, so `id` (or the field a custom `selectId` reads) compiles, as in NgRx. The types could only reject an `id` written inline, not one carried by a `Partial<E>` value, so the rule is enforced at runtime only.
- At runtime, if `selectId(updated)` differs from the old id, the update of that entity is skipped and `console.error` reports it, in production as well as dev mode. The updater never throws. The other entities in the same call are still updated.
- To give an entity a new id, remove it and add it again.

### Flag updaters

`Target` is `Id | readonly Id[] | ((entity: E) => boolean)`. Predicates run against the entities in the accumulated state.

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
// The config shape accepted by withFlaggedEntities and the updaters.
export type FlaggedEntityConfig<Entity, Flag extends string, Collection extends string | undefined = undefined> = {
  entity: Entity;
  flags: readonly [Flag, ...Flag[]];
  collection?: Collection;
  selectId?: SelectEntityId<Entity>;
};

// Union of the declared flag names.
export type FlagOf<Config extends AnyFlaggedEntityConfig> = Config['flags'][number];

// The state slices, keyed per the naming rules.
export type FlaggedEntityState<Config extends AnyFlaggedEntityConfig>;

// The computed members.
export type FlaggedEntityProps<Config extends AnyFlaggedEntityConfig>;
```

`AnyFlaggedEntityConfig` is the widest config shape (`selectId?: SelectEntityId<never>`, so any selector fits) and constrains every public function. It is not exported.

`FlaggedEntityState` and `FlaggedEntityProps` let downstream features require a flagged collection as input, for example `signalStoreFeature({ state: type<FlaggedEntityState<typeof todoConfig>>() }, ...)`. Internal helper types and functions (key derivation, id resolution, the write helpers) are not exported.

Feature signature:

```ts
export function withFlaggedEntities<Config extends AnyFlaggedEntityConfig>(
  config: Config,
): SignalStoreFeature<
  EmptyFeatureResult,
  EmptyFeatureResult & {
    state: FlaggedEntityState<Config>;
    props: FlaggedEntityProps<Config>;
  }
>;
```

The feature has no input requirements and adds no methods. Every public function has typed overloads over a loosely typed implementation, as in `@ngrx/signals/entities`.

## Implementation notes

**Layout.** Everything lives in `libs/ngrx-toolkit/src/lib/flagged-entities/`:

| File                       | Contents                                                                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `models.ts`                | Public types, plus internal ones: `AnyFlaggedEntityConfig`, `ValidFlagNames`, `FlaggedEntityChanges`, `FlaggedEntityTarget`, `FlaggedEntityUpdater` |
| `config.ts`                | `flaggedEntityConfig` and `assertFlaggedEntityConfig` (dev-mode checks)                                                                             |
| `keys.ts` (internal)       | `getFlaggedEntityStateKeys(config)` and `getFlagStateKeys(config, flag)`: runtime key names matching the types                                      |
| `helpers.ts` (internal)    | `getEntityIdSelector`, `resolveEntityIds`, and the write helpers shared by the updaters                                                             |
| `with-flagged-entities.ts` | `withFlaggedEntities` (`withState` + `withComputed`)                                                                                                |
| `entity-updaters.ts`       | The 16 entity updaters                                                                                                                              |
| `flag-updaters.ts`         | The 7 flag updaters                                                                                                                                 |
| `*.spec.ts`                | Runtime specs per public file, plus `with-flagged-entities.types.spec.ts`                                                                           |

The feature lives in `with-flagged-entities.ts`, following the repo's `with-<name>.ts` convention for feature folders (`undo-redo/with-undo-redo.ts`, `storage-sync/with-storage-sync.ts`). `src/index.ts` exports the public functions and types listed above. `capitalize` is reused from `with-data-service`, and dev-mode checks use the `immutable-state/is-dev-mode` wrapper so specs can test production mode.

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

**Key derivation.** `keys.ts` is the only place the naming rules live at runtime. Each member has a base name (`flaggedEntityMap`, `flaggedIds`, `flaggedEntities`, `${flag}FlagIds`, `${flag}FlagMap`). Without a collection the base name is used as is; with one it becomes `` `${collection}${capitalize(name)}` ``. The types apply the same rule through a template-literal `MemberKey` type, mirroring NgRx's `` `${Collection}${Capitalize<K>}` ``.

**Writes.** Every updater checks what would change before it copies anything, and copies only the slices it changes. A flag write never copies the entity map or `ids`, and a no-op copies nothing. Flag writes build a `Set` from the current `FlagIds`, so each is O(f + k) for f flagged ids and k targets. Removal rebuilds the entity map from `ids` instead of spreading it and deleting keys. Entity presence is an own-property check, so ids such as `constructor` are not mistaken for entities.

**Computeds.** `FlagMap` is built from `FlagIds` and the entity map, so it always shows the latest entity and needs no syncing.

## Tests

Runtime (Jest):

- Every entity updater, unnamed and named collection, default and custom `selectId`.
- Flags after each entity updater: unchanged on add/set/upsert/update, removed on remove/removeAll/setAll, kept for surviving ids on refreshAll.
- Repeats within batch inputs (first wins for add/prepend, last wins for set/setAll); a repeated id in an update is applied once.
- Flag updaters with a single id, an id array and a predicate; absent ids ignored; add-then-flag in one `patchState`; toggle with repeated ids.
- `flagAllEntities`, `unflagAllEntities` (other flags untouched), `clearAllFlags`.
- `flagOnlyEntities`: replaces the flagged set, other flags untouched, `{}` for the same set in another order.
- No-op updaters return `{}`; updaters return only the slices they change; previous state is never mutated.
- `FlagMap` shows the latest entity after an update; `FlagIds` has no duplicates and only contains ids in the collection.
- Ids that match only after string conversion are ignored, with a warning in dev mode only. Ids named after `Object.prototype` members work.
- Updates that would change an id (custom `selectId`, or `id` in untyped `changes`): skipped and reported with `console.error` in dev and production mode, no throw, other entities in the same call still updated, flags untouched.
- Two collections in one store stay independent; coexistence with `withEntities` on the same collection name.
- Dev-mode config checks throw, and are skipped in production mode.

Types (`Assert` / `IsEqual` from `test-utils/types.ts`):

- Member names and types for unnamed and named collections, and for a config typed with `FlaggedEntityConfig`.
- `FlagOf`, `FlaggedEntityState`, `FlaggedEntityProps` for a sample config.
- Negative cases: an undeclared flag; an updater with another collection's config; missing `selectId` for an entity without `id`; a stock NgRx `removeEntity` against the store; a member the store does not have; flag names with a leading uppercase letter or `_`.

Jest runs with `isolatedModules`, so it does not type-check. The type specs are checked with `tsc -p libs/ngrx-toolkit/tsconfig.spec.json --noEmit`.

## Docs

`docs/docs/with-flagged-entities.md` is the consumer guide: configuration, members, every updater, table selection with TanStack Table, and notes on edge cases and on moving between `withEntities` and `withFlaggedEntities`.

## Out of scope for v1

- Store methods wrapping the updaters.
- Registering flags after setup.
- Narrowing ids to the `selectId` return type.
- Interop with `withEntityResources` or `withDataService`.
- Changing an entity id (an explicit updater that moves position and flags).
