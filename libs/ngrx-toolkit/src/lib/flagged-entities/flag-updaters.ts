import { PartialStateUpdater } from '@ngrx/signals';
import { EntityId } from '@ngrx/signals/entities';
import {
  clearFlagsInState,
  flagAllInState,
  flagIdsInState,
  FlagTarget,
  toggleFlagInState,
  unflagAllInState,
  unflagIdsInState,
} from './helpers';
import {
  EntityOf,
  FlaggedEntityConfigConstraint,
  FlaggedEntityState,
  FlagOf,
} from './models';

type Updater<Config> = PartialStateUpdater<FlaggedEntityState<Config>>;

function asUpdater<Config>(
  update: (state: object) => Record<string, unknown>,
): Updater<Config> {
  return update as unknown as Updater<Config>;
}

type Target<Config> =
  | EntityId
  | readonly EntityId[]
  | ((entity: EntityOf<Config>) => boolean);

export function flagEntities<Config extends FlaggedEntityConfigConstraint>(
  flag: FlagOf<Config>,
  target: Target<Config>,
  config: Config,
): Updater<Config> {
  return asUpdater((state) =>
    flagIdsInState(state, flag, target as FlagTarget, config),
  );
}

export function unflagEntities<Config extends FlaggedEntityConfigConstraint>(
  flag: FlagOf<Config>,
  target: Target<Config>,
  config: Config,
): Updater<Config> {
  return asUpdater((state) =>
    unflagIdsInState(state, flag, target as FlagTarget, config),
  );
}

export function toggleEntityFlag<Config extends FlaggedEntityConfigConstraint>(
  flag: FlagOf<Config>,
  target: Target<Config>,
  config: Config,
): Updater<Config> {
  return asUpdater((state) =>
    toggleFlagInState(state, flag, target as FlagTarget, config),
  );
}

export function flagAllEntities<Config extends FlaggedEntityConfigConstraint>(
  flag: FlagOf<Config>,
  config: Config,
): Updater<Config> {
  return asUpdater((state) => flagAllInState(state, flag, config));
}

export function unflagAllEntities<Config extends FlaggedEntityConfigConstraint>(
  flag: FlagOf<Config>,
  config: Config,
): Updater<Config> {
  return asUpdater((state) => unflagAllInState(state, flag, config));
}

export function clearAllFlags<Config extends FlaggedEntityConfigConstraint>(
  config: Config,
): Updater<Config> {
  return asUpdater((state) => clearFlagsInState(state, config));
}
