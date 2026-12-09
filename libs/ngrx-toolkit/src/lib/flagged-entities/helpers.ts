/* eslint-disable @typescript-eslint/no-explicit-any -- entity values stay generic until the public updaters cast them. */
import { isDevMode } from '@angular/core';
import {
  EntityChanges,
  EntityId,
  EntityMap,
  SelectEntityId,
} from '@ngrx/signals/entities';
import { FlaggedEntityKeyNames, getFlaggedEntityKeys } from './keys';

type Draft = {
  entityMap: EntityMap<any>;
  ids: EntityId[];
  flagIds: EntityId[][];
  mapChanged: boolean;
  idsChanged: boolean;
  flagChanged: boolean[];
};

type RuntimeConfig = {
  collection?: string;
  flags: readonly string[];
  selectId?: SelectEntityId<any>;
};

/**
 * Default id selector matches `@ngrx/signals/entities` `getEntityIdSelector`:
 * `entity.id` when `selectId` is omitted.
 */
export function selectIdOf(config: RuntimeConfig): SelectEntityId<any> {
  return config.selectId ?? ((entity) => entity.id);
}

function load(state: object, keys: FlaggedEntityKeyNames): Draft {
  const record = state as Record<string, unknown>;
  return {
    entityMap: { ...(record[keys.entityMapKey] as EntityMap<any>) },
    ids: [...(record[keys.idsKey] as EntityId[])],
    flagIds: keys.flags.map((flag) => [...(record[flag.idsKey] as EntityId[])]),
    mapChanged: false,
    idsChanged: false,
    flagChanged: keys.flags.map(() => false),
  };
}

function commit(
  draft: Draft,
  keys: FlaggedEntityKeyNames,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (draft.mapChanged) {
    result[keys.entityMapKey] = draft.entityMap;
  }
  if (draft.idsChanged) {
    result[keys.idsKey] = draft.ids;
  }
  keys.flags.forEach((flag, index) => {
    if (draft.flagChanged[index]) {
      result[flag.idsKey] = draft.flagIds[index];
    }
  });
  return result;
}

function sameIds(
  left: readonly EntityId[],
  right: readonly EntityId[],
): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let index = 0; index < left.length; index++) {
    if (left[index] !== right[index]) {
      return false;
    }
  }
  return true;
}

function shallowSame(left: object, right: object): boolean {
  if (left === right) {
    return true;
  }
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord);
  const rightKeys = Object.keys(rightRecord);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  return leftKeys.every((key) => leftRecord[key] === rightRecord[key]);
}

function present(entityMap: EntityMap<any>, id: EntityId): boolean {
  return !!entityMap[id];
}

function dropIdFromFlags(draft: Draft, id: EntityId): void {
  for (let index = 0; index < draft.flagIds.length; index++) {
    const next = draft.flagIds[index].filter((current) => current !== id);
    if (next.length !== draft.flagIds[index].length) {
      draft.flagIds[index] = next;
      draft.flagChanged[index] = true;
    }
  }
}

function insertEntities(
  draft: Draft,
  entities: readonly any[],
  selectId: SelectEntityId<any>,
  where: 'append' | 'prepend',
): void {
  const seen = new Set<EntityId>(draft.ids);
  const added: any[] = [];
  for (const entity of entities) {
    const id = selectId(entity);
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    added.push(entity);
  }
  if (added.length === 0) {
    return;
  }
  const addedIds: EntityId[] = [];
  for (const entity of added) {
    const id = selectId(entity);
    draft.entityMap[id] = entity;
    addedIds.push(id);
  }
  draft.ids =
    where === 'prepend'
      ? [...addedIds, ...draft.ids]
      : [...draft.ids, ...addedIds];
  draft.mapChanged = true;
  draft.idsChanged = true;
}

function setEntities(
  draft: Draft,
  entities: readonly any[],
  selectId: SelectEntityId<any>,
): void {
  for (const entity of entities) {
    const id = selectId(entity);
    if (present(draft.entityMap, id)) {
      if (draft.entityMap[id] !== entity) {
        draft.entityMap[id] = entity;
        draft.mapChanged = true;
      }
    } else {
      draft.entityMap[id] = entity;
      draft.ids.push(id);
      draft.mapChanged = true;
      draft.idsChanged = true;
    }
  }
}

