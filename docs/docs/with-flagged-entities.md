---
title: withFlaggedEntities()
---

```typescript
import { withFlaggedEntities } from '@ngrx-toolkit/core';
```

`withFlaggedEntities` adds an entity collection with boolean flags per entity, such as `selected` or `dirty`, to your store. The flags live next to the entities, not on them, and are written through the same set of updaters, so they always stay in sync with the collection: when an entity is removed, its flags are removed with it.

## Basic Usage

Describe the collection with `flaggedEntityConfig` and pass it to `withFlaggedEntities`:

```typescript
import { signalStore, type } from '@ngrx/signals';
import { flaggedEntityConfig, withFlaggedEntities } from '@ngrx-toolkit/core';

export type Todo = { id: number; title: string; done: boolean };

export const todoConfig = flaggedEntityConfig({
  entity: type<Todo>(),
  flags: ['selected', 'dirty'],
});

export const TodoStore = signalStore({ providedIn: 'root' }, withFlaggedEntities(todoConfig));
```

This provides you with:

- State: `flaggedEntityMap`, `flaggedIds`, and one id list per flag: `selectedFlagIds`, `dirtyFlagIds`
- Computed signals: `flaggedEntities`, and one entity map per flag: `selectedFlagMap`, `dirtyFlagMap`
- Updaters for entities (`addFlaggedEntity()`, `updateFlaggedEntity()`, `removeFlaggedEntity()`, ...) and for flags (`flagEntities()`, `toggleEntityFlag()`, ...)

Every updater takes the config as its last argument. That is how it knows the collection, the flag names, and how to read an entity's id.

## Use Cases

The main use case is attaching UI state to entities without altering the entities themselves. A collection loaded from an API knows nothing about what the user has selected or edited. `withFlaggedEntities` keeps that state in flags of its own, so the entities stay exactly as the server sent them, and gives you updaters that keep entities and flags in sync.

Typical flags built on that:

- **Selection** in lists and tables
- **Unsaved changes** on edited entities
- Any other **per-entity UI state**, like expanded, pinned, or archived

