# withFlaggedEntities — design notes

Status: the public API is not final. A working API and the status of each question are under "Working API" below. `withFlaggedEntities` is exported as a no-op scaffold (empty `signalStoreFeature`) so the folder, public export, spec, and docs page exist. This file records how `withEntities` works in NgRx and the choices made so far and those still open.

Reviewed from `ngrx/platform` `main`, `modules/signals/entities` (tree `54a0817f29e49c006e9d09aa8e365649657cd519`).

## How `withEntities` is built

### State and computed shape

`EntityId` is `string | number`. The feature's state is:

- `entityMap: Record<EntityId, Entity>`
- `ids: EntityId[]`

`entities` is not state. It is a computed prop:

```ts
ids.map((id) => entityMap[id]);
```

The feature adds no methods. Order of `entities()` follows `ids`, not map insertion order.

Initial state is an empty map and an empty id list (`withState` + `withComputed`).

### Named collections

`getEntityStateKeys` treats `collection === undefined` as the default names `entityMap`, `ids`, and `entities`. Any other collection string is prefixed, then the remainder is capitalized:

- `userEntityMap`
- `userIds`
- `userEntities`

The same rule is expressed in the types `NamedEntityState` and `NamedEntityProps`:

```ts
[K in keyof EntityState<Entity> as `${Collection}${Capitalize<K>}`]
```

An empty string is not the unnamed case. `` `${''}EntityMap` `` would be `EntityMap`.

### Public entry points

Overloads, then one implementation:

- `withEntities<Entity>()`
- `withEntities({ entity, collection })`
- `withEntities({ entity })`

`entity` is a type carrier. Call sites pass `type<Entity>()` from `@ngrx/signals`, which is `undefined` at runtime. The implementation never reads `config.entity`. It only reads `config.collection` to pick state keys.

### Updaters

Mutations are standalone functions, not store methods. Each returns `PartialStateUpdater<State>` and is applied with `patchState`:

```ts
patchState(store, addEntity(todo));
patchState(store, addEntities(todos, { collection: 'user' }));
```

`patchState` (`modules/signals/src/state-source.ts`) folds updaters left to right. Each updater receives the state accumulated so far. A slice signal is written only when the new value is a different reference. Returning `{}` leaves that slice unchanged.

Updaters clone `entityMap` and `ids`, mutate the clone, then return only what changed via `DidMutate`:

- `None` — return `{}` (for example `addEntity` when the id is already present)
- `Entities` — return only the map (in-place update, ids unchanged)
- `Both` — return the map and the ids

Exported updaters: `addEntity`, `addEntities`, `prependEntity`, `prependEntities`, `setEntity`, `setEntities`, `setAllEntities`, `upsertEntity`, `upsertEntities`, `updateEntity`, `updateEntities`, `updateAllEntities`, `removeEntity`, `removeEntities`, `removeAllEntities`.

`setAllEntities` builds a fresh map and id list. It does not merge with the previous collection.

`removeEntities` deletes map entries, then drops ids that are no longer in the map.

`updateEntities` / `updateAllEntities` apply a partial or a change function. If `selectId(updatedEntity)` differs from the old id, the map entry is moved and `ids` is rewritten. In dev mode, NgRx warns when `ids.length` and the map size diverge after an update.

### `selectId`

```ts
type SelectEntityId<Entity> = (entity: Entity) => EntityId;
```

`getEntityIdSelector` uses `config.selectId` when present, otherwise `(entity) => entity.id`. The selector is an argument to updaters (and to `entityConfig`). It is not stored on the feature. `withEntities` itself does not take `selectId`, because id selection happens when entities are written, and `ids` / `entityMap` already reflect it.

`entityConfig(...)` returns its argument unchanged. The overloads exist so one object keeps the entity type, the collection literal, and `selectId` together, and can be passed to both `withEntities` and the updaters. `selectId` parameters use `NoInfer<Entity>` so the callback does not widen the entity type.

### Typing patterns worth mirroring later

- Separate overloads for the unnamed store and the named collection, so state keys differ in the type.
- Template-literal mapped types for prefixed members (`${Collection}${Capitalize<K>}`).
- `type<Entity>()` when the only reason to mention the entity is the type.
- Updater return types are the entity slice (`PartialStateUpdater<EntityState<Entity>>` or the named equivalent), not the whole store. Extra slices on the store still accept those updaters.
- NgRx type specs live under `modules/signals/entities/spec/types` and use `ts-snippet` (`expecter`). This toolkit does not. It checks types inside Jest specs with `Assert` / `IsEqual` from `libs/ngrx-toolkit/src/lib/test-utils/types.ts` (see `with-mutations.spec.ts` and `with-resource.spec.ts`).

