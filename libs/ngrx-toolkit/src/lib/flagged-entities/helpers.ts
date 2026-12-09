/* eslint-disable @typescript-eslint/no-explicit-any -- entities stay untyped below the public updater signatures, as in @ngrx/signals/entities. */
import {
  EntityChanges,
  EntityId,
  EntityMap,
  SelectEntityId,
} from '@ngrx/signals/entities';
import { isDevMode } from '../immutable-state/is-dev-mode';
import { FlaggedEntityStateKeys } from './keys';

// Entity presence is checked with `Object.hasOwn(entityMap, id)`, not with
// `entityMap[id]` or `id in entityMap`, so ids such as `constructor` or
// `toString` are not mistaken for entities inherited from Object.prototype.

export type FlaggedEntityStateRecord = Record<string, any>;

export type EntityTarget =
  | EntityId
  | readonly EntityId[]
  | ((entity: any) => boolean);

const defaultSelectId: SelectEntityId<{ id: EntityId }> = (entity) => entity.id;

export function getEntityIdSelector(config: {
  selectId?: SelectEntityId<never>;
}): SelectEntityId<any> {
  return (config.selectId ?? defaultSelectId) as SelectEntityId<any>;
}

/** Whether `changes` has an own key that `entity` lacks or holds with another value. */
function hasChanges(entity: object, changes: object): boolean {
  for (const key of Object.keys(changes)) {
    if (
      !Object.hasOwn(entity, key) ||
      (entity as any)[key] !== (changes as any)[key]
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves a target to the ids of entities in the collection, without
 * repeats. Ids match exactly as stored, as in `@ngrx/signals/entities`: an id
 * that reaches an entity only after string conversion (`'1'` for `1`) is
 * ignored like an absent id, with a warning in dev mode. Predicates run in
 * collection order.
 */
export function resolveEntityIds(
  state: FlaggedEntityStateRecord,
  keys: FlaggedEntityStateKeys,
  target: EntityTarget,
  selectId: SelectEntityId<any>,
): EntityId[] {
  const entityMap: EntityMap<any> = state[keys.entityMapKey];

  if (typeof target === 'function') {
    return (state[keys.idsKey] as EntityId[]).filter((id) =>
      target(entityMap[id]),
    );
  }

  // EntityId is a primitive, so an object here is the id array, or a null from
  // untyped code, which counts as no ids. Array.isArray would not narrow
  // `readonly EntityId[]` out of the union.
  const ids: readonly EntityId[] =
    typeof target === 'object' ? (target ?? []) : [target];
  const resolved: EntityId[] = [];
  const seen = new Set<EntityId>();
  for (const id of ids) {
    if (!Object.hasOwn(entityMap, id) || seen.has(id)) {
      continue;
    }
    const entityId = selectId(entityMap[id]);
    if (entityId !== id) {
      warnIdMismatch(id, entityId);
      continue;
    }
    seen.add(id);
    resolved.push(id);
  }
  return resolved;
}

function warnIdMismatch(id: EntityId, entityId: EntityId): void {
  if (isDevMode()) {
    console.warn(
      `@ngrx-toolkit/core: withFlaggedEntities ignored id "${id}" (${typeof id}): the entity's id is "${entityId}" (${typeof entityId}). Pass ids exactly as stored.`,
    );
  }
}

/** Flag-id slices that still contain one of `removedIds`, without them. */
function removeFromFlags(
  state: FlaggedEntityStateRecord,
  keys: FlaggedEntityStateKeys,
  removedIds: ReadonlySet<EntityId>,
): FlaggedEntityStateRecord {
  const result: FlaggedEntityStateRecord = {};
  for (const flagIdsKey of keys.flagIdsKeys) {
    const flagIds: EntityId[] = state[flagIdsKey];
    if (flagIds.some((id) => removedIds.has(id))) {
      result[flagIdsKey] = flagIds.filter((id) => !removedIds.has(id));
    }
  }
  return result;
}

/** Empties the flag-id slices that are not empty yet. */
export function clearFlags(
  state: FlaggedEntityStateRecord,
  flagIdsKeys: readonly string[],
): FlaggedEntityStateRecord {
  const result: FlaggedEntityStateRecord = {};
  for (const flagIdsKey of flagIdsKeys) {
    if ((state[flagIdsKey] as EntityId[]).length > 0) {
      result[flagIdsKey] = [];
    }
  }
  return result;
}

export function addEntities(
  state: FlaggedEntityStateRecord,
  keys: FlaggedEntityStateKeys,
  entities: readonly unknown[],
  selectId: SelectEntityId<any>,
  prepend: boolean,
): FlaggedEntityStateRecord {
  const entityMap: EntityMap<unknown> = state[keys.entityMapKey];
  let nextEntityMap: EntityMap<unknown> | undefined;
  const addedIds: EntityId[] = [];

  for (const entity of entities) {
    const id = selectId(entity);
    if (Object.hasOwn(nextEntityMap ?? entityMap, id)) {
      continue;
    }
    nextEntityMap ??= { ...entityMap };
    nextEntityMap[id] = entity;
    addedIds.push(id);
  }

  if (!nextEntityMap) {
    return {};
  }
  const ids: EntityId[] = state[keys.idsKey];
  return {
    [keys.entityMapKey]: nextEntityMap,
    [keys.idsKey]: prepend ? [...addedIds, ...ids] : [...ids, ...addedIds],
  };
}

/** `merge` false replaces existing entities (set), true merges them (upsert). */
export function setEntities(
  state: FlaggedEntityStateRecord,
  keys: FlaggedEntityStateKeys,
  entities: readonly unknown[],
  selectId: SelectEntityId<any>,
  merge: boolean,
): FlaggedEntityStateRecord {
  const entityMap: EntityMap<any> = state[keys.entityMapKey];
  let nextEntityMap: EntityMap<any> | undefined;
  const addedIds: EntityId[] = [];

  for (const entity of entities) {
    const id = selectId(entity);
    const currentMap = nextEntityMap ?? entityMap;
    if (Object.hasOwn(currentMap, id)) {
      const existing = currentMap[id];
      if (
        existing === entity ||
        (merge && !hasChanges(existing, entity as object))
      ) {
        continue;
      }
      nextEntityMap ??= { ...entityMap };
      nextEntityMap[id] = merge
        ? { ...existing, ...(entity as object) }
        : entity;
    } else {
      nextEntityMap ??= { ...entityMap };
      nextEntityMap[id] = entity;
      addedIds.push(id);
    }
  }

  if (!nextEntityMap) {
    return {};
  }
  if (addedIds.length === 0) {
    return { [keys.entityMapKey]: nextEntityMap };
  }
  return {
    [keys.entityMapKey]: nextEntityMap,
    [keys.idsKey]: [...(state[keys.idsKey] as EntityId[]), ...addedIds],
  };
}

/**
 * Replaces the collection. A repeated id keeps its first position and its
 * last entity. `keepFlags` keeps flags on ids that are still present
 * (refresh); otherwise every flag is cleared (set all).
 */
export function replaceEntities(
  state: FlaggedEntityStateRecord,
  keys: FlaggedEntityStateKeys,
  entities: readonly unknown[],
  selectId: SelectEntityId<any>,
  keepFlags: boolean,
): FlaggedEntityStateRecord {
  const nextEntityMap: EntityMap<unknown> = {};
  const nextIds: EntityId[] = [];
  for (const entity of entities) {
    const id = selectId(entity);
    if (!Object.hasOwn(nextEntityMap, id)) {
      nextIds.push(id);
    }
    nextEntityMap[id] = entity;
  }

  const entityMap: EntityMap<unknown> = state[keys.entityMapKey];
  const ids: EntityId[] = state[keys.idsKey];
  const sameIds =
    ids.length === nextIds.length && ids.every((id, i) => id === nextIds[i]);
  const result: FlaggedEntityStateRecord = {};

  if (!sameIds) {
    result[keys.idsKey] = nextIds;
  }
  if (!sameIds || nextIds.some((id) => entityMap[id] !== nextEntityMap[id])) {
    result[keys.entityMapKey] = nextEntityMap;
  }

  if (!keepFlags) {
    return { ...result, ...clearFlags(state, keys.flagIdsKeys) };
  }
  if (sameIds) {
    return result;
  }
  for (const flagIdsKey of keys.flagIdsKeys) {
    const flagIds: EntityId[] = state[flagIdsKey];
    const keptIds = flagIds.filter((id) => Object.hasOwn(nextEntityMap, id));
    if (keptIds.length !== flagIds.length) {
      result[flagIdsKey] = keptIds;
    }
  }
  return result;
}

type EntityMove = { id: EntityId; newId: EntityId; entity: unknown };

/**
 * Updates the entities with `ids` (resolved by {@link resolveEntityIds}).
 * When a custom `selectId` gives an updated entity a new id, the entity keeps
 * its position and loses its flags. If the ids after every move are not
 * unique, it throws, in production too, and `patchState` applies nothing.
 */
export function updateEntities(
  state: FlaggedEntityStateRecord,
  keys: FlaggedEntityStateKeys,
  ids: readonly EntityId[],
  changes: EntityChanges<any>,
  selectId: SelectEntityId<any>,
): FlaggedEntityStateRecord {
  const entityMap: EntityMap<any> = state[keys.entityMapKey];
  let nextEntityMap: EntityMap<any> | undefined;
  const moves: EntityMove[] = [];

  for (const id of ids) {
    const entity = entityMap[id];
    const entityChanges =
      typeof changes === 'function' ? changes(entity) : changes;
    if (!hasChanges(entity, entityChanges)) {
      continue;
    }
    const updatedEntity = { ...entity, ...entityChanges };
    nextEntityMap ??= { ...entityMap };
    const newId = selectId(updatedEntity);
    if (newId === id) {
      nextEntityMap[id] = updatedEntity;
    } else {
      moves.push({ id, newId, entity: updatedEntity });
    }
  }

  if (!nextEntityMap) {
    return {};
  }
  if (moves.length === 0) {
    return { [keys.entityMapKey]: nextEntityMap };
  }

  assertUniqueIdsAfterMoves(entityMap, moves);

  const newIds = new Map<EntityId, EntityId>();
  for (const move of moves) {
    delete nextEntityMap[move.id];
    newIds.set(move.id, move.newId);
  }
  for (const move of moves) {
    nextEntityMap[move.newId] = move.entity;
    warnIdChange(move.id, move.newId);
  }

  return {
    [keys.entityMapKey]: nextEntityMap,
    [keys.idsKey]: (state[keys.idsKey] as EntityId[]).map(
      (id) => newIds.get(id) ?? id,
    ),
    ...removeFromFlags(state, keys, new Set(newIds.keys())),
  };
}

/**
 * A move may land on an id that another move vacates (a swap), but not on an
 * id that stays in the collection or that another move also lands on.
 */
function assertUniqueIdsAfterMoves(
  entityMap: EntityMap<unknown>,
  moves: readonly EntityMove[],
): void {
  const vacatedIds = new Set(moves.map((move) => String(move.id)));
  const landedIds = new Set<string>();
  for (const move of moves) {
    const newId = String(move.newId);
    if (
      landedIds.has(newId) ||
      (Object.hasOwn(entityMap, move.newId) && !vacatedIds.has(newId))
    ) {
      throw new Error(
        `@ngrx-toolkit/core: withFlaggedEntities cannot move entity "${move.id}" to id "${move.newId}": that id is already in the collection.`,
      );
    }
    landedIds.add(newId);
  }
}

function warnIdChange(id: EntityId, newId: EntityId): void {
  if (isDevMode()) {
    console.warn(
      `@ngrx-toolkit/core: withFlaggedEntities changed an entity id from "${id}" to "${newId}". The entity was moved and its flags were dropped. Updating is not a way to change an id.`,
    );
  }
}

/** Removes the entities with `ids` (resolved by {@link resolveEntityIds}). */
export function removeEntities(
  state: FlaggedEntityStateRecord,
  keys: FlaggedEntityStateKeys,
  ids: readonly EntityId[],
): FlaggedEntityStateRecord {
  if (ids.length === 0) {
    return {};
  }
  const removedIds = new Set(ids);
  const entityMap: EntityMap<unknown> = state[keys.entityMapKey];
  const nextEntityMap: EntityMap<unknown> = {};
  const nextIds: EntityId[] = [];
  for (const id of state[keys.idsKey] as EntityId[]) {
    if (!removedIds.has(id)) {
      nextEntityMap[id] = entityMap[id];
      nextIds.push(id);
    }
  }
  return {
    [keys.entityMapKey]: nextEntityMap,
    [keys.idsKey]: nextIds,
    ...removeFromFlags(state, keys, removedIds),
  };
}

export function removeAllEntities(
  state: FlaggedEntityStateRecord,
  keys: FlaggedEntityStateKeys,
): FlaggedEntityStateRecord {
  const result = clearFlags(state, keys.flagIdsKeys);
  if ((state[keys.idsKey] as EntityId[]).length > 0) {
    result[keys.entityMapKey] = {};
    result[keys.idsKey] = [];
  }
  return result;
}

/** Appends the `ids` (resolved by {@link resolveEntityIds}) that lack the flag. */
export function flagIds(
  state: FlaggedEntityStateRecord,
  flagIdsKey: string,
  ids: readonly EntityId[],
): FlaggedEntityStateRecord {
  const currentIds: EntityId[] = state[flagIdsKey];
  const flaggedIds = new Set(currentIds);
  const addedIds = ids.filter((id) => !flaggedIds.has(id));
  return addedIds.length > 0
    ? { [flagIdsKey]: [...currentIds, ...addedIds] }
    : {};
}

/**
 * Leaves the flag on exactly `ids` (resolved by {@link resolveEntityIds}).
 * Returns `{}` when they are already the flagged set.
 */
export function replaceFlagIds(
  state: FlaggedEntityStateRecord,
  flagIdsKey: string,
  ids: EntityId[],
): FlaggedEntityStateRecord {
  const currentIds: EntityId[] = state[flagIdsKey];
  if (currentIds.length === ids.length) {
    const nextIds = new Set(ids);
    if (currentIds.every((id) => nextIds.has(id))) {
      return {};
    }
  }
  return { [flagIdsKey]: ids };
}

export function unflagIds(
  state: FlaggedEntityStateRecord,
  flagIdsKey: string,
  ids: readonly EntityId[],
): FlaggedEntityStateRecord {
  if (ids.length === 0) {
    return {};
  }
  const currentIds: EntityId[] = state[flagIdsKey];
  const removedIds = new Set(ids);
  const keptIds = currentIds.filter((id) => !removedIds.has(id));
  return keptIds.length !== currentIds.length ? { [flagIdsKey]: keptIds } : {};
}

export function toggleIds(
  state: FlaggedEntityStateRecord,
  flagIdsKey: string,
  ids: readonly EntityId[],
): FlaggedEntityStateRecord {
  if (ids.length === 0) {
    return {};
  }
  const currentIds: EntityId[] = state[flagIdsKey];
  const flaggedIds = new Set(currentIds);
  const toggledIds = new Set(ids);
  return {
    [flagIdsKey]: [
      ...currentIds.filter((id) => !toggledIds.has(id)),
      ...ids.filter((id) => !flaggedIds.has(id)),
    ],
  };
}