It also fits when a UI library drives the interaction but the store should stay the source of truth. TanStack Table, for example, manages row selection through its own handlers, which you can back with a flag. See [Table Selection](#table-selection).

## Configuration

`flaggedEntityConfig` takes:

- `entity`: the entity type, passed as `type<Todo>()`
- `flags`: the flag names. Each name starts with a lowercase letter or `$`
- `collection` (optional): a name that prefixes every member of the store
- `selectId` (optional): how to read an entity's id. Defaults to `entity.id`, and is required when the entity has no `id` property

The compiler only lets you use the flags you declared. A flag name must be a valid JavaScript identifier that starts with a lowercase letter or `$` (`selected`, `isDirty`, `$pending`, `step2`), so every member works with dot access. The compiler rejects other names, and in dev mode `flaggedEntityConfig` also throws for them, for an empty flag list, and for a duplicate flag.

### Named Collection

With a `collection`, every member carries its name:

```typescript
export const todoConfig = flaggedEntityConfig({
  entity: type<Todo>(),
  flags: ['selected', 'dirty'],
  collection: 'todo',
});

export const TodoStore = signalStore({ providedIn: 'root' }, withFlaggedEntities(todoConfig));
```

This provides:

- State: `todoFlaggedEntityMap`, `todoFlaggedIds`, `todoSelectedFlagIds`, `todoDirtyFlagIds`
- Computed signals: `todoFlaggedEntities`, `todoSelectedFlagMap`, `todoDirtyFlagMap`

To manage several collections in one store, add `withFlaggedEntities` once per config.

### Custom Id

If your entity's id is not called `id`, provide `selectId`:

```typescript
export type Todo = { key: string; title: string; done: boolean };

export const todoConfig = flaggedEntityConfig({
  entity: type<Todo>(),
  flags: ['selected', 'dirty'],
  collection: 'todo',
  selectId: (todo) => todo.key,
});
```

## Usage

The examples below use the named `todoConfig` from above.

```typescript
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods } from '@ngrx/signals';
import { flagEntities, refreshAllFlaggedEntities, removeFlaggedEntities, setAllFlaggedEntities, toggleEntityFlag, unflagAllEntities, unflagEntities, updateFlaggedEntity, withFlaggedEntities } from '@ngrx-toolkit/core';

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
    rename(id: number, title: string) {
      patchState(store, updateFlaggedEntity({ id, changes: { title } }, todoConfig), flagEntities('dirty', id, todoConfig));
    },
    toggleSelected(id: number) {
      patchState(store, toggleEntityFlag('selected', id, todoConfig));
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

Updaters can be combined in one `patchState`. They run in order, and each one sees the result of the previous one, so `rename()` above updates the todo and marks it dirty in a single state change. The same goes for an entity you just added, which you can flag right away:

```typescript
patchState(store, addFlaggedEntity(todo, todoConfig), flagEntities('dirty', todo.id, todoConfig));
```

## Entity Updaters

New entities always start without flags. Updates and replacements keep the flags an entity already has.

### addFlaggedEntity() / addFlaggedEntities()

Adds entities to the end of the collection. Entities whose id is already in the collection are skipped:

```typescript
patchState(store, addFlaggedEntity(todo, todoConfig));
patchState(store, addFlaggedEntities([todo1, todo2], todoConfig));
```

### prependFlaggedEntity() / prependFlaggedEntities()

Adds entities to the start of the collection, keeping the order you pass them in:

```typescript
patchState(store, prependFlaggedEntity(todo, todoConfig));
patchState(store, prependFlaggedEntities([todo1, todo2], todoConfig));
```

### setFlaggedEntity() / setFlaggedEntities()

Adds entities, or replaces the entity with the same id. A replaced entity keeps its position and its flags:

```typescript
patchState(store, setFlaggedEntity(todo, todoConfig));
patchState(store, setFlaggedEntities([todo1, todo2], todoConfig));
```

### upsertFlaggedEntity() / upsertFlaggedEntities()

Like `setFlaggedEntity()`, but merges into the existing entity instead of replacing it:

```typescript
patchState(store, upsertFlaggedEntity(todo, todoConfig));
patchState(store, upsertFlaggedEntities([todo1, todo2], todoConfig));
```

### setAllFlaggedEntities()

Replaces the whole collection with a new dataset and clears every flag:

```typescript
patchState(store, setAllFlaggedEntities(todos, todoConfig));
```

### refreshAllFlaggedEntities()

Replaces the whole collection with a fresh copy of the same dataset. Flags are kept for the entities that are still there:

```typescript
patchState(store, refreshAllFlaggedEntities(todos, todoConfig));
```

### updateFlaggedEntity() / updateFlaggedEntities() / updateAllFlaggedEntities()

Merges changes into one entity, into the entities with the given ids or matching a predicate, or into every entity. `changes` can be an object or a function of the entity:

```typescript
patchState(store, updateFlaggedEntity({ id: 1, changes: { done: true } }, todoConfig));
patchState(store, updateFlaggedEntities({ ids: [1, 2], changes: { done: true } }, todoConfig));
patchState(store, updateFlaggedEntities({ predicate: (todo) => !todo.done, changes: (todo) => ({ title: todo.title.trim() }) }, todoConfig));
patchState(store, updateAllFlaggedEntities({ done: false }, todoConfig));
```

### removeFlaggedEntity() / removeFlaggedEntities() / removeAllFlaggedEntities()

Removes entities by id, by a list of ids, by a predicate, or all of them. Their flags are removed in the same state change:

```typescript
patchState(store, removeFlaggedEntity(1, todoConfig));
patchState(store, removeFlaggedEntities([1, 2], todoConfig));
patchState(
  store,
  removeFlaggedEntities((todo) => todo.done, todoConfig),
);
patchState(store, removeAllFlaggedEntities(todoConfig));
```

## Flag Updaters

`flagEntities()`, `flagOnlyEntities()`, `unflagEntities()`, and `toggleEntityFlag()` accept a single id, a list of ids, or a predicate:

```typescript
patchState(store, flagEntities('selected', 1, todoConfig));
patchState(store, flagEntities('selected', [1, 2], todoConfig));
patchState(
  store,
  flagEntities('selected', (todo) => todo.done, todoConfig),
);
```

### flagEntities()

Sets a flag. Entities that already have it are skipped:

```typescript
patchState(store, flagEntities('dirty', 1, todoConfig));
```

### flagOnlyEntities()

Sets a flag on exactly the given entities and clears it on all others, in a single state change. Use it when a whole selection is replaced at once:

```typescript
patchState(store, flagOnlyEntities('selected', [1, 2], todoConfig));
```

### unflagEntities()

Clears a flag:

```typescript
patchState(store, unflagEntities('dirty', [1, 2], todoConfig));
```

### toggleEntityFlag()

Flips a flag on each entity. An id passed twice is flipped once:

```typescript
patchState(store, toggleEntityFlag('selected', 1, todoConfig));
```

### flagAllEntities() / unflagAllEntities()

Sets or clears one flag on every entity. Other flags stay as they are:

```typescript
patchState(store, flagAllEntities('selected', todoConfig));
patchState(store, unflagAllEntities('selected', todoConfig));
```

### clearAllFlags()

Clears every flag of the collection. The entities stay:

```typescript
patchState(store, clearAllFlags(todoConfig));
```

## Accessing State

Use the flag map for per-entity checks in templates, and the flag ids for counts and set operations:

```typescript
@Component({
  template: `
    <p>{{ store.todoSelectedFlagIds().length }} selected</p>
    <ul>
      @for (todo of store.todoFlaggedEntities(); track todo.id) {
        <li [class.selected]="store.todoSelectedFlagMap()[todo.id]" (click)="store.toggleSelected(todo.id)">
          {{ todo.title }}
          @if (store.todoDirtyFlagMap()[todo.id]) {
            <span>unsaved</span>
          }
        </li>
      }
    </ul>
  `,
})
export class TodoListComponent {
  protected readonly store = inject(TodoStore);
}
```

The order of a flag's ids is not guaranteed. If you need the flagged entities in collection order, filter the collection's ids:

```typescript
const dirtyMap = store.todoDirtyFlagMap();
const dirtyTodos = store
  .todoFlaggedIds()
  .filter((id) => dirtyMap[id])
  .map((id) => dirtyMap[id]);
```

## Table Selection

Libraries like TanStack Table let you own their state: you pass the current value in and receive every change in a handler. Expose both from the store, and the selection lives in a flag:

```typescript
import { computed } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods } from '@ngrx/signals';
import type { RowSelectionState } from '@tanstack/angular-table';
import { flagOnlyEntities, withFlaggedEntities } from '@ngrx-toolkit/core';