### What this repo already does nearby

`withDataService` is the only in-tree per-entity flag, and it is a single hard-coded flag:

- State `selectedIds: Record<EntityId, boolean>` (named: `selected${Capitalize<Collection>}Ids`)
- Computed `selectedEntities` by filtering `entities()` with `selectedIds()[entity.id]`
- A store method `updateSelected(id, selected)` (named: `updateSelected${Capitalize<Collection>}Entities`)

That path assumes `entity.id`. It does not take `selectId`. The feature's input type requires the entity state (and call state) to already be on the store.

`libs/ngrx-toolkit/src/lib/shared/signal-store-models.ts` keeps a structural copy of `EntityState` / entity computed types, with a comment that some Signal Store types used to be internal. `EntityState`, `EntityProps`, `NamedEntityState`, and `NamedEntityProps` are exported from `@ngrx/signals/entities` in the version this branch depends on.

`CONTRIBUTING.md` describes a `src/core` plus `src/angular/v20` split. On `main` today, features live under `libs/ngrx-toolkit/src/lib`, either as a file pair (`with-call-state.ts` next to its spec) or a folder (`undo-redo/`, `with-resource/`). Shared helpers that are not feature-specific sit in `src/lib/shared`. This scaffold follows the folder layout (`flagged-entities/` next to its spec). No flag helpers were added.

## Working API (2026-12-08)

Not final. "Decided" means the maintainer chose it. "Proposed" means it was put forward and nobody has objected yet.

### Shape: self-contained

`withFlaggedEntities` owns its entity collection. It does not sit on top of `withEntities`, and it does not call it. It ships its own entity updaters, so every write to the collection goes through code that also maintains the flags. Removing an entity clears its flags in the same `patchState`, without effects, pruning or read-time filtering (resolves Q6 and Q8).

The cost: the stock `@ngrx/signals/entities` updaters cannot be used on this collection, and features that expect `EntityState` (`withEntityResources`, `withDataService`) do not compose with it.

### Config

`flaggedEntityConfig` is the only way in. Like NgRx's `entityConfig`, it returns its argument unchanged and exists to carry the types. The same object goes to the feature and, as the last argument, to every updater.

```ts
export type Todo = { key: string; title: string; done: boolean };

export const todoConfig = flaggedEntityConfig({
  entity: type<Todo>(),
  flags: ['selected', 'dirty'], // const type parameter; closed list
  collection: 'todo', // optional; omit for unprefixed members
  selectId: (todo) => todo.key, // optional; defaults to entity.id
});

export const TodoStore = signalStore(withFlaggedEntities(todoConfig));
```

### Public reads

Shown for `collection: 'todo'`. Without a collection the prefix is dropped (`entityMap`, `ids`, `entities`, `selectedFlagMap`, `selectedFlagIds`). Any member ending in `Map` is a record.

| Member              | Type                             | Meaning                                      |
| ------------------- | -------------------------------- | -------------------------------------------- |
| `todoEntityMap`     | `Signal<Record<EntityId, Todo>>` | Every entity by id                           |
| `todoIds`           | `Signal<EntityId[]>`             | Every id, in collection order                |
| `todoEntities`      | `Signal<Todo[]>`                 | Every entity, in collection order            |
| `todo{Flag}FlagMap` | `Signal<Record<EntityId, Todo>>` | Subset of `todoEntityMap` with that flag     |
| `todo{Flag}FlagIds` | `Signal<EntityId[]>`             | Subset of `todoIds` with that flag, in order |

There is no per-flag entity list. An ordered list of flagged entities is `todoDirtyFlagIds().map((id) => todoDirtyFlagMap()[id])`. Ids are arrays, not `Set`s, to match `todoIds`; callers build a `Set` for set logic.

The `Flag` part of the member names keeps them clear of `withDataService`'s `selectedIds` / `selectedEntities` (this replaces the earlier `Flagged` member suffix).

### Internal state (proposed)

