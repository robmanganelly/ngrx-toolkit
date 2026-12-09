import { PartialStateUpdater } from '@ngrx/signals';
import { EntityChanges, EntityId } from '@ngrx/signals/entities';
import {
  addEntities,
  FlaggedEntityStateRecord,
  getEntityIdSelector,
  removeAllEntities,
  removeEntities,
  replaceEntities,
  resolveEntityIds,
  setEntities,
  updateEntities,
} from './helpers';
import { getFlaggedEntityStateKeys } from './keys';
import {
  AnyFlaggedEntityConfig,
  EntityOf,
  FlaggedEntityChanges,
  FlaggedEntityPredicate,
  FlaggedEntityUpdater,
} from './models';

type Updater = PartialStateUpdater<FlaggedEntityStateRecord>;

/**
 * @experimental
 * @description
 *
 * Adds an entity to the end of a flagged collection. Does nothing if an
 * entity with the same id exists. The new entity has no flags.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, addFlaggedEntity(todo, todoConfig));
 * ```
 */
export function addFlaggedEntity<Config extends AnyFlaggedEntityConfig>(
  entity: EntityOf<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function addFlaggedEntity(
  entity: unknown,
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) => addEntities(state, keys, [entity], selectId, false);
}

/**
 * @experimental
 * @description
 *
 * Adds entities to the end of a flagged collection. Skips ids that exist and
 * repeated ids in the input (the first one wins). New entities have no flags.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, addFlaggedEntities([todo1, todo2], todoConfig));
 * ```
 */
export function addFlaggedEntities<Config extends AnyFlaggedEntityConfig>(
  entities: readonly EntityOf<Config>[],
  config: Config,
): FlaggedEntityUpdater<Config>;
export function addFlaggedEntities(
  entities: readonly unknown[],
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) => addEntities(state, keys, entities, selectId, false);
}

/**
 * @experimental
 * @description
 *
 * Adds an entity to the start of a flagged collection. Does nothing if an
 * entity with the same id exists. The new entity has no flags.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, prependFlaggedEntity(todo, todoConfig));
 * ```
 */
export function prependFlaggedEntity<Config extends AnyFlaggedEntityConfig>(
  entity: EntityOf<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function prependFlaggedEntity(
  entity: unknown,
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) => addEntities(state, keys, [entity], selectId, true);
}

/**
 * @experimental
 * @description
 *
 * Adds entities to the start of a flagged collection, keeping their input
 * order. Skips ids that exist and repeated ids in the input (the first one
 * wins). New entities have no flags.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, prependFlaggedEntities([todo1, todo2], todoConfig));
 * ```
 */
export function prependFlaggedEntities<Config extends AnyFlaggedEntityConfig>(
  entities: readonly EntityOf<Config>[],
  config: Config,
): FlaggedEntityUpdater<Config>;
export function prependFlaggedEntities(
  entities: readonly unknown[],
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) => addEntities(state, keys, entities, selectId, true);
}

/**
 * @experimental
 * @description
 *
 * Adds an entity, or replaces the entity with the same id in place. A
 * replaced entity keeps its flags.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, setFlaggedEntity(todo, todoConfig));
 * ```
 */
export function setFlaggedEntity<Config extends AnyFlaggedEntityConfig>(
  entity: EntityOf<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function setFlaggedEntity(
  entity: unknown,
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) => setEntities(state, keys, [entity], selectId, false);
}

/**
 * @experimental
 * @description
 *
 * Adds entities, or replaces entities with the same ids in place. For a
 * repeated id in the input, the last entity wins. Replaced entities keep
 * their flags.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, setFlaggedEntities([todo1, todo2], todoConfig));
 * ```
 */
export function setFlaggedEntities<Config extends AnyFlaggedEntityConfig>(
  entities: readonly EntityOf<Config>[],
  config: Config,
): FlaggedEntityUpdater<Config>;
export function setFlaggedEntities(
  entities: readonly unknown[],
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) => setEntities(state, keys, entities, selectId, false);
}

/**
 * @experimental
 * @description
 *
 * Replaces the whole collection with a new dataset and clears every flag.
 * For a repeated id in the input, the last entity wins.
 * Use {@link refreshAllFlaggedEntities} to reload the same dataset and keep
 * flags.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, setAllFlaggedEntities(todos, todoConfig));
 * ```
 */
export function setAllFlaggedEntities<Config extends AnyFlaggedEntityConfig>(
  entities: readonly EntityOf<Config>[],
  config: Config,
): FlaggedEntityUpdater<Config>;
export function setAllFlaggedEntities(
  entities: readonly unknown[],
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) => replaceEntities(state, keys, entities, selectId, false);
}

/**
 * @experimental
 * @description
 *
 * Replaces the whole collection with a reload of the same dataset. Flags are
 * kept for ids that are still present and dropped for the others. For a
 * repeated id in the input, the last entity wins.
 *
 * Every flag is kept, including ones such as `dirty` that a reload can make
 * untrue. Clear those in the same `patchState`.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(
 *   store,
 *   refreshAllFlaggedEntities(todos, todoConfig),
 *   unflagAllEntities('dirty', todoConfig),
 * );
 * ```
 */
export function refreshAllFlaggedEntities<
  Config extends AnyFlaggedEntityConfig,
>(
  entities: readonly EntityOf<Config>[],
  config: Config,
): FlaggedEntityUpdater<Config>;
export function refreshAllFlaggedEntities(
  entities: readonly unknown[],
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) => replaceEntities(state, keys, entities, selectId, true);
}