function upsertEntities(
  draft: Draft,
  entities: readonly any[],
  selectId: SelectEntityId<any>,
): void {
  for (const entity of entities) {
    const id = selectId(entity);
    const existing = draft.entityMap[id];
    if (existing) {
      const merged = { ...existing, ...entity };
      if (!shallowSame(existing, merged)) {
        draft.entityMap[id] = merged;
        draft.mapChanged = true;
      }
    } else {
      draft.entityMap[id] = entity;
      draft.ids.push(id);
      draft.mapChanged = true;
      draft.idsChanged = true;
    }
  }
}

function replaceAll(
  draft: Draft,
  entities: readonly any[],
  selectId: SelectEntityId<any>,
  keepFlags: boolean,
): void {
  const entityMap: EntityMap<any> = {};
  const ids: EntityId[] = [];
  for (const entity of entities) {
    const id = selectId(entity);
    if (present(entityMap, id)) {
      entityMap[id] = entity;
    } else {
      entityMap[id] = entity;
      ids.push(id);
    }
  }

  const idsUnchanged = sameIds(draft.ids, ids);
  let entitiesUnchanged = idsUnchanged;
  if (entitiesUnchanged) {
    for (const id of ids) {
      if (draft.entityMap[id] !== entityMap[id]) {
        entitiesUnchanged = false;
        break;
      }
    }
  }
  if (!idsUnchanged) {
    draft.ids = ids;
    draft.idsChanged = true;
  }
  if (!entitiesUnchanged) {
    draft.entityMap = entityMap;
    draft.mapChanged = true;
  }

  const alive = new Set(ids);
  for (let index = 0; index < draft.flagIds.length; index++) {
    const next = keepFlags
      ? draft.flagIds[index].filter((id) => alive.has(id))
      : [];
    if (!sameIds(draft.flagIds[index], next)) {
      draft.flagIds[index] = next;
      draft.flagChanged[index] = true;
    }
  }
}

function warnIdChange(oldId: EntityId, newId: EntityId): void {
  if (!isDevMode()) {
    return;
  }
  console.warn(
    `@ngrx-toolkit/core: withFlaggedEntities changed an entity id from "${String(oldId)}" to "${String(newId)}". The entity was moved and its flags were dropped. Updating is not a way to change an id.`,
  );
}

function duplicateMoveError(oldId: EntityId, newId: EntityId): Error {
  return new Error(
    `@ngrx-toolkit/core: withFlaggedEntities cannot move entity "${String(oldId)}" to id "${String(newId)}": that id is already in the collection.`,
  );
}

type PlannedMove = {
  oldId: EntityId;
  newId: EntityId;
  updated: any;
};

/**
 * Plans every update against the ids at the start of this updater, then
 * rejects the whole update when the resulting ids are not unique. A swap
 * (A→B and B→A) is unique. Two entities landing on one id is not.
 * The throw is not dev-mode-only: patchState writes nothing if an updater throws.
 */
function applyUpdates(
  draft: Draft,
  targets: readonly EntityId[],
  changes: EntityChanges<any>,
  selectId: SelectEntityId<any>,
): void {
  const plans = new Map<EntityId, PlannedMove>();
  for (const id of targets) {
    const entity = draft.entityMap[id];
    if (!entity) {
      continue;
    }
    const changesRecord =
      typeof changes === 'function' ? changes(entity) : changes;
    const updated = { ...entity, ...changesRecord };
    if (shallowSame(entity, updated)) {
      continue;
    }
    plans.set(id, { oldId: id, newId: selectId(updated), updated });
  }
  if (plans.size === 0) {
    return;
  }

  const claim = new Map<EntityId, EntityId>();
  for (const oldId of draft.ids) {
    const plan = plans.get(oldId);
    const newId = plan?.newId ?? oldId;
    const occupant = claim.get(newId);
    if (occupant !== undefined) {
      const occupantPlan = plans.get(occupant);
      if (occupantPlan && occupantPlan.newId !== occupant) {
        throw duplicateMoveError(occupant, occupantPlan.newId);
      }
      throw duplicateMoveError(oldId, newId);
    }
    claim.set(newId, oldId);
  }

  const nextMap: EntityMap<any> = {};
  const nextIds: EntityId[] = [];
  let idsChanged = false;
  for (const oldId of draft.ids) {
    const plan = plans.get(oldId);
    const newId = plan?.newId ?? oldId;
    nextMap[newId] = plan?.updated ?? draft.entityMap[oldId];
    nextIds.push(newId);
    if (newId !== oldId) {
      idsChanged = true;
      warnIdChange(oldId, newId);
      dropIdFromFlags(draft, oldId);
    }
  }
  draft.entityMap = nextMap;
  draft.mapChanged = true;
  if (idsChanged) {
    draft.ids = nextIds;
    draft.idsChanged = true;
  }
}