export const TodoStore = signalStore(
  { providedIn: 'root' },
  withFlaggedEntities(todoConfig),
  withComputed((store) => ({
    rowSelection: computed<RowSelectionState>(() => Object.fromEntries(store.todoSelectedFlagIds().map((id) => [id, true]))),
  })),
  withMethods((store) => ({
    setRowSelection(change: RowSelectionState | ((old: RowSelectionState) => RowSelectionState)) {
      const selection = typeof change === 'function' ? change(store.rowSelection()) : change;
      patchState(
        store,
        flagOnlyEntities('selected', (todo) => selection[todo.id], todoConfig),
      );
    },
  })),
);
```

The table reads the selection from the store and reports changes back to it:

```typescript
readonly table = injectTable(() => ({
  // ...features and columns
  data: this.store.todoFlaggedEntities(),
  getRowId: (todo) => String(todo.id),
  state: { rowSelection: this.store.rowSelection() },
  onRowSelectionChange: (change) => this.store.setRowSelection(change),
}));
```

TanStack Table keys its selection by string row ids. `setRowSelection()` reads that record with each todo's id from a predicate, so no id conversion is needed, and `flagOnlyEntities()` replaces the selection in one state change. The rest of your app keeps using `todoSelectedFlagIds()` and `todoSelectedFlagMap()`, and removing a todo deselects its row automatically.

## Interop and Notes

- **`setAll` or `refreshAll`**: Use `setAllFlaggedEntities()` when the data is a different dataset, for example after switching projects. Use `refreshAllFlaggedEntities()` when you reload the same data and want to keep selections. `refreshAll` keeps every flag, including `dirty`, which a reload can make outdated. Clear such flags in the same `patchState`, as `reload()` does in the example above.
- **Ids not in the collection**: Flag updaters, updates, and removals skip ids that are not in the collection. `flagEntities('selected', 99, todoConfig)` does nothing if there is no todo with id `99`.
- **Pass ids as stored**: Ids are compared exactly. If your ids are numbers, `'1'` does not address the entity with id `1`, so convert ids from route params or inputs first (`+params.id`). In dev mode, a warning tells you when an id only matched after such a conversion.
- **Changing an id**: Updating is not a way to change an id. As in NgRx, `changes` may contain the id field, but an update that would change the id is skipped and an error is logged to the console, in production too. Nothing is thrown. The other entities in the same call are still updated. To give an entity a new id, remove it and add it again.
- **No needless notifications**: An updater that changes nothing leaves the state untouched, so signals and effects reading it are not notified.
- **NgRx entity updaters**: The updaters from `@ngrx/signals/entities` (`addEntity()`, `removeEntity()`, ...) do not work on this collection, and the compiler tells you so. Use the flagged updaters instead.
- **Coming from `withEntities()`**: The state does not use NgRx's `EntityState` type, but the entity updaters behave like their `@ngrx/signals/entities` counterparts: the same order, the same skipping of existing ids, the same merging. Moving between the two features is a matter of names and imports: `entityConfig()` becomes `flaggedEntityConfig()` with a `flags` list, `withEntities()` becomes `withFlaggedEntities()`, each updater gains `Flagged` (`addEntity()` becomes `addFlaggedEntity()`) and always takes the config, and the members become `flaggedEntityMap`, `flaggedIds`, and `flaggedEntities`. The only differences are stricter edge cases: ids must match exactly as stored, an update that would change an id is skipped, a repeated id in `updateFlaggedEntities()` is updated once, and updaters that change nothing don't notify.
- **Composition**: `withFlaggedEntities()` can live in the same store as `withEntities()`, even with the same collection name: the members are called `todoFlaggedIds` and `todoIds`. The flag members don't clash with `withDataService()`'s `selectedIds` either. Two flagged collections can clash, though, because the collection and flag names are joined directly: collection `a` with flag `bC` and collection `aB` with flag `c` both produce `aBCFlagIds`. In dev mode, `withFlaggedEntities()` throws when the store already has one of its members, so rename the collection or the flag.
- **Writing state directly**: Always write through the updaters. A plain `patchState(store, { todoFlaggedIds: [...] })` bypasses them and can leave flags pointing at entities that no longer exist.