/**
 * @experimental
 * @description
 *
 * Adds an entity, or shallow-merges it into the entity with the same id. A
 * merged entity keeps its flags.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, upsertFlaggedEntity(todo, todoConfig));
 * ```
 */
export function upsertFlaggedEntity<Config extends AnyFlaggedEntityConfig>(
  entity: EntityOf<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function upsertFlaggedEntity(
  entity: unknown,
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) => setEntities(state, keys, [entity], selectId, true);
}

/**
 * @experimental
 * @description
 *
 * Adds entities, or shallow-merges them into entities with the same ids.
 * Merged entities keep their flags.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, upsertFlaggedEntities([todo1, todo2], todoConfig));
 * ```
 */
export function upsertFlaggedEntities<Config extends AnyFlaggedEntityConfig>(
  entities: readonly EntityOf<Config>[],
  config: Config,
): FlaggedEntityUpdater<Config>;
export function upsertFlaggedEntities(
  entities: readonly unknown[],
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) => setEntities(state, keys, entities, selectId, true);
}

/**
 * @experimental
 * @description
 *
 * Shallow-merges changes into one entity. Does nothing if the id is not in
 * the collection. The entity keeps its flags.
 *
 * With the default `selectId`, `changes` cannot contain `id`. With a custom
 * `selectId`, an entity whose id changes keeps its position and loses its
 * flags. If that id is already in the collection, the updater throws.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(
 *   store,
 *   updateFlaggedEntity({ id: 1, changes: { title: 'Ship it' } }, todoConfig),
 * );
 * ```
 */
export function updateFlaggedEntity<Config extends AnyFlaggedEntityConfig>(
  update: { id: EntityId; changes: FlaggedEntityChanges<Config> },
  config: Config,
): FlaggedEntityUpdater<Config>;
export function updateFlaggedEntity(
  update: { id: EntityId; changes: EntityChanges<unknown> },
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) =>
    updateEntities(
      state,
      keys,
      resolveEntityIds(state, keys, update.id, selectId),
      update.changes,
      selectId,
    );
}

/**
 * @experimental
 * @description
 *
 * Shallow-merges changes into the entities with the given ids, or into the
 * entities that match a predicate. Entities keep their flags.
 * Id changes behave as in {@link updateFlaggedEntity}.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(
 *   store,
 *   updateFlaggedEntities({ ids: [1, 2], changes: { done: true } }, todoConfig),
 * );
 *
 * patchState(
 *   store,
 *   updateFlaggedEntities(
 *     { predicate: (todo) => !todo.done, changes: { title: '' } },
 *     todoConfig,
 *   ),
 * );
 * ```
 */
export function updateFlaggedEntities<Config extends AnyFlaggedEntityConfig>(
  update:
    | { ids: readonly EntityId[]; changes: FlaggedEntityChanges<Config> }
    | {
        predicate: FlaggedEntityPredicate<Config>;
        changes: FlaggedEntityChanges<Config>;
      },
  config: Config,
): FlaggedEntityUpdater<Config>;
export function updateFlaggedEntities(
  update:
    | { ids: readonly EntityId[]; changes: EntityChanges<unknown> }
    | {
        predicate: (entity: unknown) => boolean;
        changes: EntityChanges<unknown>;
      },
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  const idsOrPredicate = 'ids' in update ? update.ids : update.predicate;
  return (state) =>
    updateEntities(
      state,
      keys,
      resolveEntityIds(state, keys, idsOrPredicate, selectId),
      update.changes,
      selectId,
    );
}

/**
 * @experimental
 * @description
 *
 * Shallow-merges changes into every entity. Entities keep their flags.
 * Id changes behave as in {@link updateFlaggedEntity}.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, updateAllFlaggedEntities({ done: false }, todoConfig));
 * ```
 */
export function updateAllFlaggedEntities<Config extends AnyFlaggedEntityConfig>(
  changes: FlaggedEntityChanges<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function updateAllFlaggedEntities(
  changes: EntityChanges<unknown>,
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) =>
    updateEntities(state, keys, state[keys.idsKey], changes, selectId);
}

/**
 * @experimental
 * @description
 *
 * Removes an entity and clears its flags in the same write.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, removeFlaggedEntity(1, todoConfig));
 * ```
 */
export function removeFlaggedEntity<Config extends AnyFlaggedEntityConfig>(
  id: EntityId,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function removeFlaggedEntity(
  id: EntityId,
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) =>
    removeEntities(state, keys, resolveEntityIds(state, keys, id, selectId));
}

/**
 * @experimental
 * @description
 *
 * Removes the entities with the given ids, or the entities that match a
 * predicate, and clears their flags in the same write.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, removeFlaggedEntities([1, 2], todoConfig));
 *
 * patchState(
 *   store,
 *   removeFlaggedEntities((todo) => todo.done, todoConfig),
 * );
 * ```
 */
export function removeFlaggedEntities<Config extends AnyFlaggedEntityConfig>(
  idsOrPredicate: readonly EntityId[] | FlaggedEntityPredicate<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function removeFlaggedEntities(
  idsOrPredicate: readonly EntityId[] | ((entity: unknown) => boolean),
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const selectId = getEntityIdSelector(config);
  return (state) =>
    removeEntities(
      state,
      keys,
      resolveEntityIds(state, keys, idsOrPredicate, selectId),
    );
}

/**
 * @experimental
 * @description
 *
 * Removes every entity and clears every flag.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, removeAllFlaggedEntities(todoConfig));
 * ```
 */
export function removeAllFlaggedEntities<Config extends AnyFlaggedEntityConfig>(
  config: Config,
): FlaggedEntityUpdater<Config>;
export function removeAllFlaggedEntities(
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  return (state) => removeAllEntities(state, keys);
}
