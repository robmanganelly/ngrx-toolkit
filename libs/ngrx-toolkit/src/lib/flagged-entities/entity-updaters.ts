import { PartialStateUpdater } from '@ngrx/signals';
import { EntityId } from '@ngrx/signals/entities';
import {
  addFlaggedEntitiesToState,
  removeAllFlaggedEntitiesFromState,
  removeFlaggedEntitiesFromState,
  replaceFlaggedEntitiesInState,
  setFlaggedEntitiesInState,
  updateFlaggedEntitiesInState,
  upsertFlaggedEntitiesInState,
} from './helpers';
import {
  EntityOf,
  FlaggedEntityChanges,
  FlaggedEntityConfigConstraint,
  FlaggedEntityState,
} from './models';

type Updater<Config> = PartialStateUpdater<FlaggedEntityState<Config>>;

function asUpdater<Config>(
  update: (state: object) => Record<string, unknown>,
): Updater<Config> {
  return update as unknown as Updater<Config>;
}

export function addFlaggedEntity<Config extends FlaggedEntityConfigConstraint>(
  entity: EntityOf<Config>,
  config: Config,
): Updater<Config> {
  return asUpdater((state) =>
    addFlaggedEntitiesToState(state, [entity], config, 'append'),
  );
}

export function addFlaggedEntities<
  Config extends FlaggedEntityConfigConstraint,
>(entities: readonly EntityOf<Config>[], config: Config): Updater<Config> {
  return asUpdater((state) =>
    addFlaggedEntitiesToState(state, entities, config, 'append'),
  );
}

export function prependFlaggedEntity<
  Config extends FlaggedEntityConfigConstraint,
>(entity: EntityOf<Config>, config: Config): Updater<Config> {
  return asUpdater((state) =>
    addFlaggedEntitiesToState(state, [entity], config, 'prepend'),
  );
}

export function prependFlaggedEntities<
  Config extends FlaggedEntityConfigConstraint,
>(entities: readonly EntityOf<Config>[], config: Config): Updater<Config> {
  return asUpdater((state) =>
    addFlaggedEntitiesToState(state, entities, config, 'prepend'),
  );
}

export function setFlaggedEntity<Config extends FlaggedEntityConfigConstraint>(
  entity: EntityOf<Config>,
  config: Config,
): Updater<Config> {
  return asUpdater((state) =>
    setFlaggedEntitiesInState(state, [entity], config),
  );
}

export function setFlaggedEntities<
  Config extends FlaggedEntityConfigConstraint,
>(entities: readonly EntityOf<Config>[], config: Config): Updater<Config> {
  return asUpdater((state) =>
    setFlaggedEntitiesInState(state, entities, config),
  );
}

export function setAllFlaggedEntities<
  Config extends FlaggedEntityConfigConstraint,
>(entities: readonly EntityOf<Config>[], config: Config): Updater<Config> {
  return asUpdater((state) =>
    replaceFlaggedEntitiesInState(state, entities, config, false),
  );
}

export function refreshAllFlaggedEntities<
  Config extends FlaggedEntityConfigConstraint,
>(entities: readonly EntityOf<Config>[], config: Config): Updater<Config> {
  return asUpdater((state) =>
    replaceFlaggedEntitiesInState(state, entities, config, true),
  );
}

export function upsertFlaggedEntity<
  Config extends FlaggedEntityConfigConstraint,
>(entity: EntityOf<Config>, config: Config): Updater<Config> {
  return asUpdater((state) =>
    upsertFlaggedEntitiesInState(state, [entity], config),
  );
}

export function upsertFlaggedEntities<
  Config extends FlaggedEntityConfigConstraint,
>(entities: readonly EntityOf<Config>[], config: Config): Updater<Config> {
  return asUpdater((state) =>
    upsertFlaggedEntitiesInState(state, entities, config),
  );
}

export function updateFlaggedEntity<
  Config extends FlaggedEntityConfigConstraint,
>(
  update: {
    id: EntityId;
    changes: FlaggedEntityChanges<EntityOf<Config>, Config>;
  },
  config: Config,
): Updater<Config> {
  return asUpdater((state) =>
    updateFlaggedEntitiesInState(state, [update.id], update.changes, config),
  );
}

export function updateFlaggedEntities<
  Config extends FlaggedEntityConfigConstraint,
>(
  update:
    | {
        ids: EntityId[];
        changes: FlaggedEntityChanges<EntityOf<Config>, Config>;
      }
    | {
        predicate: (entity: EntityOf<Config>) => boolean;
        changes: FlaggedEntityChanges<EntityOf<Config>, Config>;
      },
  config: Config,
): Updater<Config> {
  const target = 'ids' in update ? update.ids : update.predicate;
  return asUpdater((state) =>
    updateFlaggedEntitiesInState(state, target, update.changes, config),
  );
}

export function updateAllFlaggedEntities<
  Config extends FlaggedEntityConfigConstraint,
>(
  changes: FlaggedEntityChanges<EntityOf<Config>, Config>,
  config: Config,
): Updater<Config> {
  return asUpdater((state) =>
    updateFlaggedEntitiesInState(
      state,
      (entity) => entity !== undefined,
      changes,
      config,
    ),
  );
}

export function removeFlaggedEntity<
  Config extends FlaggedEntityConfigConstraint,
>(id: EntityId, config: Config): Updater<Config> {
  return asUpdater((state) =>
    removeFlaggedEntitiesFromState(state, [id], config),
  );
}

export function removeFlaggedEntities<
  Config extends FlaggedEntityConfigConstraint,
>(
  target: EntityId[] | ((entity: EntityOf<Config>) => boolean),
  config: Config,
): Updater<Config> {
  return asUpdater((state) =>
    removeFlaggedEntitiesFromState(state, target, config),
  );
}

export function removeAllFlaggedEntities<
  Config extends FlaggedEntityConfigConstraint,
>(config: Config): Updater<Config> {
  return asUpdater((state) => removeAllFlaggedEntitiesFromState(state, config));
}
