import { PartialStateUpdater } from '@ngrx/signals';
import {
  clearFlags,
  EntityTarget,
  FlaggedEntityStateRecord,
  flagIds,
  getEntityIdSelector,
  replaceFlagIds,
  resolveEntityIds,
  toggleIds,
  unflagIds,
} from './helpers';
import { getFlaggedEntityStateKeys, getFlagStateKeys } from './keys';
import {
  AnyFlaggedEntityConfig,
  FlaggedEntityTarget,
  FlaggedEntityUpdater,
  FlagOf,
} from './models';

type Updater = PartialStateUpdater<FlaggedEntityStateRecord>;

/**
 * @experimental
 * @description
 *
 * Sets a flag on an id, a list of ids, or the entities that match a
 * predicate. Ids that are not in the collection are ignored, so an entity
 * added earlier in the same `patchState` can be flagged.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, flagEntities('selected', 1, todoConfig));
 * patchState(store, flagEntities('dirty', [1, 2], todoConfig));
 * patchState(store, flagEntities('selected', (todo) => todo.done, todoConfig));
 * ```
 */
export function flagEntities<Config extends AnyFlaggedEntityConfig>(
  flag: FlagOf<Config>,
  target: FlaggedEntityTarget<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function flagEntities(
  flag: string,
  target: EntityTarget,
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const { flagIdsKey } = getFlagStateKeys(config, flag);
  const selectId = getEntityIdSelector(config);
  return (state) =>
    flagIds(state, flagIdsKey, resolveEntityIds(state, keys, target, selectId));
}

/**
 * @experimental
 * @description
 *
 * Sets a flag on exactly an id, a list of ids, or the entities that match a
 * predicate, and clears it on every other entity, in one write. Ids that are
 * not in the collection are ignored.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, flagOnlyEntities('selected', [1, 2], todoConfig));
 * ```
 */
export function flagOnlyEntities<Config extends AnyFlaggedEntityConfig>(
  flag: FlagOf<Config>,
  target: FlaggedEntityTarget<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function flagOnlyEntities(
  flag: string,
  target: EntityTarget,
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const { flagIdsKey } = getFlagStateKeys(config, flag);
  const selectId = getEntityIdSelector(config);
  return (state) =>
    replaceFlagIds(
      state,
      flagIdsKey,
      resolveEntityIds(state, keys, target, selectId),
    );
}

/**
 * @experimental
 * @description
 *
 * Clears a flag on an id, a list of ids, or the entities that match a
 * predicate.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, unflagEntities('dirty', savedIds, todoConfig));
 * ```
 */
export function unflagEntities<Config extends AnyFlaggedEntityConfig>(
  flag: FlagOf<Config>,
  target: FlaggedEntityTarget<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function unflagEntities(
  flag: string,
  target: EntityTarget,
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const { flagIdsKey } = getFlagStateKeys(config, flag);
  const selectId = getEntityIdSelector(config);
  return (state) =>
    unflagIds(
      state,
      flagIdsKey,
      resolveEntityIds(state, keys, target, selectId),
    );
}

/**
 * @experimental
 * @description
 *
 * Flips a flag on an id, a list of ids, or the entities that match a
 * predicate. A repeated id flips once. Ids that are not in the collection
 * are ignored.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, toggleEntityFlag('selected', todo.id, todoConfig));
 * ```
 */
export function toggleEntityFlag<Config extends AnyFlaggedEntityConfig>(
  flag: FlagOf<Config>,
  target: FlaggedEntityTarget<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function toggleEntityFlag(
  flag: string,
  target: EntityTarget,
  config: AnyFlaggedEntityConfig,
): Updater {
  const keys = getFlaggedEntityStateKeys(config);
  const { flagIdsKey } = getFlagStateKeys(config, flag);
  const selectId = getEntityIdSelector(config);
  return (state) =>
    toggleIds(
      state,
      flagIdsKey,
      resolveEntityIds(state, keys, target, selectId),
    );
}

/**
 * @experimental
 * @description
 *
 * Sets a flag on every entity.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, flagAllEntities('selected', todoConfig));
 * ```
 */
export function flagAllEntities<Config extends AnyFlaggedEntityConfig>(
  flag: FlagOf<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function flagAllEntities(
  flag: string,
  config: AnyFlaggedEntityConfig,
): Updater {
  const { idsKey } = getFlaggedEntityStateKeys(config);
  const { flagIdsKey } = getFlagStateKeys(config, flag);
  return (state) => flagIds(state, flagIdsKey, state[idsKey]);
}

/**
 * @experimental
 * @description
 *
 * Clears a flag on every entity. Other flags stay.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, unflagAllEntities('selected', todoConfig));
 * ```
 */
export function unflagAllEntities<Config extends AnyFlaggedEntityConfig>(
  flag: FlagOf<Config>,
  config: Config,
): FlaggedEntityUpdater<Config>;
export function unflagAllEntities(
  flag: string,
  config: AnyFlaggedEntityConfig,
): Updater {
  const { flagIdsKey } = getFlagStateKeys(config, flag);
  return (state) => clearFlags(state, [flagIdsKey]);
}

/**
 * @experimental
 * @description
 *
 * Clears every flag of the collection. Entities stay.
 *
 * @usageNotes
 *
 * ```ts
 * patchState(store, clearAllFlags(todoConfig));
 * ```
 */
export function clearAllFlags<Config extends AnyFlaggedEntityConfig>(
  config: Config,
): FlaggedEntityUpdater<Config>;
export function clearAllFlags(config: AnyFlaggedEntityConfig): Updater {
  const { flagIdsKeys } = getFlaggedEntityStateKeys(config);
  return (state) => clearFlags(state, flagIdsKeys);
}