function resolveUpdateIds(
  target: EntityId[] | ((entity: any) => boolean),
  draft: Draft,
): EntityId[] {
  if (typeof target === 'function') {
    return draft.ids.filter((id) => target(draft.entityMap[id]));
  }
  return target;
}

function removeIds(draft: Draft, idsToRemove: readonly EntityId[]): void {
  const remove = new Set<EntityId>();
  for (const id of idsToRemove) {
    if (present(draft.entityMap, id)) {
      remove.add(id);
    }
  }
  if (remove.size === 0) {
    return;
  }
  for (const id of remove) {
    delete draft.entityMap[id];
  }
  draft.ids = draft.ids.filter((id) => !remove.has(id));
  draft.mapChanged = true;
  draft.idsChanged = true;
  for (let index = 0; index < draft.flagIds.length; index++) {
    const next = draft.flagIds[index].filter((id) => !remove.has(id));
    if (next.length !== draft.flagIds[index].length) {
      draft.flagIds[index] = next;
      draft.flagChanged[index] = true;
    }
  }
}

export type FlagTarget =
  | EntityId
  | readonly EntityId[]
  | ((entity: any) => boolean);

function resolveFlagTarget(target: FlagTarget, draft: Draft): EntityId[] {
  if (typeof target === 'function') {
    return draft.ids.filter((id) => target(draft.entityMap[id]));
  }
  if (Array.isArray(target)) {
    return [...target];
  }
  return [target as EntityId];
}

function flagIndex(keys: FlaggedEntityKeyNames, flag: string): number {
  return keys.flags.findIndex((item) => item.flag === flag);
}

export function addFlaggedEntitiesToState(
  state: object,
  entities: readonly any[],
  config: RuntimeConfig,
  where: 'append' | 'prepend',
): Record<string, unknown> {
  const keys = getFlaggedEntityKeys(config);
  const draft = load(state, keys);
  insertEntities(draft, entities, selectIdOf(config), where);
  return commit(draft, keys);
}

export function setFlaggedEntitiesInState(
  state: object,
  entities: readonly any[],
  config: RuntimeConfig,
): Record<string, unknown> {
  const keys = getFlaggedEntityKeys(config);
  const draft = load(state, keys);
  setEntities(draft, entities, selectIdOf(config));
  return commit(draft, keys);
}

export function upsertFlaggedEntitiesInState(
  state: object,
  entities: readonly any[],
  config: RuntimeConfig,
): Record<string, unknown> {
  const keys = getFlaggedEntityKeys(config);
  const draft = load(state, keys);
  upsertEntities(draft, entities, selectIdOf(config));
  return commit(draft, keys);
}

export function replaceFlaggedEntitiesInState(
  state: object,
  entities: readonly any[],
  config: RuntimeConfig,
  keepFlags: boolean,
): Record<string, unknown> {
  const keys = getFlaggedEntityKeys(config);
  const draft = load(state, keys);
  replaceAll(draft, entities, selectIdOf(config), keepFlags);
  return commit(draft, keys);
}

export function updateFlaggedEntitiesInState(
  state: object,
  target: EntityId[] | ((entity: any) => boolean),
  changes: EntityChanges<any>,
  config: RuntimeConfig,
): Record<string, unknown> {
  const keys = getFlaggedEntityKeys(config);
  const draft = load(state, keys);
  applyUpdates(
    draft,
    resolveUpdateIds(target, draft),
    changes,
    selectIdOf(config),
  );
  return commit(draft, keys);
}

export function removeFlaggedEntitiesFromState(
  state: object,
  target: EntityId[] | ((entity: any) => boolean),
  config: RuntimeConfig,
): Record<string, unknown> {
  const keys = getFlaggedEntityKeys(config);
  const draft = load(state, keys);
  const ids =
    typeof target === 'function'
      ? draft.ids.filter((id) => target(draft.entityMap[id]))
      : target;
  removeIds(draft, ids);
  return commit(draft, keys);
}

export function removeAllFlaggedEntitiesFromState(
  state: object,
  config: RuntimeConfig,
): Record<string, unknown> {
  const keys = getFlaggedEntityKeys(config);
  const draft = load(state, keys);
  const flagsEmpty = draft.flagIds.every((ids) => ids.length === 0);
  if (draft.ids.length === 0 && flagsEmpty) {
    return {};
  }
  draft.entityMap = {};
  draft.ids = [];
  draft.mapChanged = true;
  draft.idsChanged = true;
  for (let index = 0; index < draft.flagIds.length; index++) {
    if (draft.flagIds[index].length > 0) {
      draft.flagIds[index] = [];
      draft.flagChanged[index] = true;
    }
  }
  return commit(draft, keys);
}