State keys are private (`_`-prefixed, so NgRx hides them from the store's public type). The entity map, ids and per-flag records (`Record<EntityId, true>`) are stored there, and every public read above is computed from them. Two reasons:

- A stock NgRx updater such as `removeEntity(1, { collection: 'todo' })` targets a `todoEntityMap` state key, which does not exist, so it fails to compile instead of silently skipping the flags.
- A flag write never copies entities, and `FlagMap` always shows the latest version of each entity.

Exact private key names are an implementation detail.

### Updaters

Every updater returns a `PartialStateUpdater` and takes the config last. `E` is the entity type, `Id` is `EntityId`, `F` is the union of declared flags.

Entity updaters (mirror NgRx's 15, plus `refreshAllFlaggedEntities`):

| Updater                     | Arguments                                                       | Entities                                        | Flags                                          |
| --------------------------- | --------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------- |
| `addFlaggedEntity`          | `(entity: E, config)`                                           | Append; no-op if the id exists                  | None; new entities start unflagged             |
| `addFlaggedEntities`        | `(entities: E[], config)`                                       | Append each; existing ids skipped               | None                                           |
| `prependFlaggedEntity`      | `(entity: E, config)`                                           | Insert at start; no-op if the id exists         | None                                           |
| `prependFlaggedEntities`    | `(entities: E[], config)`                                       | Insert at start; existing ids skipped           | None                                           |
| `setFlaggedEntity`          | `(entity: E, config)`                                           | Add, or replace whole                           | Kept on replace                                |
| `setFlaggedEntities`        | `(entities: E[], config)`                                       | Add or replace each                             | Kept on replace                                |
| `setAllFlaggedEntities`     | `(entities: E[], config)`                                       | Replace the collection (new dataset)            | **All cleared**                                |
| `refreshAllFlaggedEntities` | `(entities: E[], config)`                                       | Replace the collection (same dataset, reloaded) | **Kept for ids still present**, others dropped |
| `upsertFlaggedEntity`       | `(entity: E, config)`                                           | Add, or merge                                   | Kept                                           |
| `upsertFlaggedEntities`     | `(entities: E[], config)`                                       | Add or merge each                               | Kept                                           |
| `updateFlaggedEntity`       | `({ id, changes: Partial<E> \| (e: E) => Partial<E> }, config)` | Merge into one; types forbid changing the id    | Kept                                           |
| `updateFlaggedEntities`     | `({ ids \| predicate, changes }, config)`                       | Merge into matches                              | Kept                                           |
| `updateAllFlaggedEntities`  | `(changes, config)`                                             | Merge into all                                  | Kept                                           |
| `removeFlaggedEntity`       | `(id: Id, config)`                                              | Remove one                                      | Cleared for that id, same write                |
| `removeFlaggedEntities`     | `(ids: Id[] \| predicate, config)`                              | Remove matches                                  | Cleared for those ids                          |
| `removeAllFlaggedEntities`  | `(config)`                                                      | Empty the collection                            | All cleared                                    |

`refreshAllFlaggedEntities` keeps every flag, including ones like `dirty` that a reload may make untrue. Docs should show clearing such a flag in the same `patchState`.

Flag updaters:

| Updater             | Arguments                                         | Behavior                                                                                                                    |
| ------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `flagEntities`      | `(flag: F, ids: Id \| Id[] \| predicate, config)` | Set the flag. Ids not in the collection are ignored, checked against the state accumulated so far in the same `patchState`. |
| `unflagEntities`    | `(flag: F, ids: Id \| Id[] \| predicate, config)` | Clear the flag. Unflagged ids are skipped.                                                                                  |
| `toggleEntityFlag`  | `(flag: F, ids: Id \| Id[] \| predicate, config)` | Flip the flag per id. Ids not in the collection are ignored.                                                                |
| `flagAllEntities`   | `(flag: F, config)`                               | Set the flag on every entity.                                                                                               |
| `unflagAllEntities` | `(flag: F, config)`                               | Clear one flag from every entity. Other flags untouched.                                                                    |
| `clearAllFlags`     | `(config)`                                        | Clear every flag in this collection. Entities untouched.                                                                    |

### Consumer example

```ts
export const TodoStore = signalStore(
  { providedIn: 'root' },
  withFlaggedEntities(todoConfig),
  withMethods((store, api = inject(TodoApi)) => ({
    async load() {
      patchState(store, setAllFlaggedEntities(await api.getAll(), todoConfig));
    },
    async reload() {
      patchState(
        store,
        refreshAllFlaggedEntities(await api.getAll(), todoConfig),
      );
    },
    rename(key: string, title: string) {
      patchState(
        store,
        updateFlaggedEntity({ id: key, changes: { title } }, todoConfig),
        flagEntities('dirty', key, todoConfig),
      );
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
      patchState(
        store,
        removeFlaggedEntities(store.todoSelectedFlagIds(), todoConfig),
      );
    },
  })),
);
```

```html
@for (todo of store.todoEntities(); track todo.key) {
<li
  [class.selected]="store.todoSelectedFlagMap()[todo.key]"
  (click)="store.toggleSelected(todo.key)"
>
  {{ todo.title }}
</li>
} @for (id of store.todoDirtyFlagIds(); track id) {
<span>{{ store.todoDirtyFlagMap()[id].title }}</span>
}
```

### Status of the open questions

| Q   | Status   | Choice                                                                                                             |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | Decided  | Closed list of literals in `flaggedEntityConfig({ flags })`.                                                       |
| 2   | Decided  | `PartialStateUpdater` functions with the config last. No store methods in v1.                                      |
| 3   | Proposed | Private per-flag `Record<EntityId, true>`; public reads are computed (see "Internal state").                       |
| 4   | Decided  | Per flag: `{Flag}FlagMap` (id → entity) and `{Flag}FlagIds` (ordered). No per-flag entity list.                    |
| 5   | Decided  | Collection first: `todo{Flag}FlagMap`, `todo{Flag}FlagIds`. `Map` suffix is reserved for records.                  |
| 6   | Decided  | Self-contained; the feature owns its collection.                                                                   |
| 7   | Decided  | `selectId` lives in `flaggedEntityConfig`, defaulting to `entity.id`.                                              |
| 8   | Resolved | By ownership: entity updaters maintain flags in the same write. `setAll` clears, `refreshAll` keeps surviving ids. |
| 9   | Decided  | Flag writes for absent ids are ignored, checked against the accumulated state.                                     |
| 10  | Decided  | `updateFlaggedEntity` types forbid changing the id. If it happens anyway, flags on the old id are dropped.         |
| 11  | Proposed | One call per collection, all flags declared in its config.                                                         |
| 12  | Proposed | Helpers stay next to the feature.                                                                                  |
| 13  | Open     | Exported types; runtime and typing specs for the surface above.                                                    |

Still open beyond the table: narrowing ids from `EntityId` to the `selectId` return type, and whether a store may combine this feature with `withEntities` on the same collection name (the computed names would collide).

## Open API questions

The original options, kept for the record. "Status of the open questions" above records where each one stands now.

### 1. How flag names are specified

- A closed list of string literals (`flags: ['selected', 'dirty']`, const type parameter), so unknown names fail at compile time and each flag can have its own typed members.
- Free-form strings in one dictionary, checked only at runtime.
- A fixed set of known flags (`selected`, `dirty`, `changed`, `enabled`) with no caller-supplied names.

### 2. How flags are written

- `PartialStateUpdater` functions composed through `patchState`, same shape as entity updaters and `setLoading` / `setLoaded`. Several updaters can run in one `patchState`, and each sees the state produced by the previous updater.
- Store methods that call `patchState` internally, same shape as `withDataService.updateSelected`.
- Both, with one of them as the typed path and the other as a thin wrapper.

### 3. How flag state is stored

- One slice, `Record<EntityId, Partial<Record<Flag, true>>>` (or boolean values). One write can touch several flags. An unknown flag key is easy to miss in `patchState`, because extra optional properties still assign under structural typing.
- One slice per flag (`selectedEntityFlags: Record<EntityId, true>`). Each name is a real state key, so `patchState` rejects a key the feature did not declare. More slices to initialize and to keep in sync.
- Id arrays parallel to `ids`, instead of a record. Order is explicit; membership checks are linear unless a map is also kept.

Absence can mean "not flagged" (store only `true`, delete the key to clear) or an explicit `false`.

### 4. What callers read

- Computed id list and entity list per flag, in `ids` order, resolved through `entityMap` so a custom `selectId` is already reflected.
- The raw flag slice only, and callers derive what they need.
- A method such as `isEntityFlagged(id, flag)` in addition to, or instead of, per-flag computeds. A method that reads signals is tracked from a template or a `computed`, but it is not itself a signal.

### 5. Names when the collection is named

`withEntities` prefixes the collection: `todoIds`, `todoEntities`. `withDataService` prefixes the flag: `selectedTodoIds`, `selectedTodoEntities`.

- Collection first: `todoSelectedIds`, `todoSelectedEntities`, and a matching state key.
- Flag first: `selectedTodoIds`, `selectedTodoEntities`.
- Unprefixed members that take `{ collection }` on each call, matching entity updaters, with the collection encoded only in the state slice.

Unnamed and named forms need overloads. A single optional `collection?: string` collapses both to `string` and loses the key types.

### 6. How the feature sits on `withEntities`

- Require entity state from an earlier feature (`withEntities` or `withEntityResources`) and read `ids` / `entityMap`. The input side of `SignalStoreFeature` can require `EntityState<Entity>` / `NamedEntityState<Entity, Collection>`. Generics on the feature are inferred from its arguments, not from the previous feature, unless the entity type is passed in (the `type<Entity>()` pattern) or threaded as the feature's `Input`.
- Call `withEntities` inside the feature so the collection cannot be forgotten.
- Accept an `entityConfig` and stay aligned with whatever that config already describes.

### 7. `selectId`

- Do not take `selectId`. Key flags by the ids already stored in `ids` / `entityMap`. Callers pass `EntityId`. `selectedEntities` is `flaggedIds.map((id) => entityMap[id])`, which stays correct for a custom selector.
- Take `selectId` (or an `entityConfig`) on each updater, and accept either an id or an entity. This matches entity updaters and duplicates the selector at every call.
- Take `selectId` once on the feature config and close over it.

`withDataService` filters `entities()` with `entity.id`, which is wrong when `selectId` is not `entity.id`.

### 8. Keeping flags consistent when entities change

- After `ids` changes, drop flag entries whose ids are gone (an `onInit` effect, or equivalent). Ids that remain keep their flags across `setAllEntities`. Flags for removed ids disappear without a second updater. An effect sees the state after the whole `patchState`, so `addEntity` and a flag write in the same `patchState` are both visible.
- Filter at read time only. Queries hide orphans; the stored map can keep ids that are no longer in the collection until something rewrites it.
- Ship flag-aware wrappers around `removeEntity` / `setAllEntities` / `updateEntity` and document that the stock entity updaters do not touch flags.
- Clear every flag when the collection is replaced, and keep flags only for in-place updates (`updateEntity` and similar).

`patchState` does not tell a later feature that an entity updater ran. A feature that only adds its own updaters cannot observe `removeEntity` unless something watches `ids` or the caller uses a wrapper.

Another option, not listed above:

- Declare each flag slice with `withLinkedState`, with `ids` (or `entityMap`) as the source and a computation that prunes the previous value down to ids that still exist. The slice stays writable through `patchState`, and pruning happens synchronously on the next read, so no effect is needed and `getState` never shows orphans. `withEntityResources` (`with-entity-resources.ts`) already builds entity state this way, so there is an in-tree precedent. Still to check: whether `withLinkedState` can declare a slice that later updaters type against as ordinary state, and whether resetting on source change interacts badly with a flag write in the same `patchState` as an entity write.

Status (2026-12-08): resolved by making the feature self-contained (see "Working API"). These were the problems with the sidekick options:

- Read-time filtering only: `getState` and devtools show stale keys.
- An effect on `ids`: effects run asynchronously, so between `patchState` and the next run, state still contains orphans. A synchronous `getState` right after `removeEntity` sees them.
- Any approach that works by diffing `ids`, effect or linked state: if `removeEntity(1)` and `addEntity({ id: 1 })` run in one `patchState`, id 1 never disappears from `ids`, so its flags survive. That may be the right behavior, or it may count as resurrection. This hasn't been decided.
- Wrappers: callers who use the stock `removeEntity` silently keep orphans.

### 9. Flagging an id that is not in the collection

- Allow it. A flag can be written before `addEntity`, including in the same `patchState` (order depends on whether the write checks current ids).
- Ignore the write when the id is absent from `entityMap`.
- Throw when the id is absent.

### 10. When `updateEntity` changes the id

`selectId(updated)` can differ from the previous id. `withEntities` moves the map entry and rewrites `ids`.

- Drop flags on the old id. The new id is unflagged.
- Move that id's flags to the new id.
- Leave id remapping out of the feature until a caller needs it.

### 11. Several flags and several collections

- One `withFlaggedEntities` call declares every flag for one collection. A second call is how a second collection gets flags.
- One call accepts several collections, similar to `withCallState({ collections })`.
- Flags can be registered later, not only at feature setup.

Also open: whether two features in one store may both define the same generated member name, and whether a flag name that collides with `ids`, `entityMap`, or `entities` should be rejected at runtime.

### 12. Where non-UI logic lives once there is an implementation

- Pure key and map helpers in `libs/ngrx-toolkit/src/lib/shared`, with the Signal Store feature next to other features.
- Helpers next to the feature until something else needs them.
- The `src/core` vs `src/angular/vXX` split described in `CONTRIBUTING.md`. That split is not how `main` is laid out today. Flag updates do not need Angular 20-only APIs (`resource`, `linkedSignal`, `httpResource`). `computed` and `effect` are older.

### 13. Public types and tests to add with the real API

- Which types are exported (`EntityFlagMap`, updater configs, state and props aliases) and which stay internal.
- Runtime specs for set, clear, toggle, multi-id, named collections, custom `selectId`, remove, `setAllEntities`, and id changes — whichever of the options above are chosen.
- Typing specs in the toolkit's `Assert` / `IsEqual` style, including a negative case for a flag or collection the feature does not declare.