export function updateFlagOnState(
  state: object,
  flag: string,
  config: RuntimeConfig,
  update: (draft: Draft, index: number) => void,
): Record<string, unknown> {
  const keys = getFlaggedEntityKeys(config);
  const index = flagIndex(keys, flag);
  if (index < 0) {
    return {};
  }
  const draft = load(state, keys);
  update(draft, index);
  return commit(draft, keys);
}

export function flagIdsInState(
  state: object,
  flag: string,
  target: FlagTarget,
  config: RuntimeConfig,
): Record<string, unknown> {
  return updateFlagOnState(state, flag, config, (draft, index) => {
    const have = new Set(draft.flagIds[index]);
    const inCollection = new Set(draft.ids);
    const next = draft.flagIds[index].slice();
    let changed = false;
    for (const id of resolveFlagTarget(target, draft)) {
      if (!inCollection.has(id) || have.has(id)) {
        continue;
      }
      have.add(id);
      next.push(id);
      changed = true;
    }
    if (changed) {
      draft.flagIds[index] = next;
      draft.flagChanged[index] = true;
    }
  });
}

export function unflagIdsInState(
  state: object,
  flag: string,
  target: FlagTarget,
  config: RuntimeConfig,
): Record<string, unknown> {
  return updateFlagOnState(state, flag, config, (draft, index) => {
    const remove = new Set<EntityId>();
    const have = new Set(draft.flagIds[index]);
    for (const id of resolveFlagTarget(target, draft)) {
      if (have.has(id)) {
        remove.add(id);
      }
    }
    if (remove.size === 0) {
      return;
    }
    draft.flagIds[index] = draft.flagIds[index].filter((id) => !remove.has(id));
    draft.flagChanged[index] = true;
  });
}

export function toggleFlagInState(
  state: object,
  flag: string,
  target: FlagTarget,
  config: RuntimeConfig,
): Record<string, unknown> {
  return updateFlagOnState(state, flag, config, (draft, index) => {
    const inCollection = new Set(draft.ids);
    const membership = new Set(draft.flagIds[index]);
    const seen = new Set<EntityId>();
    let changed = false;
    const resolved = resolveFlagTarget(target, draft);
    for (const id of resolved) {
      if (seen.has(id) || !inCollection.has(id)) {
        continue;
      }
      seen.add(id);
      if (membership.has(id)) {
        membership.delete(id);
      } else {
        membership.add(id);
      }
      changed = true;
    }
    if (!changed) {
      return;
    }
    const next: EntityId[] = [];
    for (const id of draft.flagIds[index]) {
      if (membership.has(id)) {
        next.push(id);
        membership.delete(id);
      }
    }
    for (const id of resolved) {
      if (membership.has(id)) {
        next.push(id);
        membership.delete(id);
      }
    }
    draft.flagIds[index] = next;
    draft.flagChanged[index] = true;
  });
}

export function flagAllInState(
  state: object,
  flag: string,
  config: RuntimeConfig,
): Record<string, unknown> {
  return updateFlagOnState(state, flag, config, (draft, index) => {
    const have = new Set(draft.flagIds[index]);
    const next = draft.flagIds[index].slice();
    let changed = false;
    for (const id of draft.ids) {
      if (have.has(id)) {
        continue;
      }
      have.add(id);
      next.push(id);
      changed = true;
    }
    if (changed) {
      draft.flagIds[index] = next;
      draft.flagChanged[index] = true;
    }
  });
}

export function unflagAllInState(
  state: object,
  flag: string,
  config: RuntimeConfig,
): Record<string, unknown> {
  return updateFlagOnState(state, flag, config, (draft, index) => {
    if (draft.flagIds[index].length === 0) {
      return;
    }
    draft.flagIds[index] = [];
    draft.flagChanged[index] = true;
  });
}

export function clearFlagsInState(
  state: object,
  config: RuntimeConfig,
): Record<string, unknown> {
  const keys = getFlaggedEntityKeys(config);
  const draft = load(state, keys);
  for (let index = 0; index < draft.flagIds.length; index++) {
    if (draft.flagIds[index].length > 0) {
      draft.flagIds[index] = [];
      draft.flagChanged[index] = true;
    }
  }
  return commit(draft, keys);
}
