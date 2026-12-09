import { isDevMode } from '@angular/core';
import { EntityId, SelectEntityId } from '@ngrx/signals/entities';
import { getFlaggedEntityKeys } from './keys';
import { EnforceFlagNames, FlaggedEntityConfigConstraint } from './models';

/** Leading lowercase or `$`. `_` is allowed only after the first character. */
const FLAG_NAME = /^[a-z$][a-zA-Z0-9_$]*$/;

export function flaggedEntityConfig<
  E extends { id: EntityId },
  const F extends readonly [string, ...string[]],
>(config: { entity: E; flags: F & EnforceFlagNames<F> }): typeof config;
export function flaggedEntityConfig<
  E,
  const F extends readonly [string, ...string[]],
>(config: {
  entity: E;
  flags: F & EnforceFlagNames<F>;
  selectId: SelectEntityId<NoInfer<E>>;
}): typeof config;
export function flaggedEntityConfig<
  E extends { id: EntityId },
  const F extends readonly [string, ...string[]],
  const C extends string,
>(config: {
  entity: E;
  flags: F & EnforceFlagNames<F>;
  collection: C;
}): typeof config;
export function flaggedEntityConfig<
  E,
  const F extends readonly [string, ...string[]],
  const C extends string,
>(config: {
  entity: E;
  flags: F & EnforceFlagNames<F>;
  collection: C;
  selectId: SelectEntityId<NoInfer<E>>;
}): typeof config;
/**
 * Carries the entity type, flag names, optional collection, and optional
 * `selectId` for {@link withFlaggedEntities} and the flagged-entity updaters.
 * Returns the same object.
 */
export function flaggedEntityConfig<
  Config extends FlaggedEntityConfigConstraint,
>(config: Config): Config {
  assertFlaggedEntityConfig(config);
  return config;
}

/** Dev-mode checks for `flaggedEntityConfig` and hand-built configs. */
export function assertFlaggedEntityConfig(config: {
  flags: readonly string[];
  collection?: string;
}): void {
  if (!isDevMode()) {
    return;
  }

  const flags = config.flags;
  if (!flags || flags.length === 0) {
    throw new Error(
      '@ngrx-toolkit/core: withFlaggedEntities `flags` must contain at least one flag name.',
    );
  }

  const seen = new Set<string>();
  for (const flag of flags) {
    if (!FLAG_NAME.test(flag)) {
      throw new Error(
        `@ngrx-toolkit/core: withFlaggedEntities flag name "${flag}" is not a valid identifier.`,
      );
    }
    if (seen.has(flag)) {
      throw new Error(
        `@ngrx-toolkit/core: withFlaggedEntities duplicate flag name "${flag}".`,
      );
    }
    seen.add(flag);
  }

  if (config.collection !== undefined && config.collection.length === 0) {
    throw new Error(
      '@ngrx-toolkit/core: withFlaggedEntities `collection` must be a non-empty string.',
    );
  }

  const keys = getFlaggedEntityKeys(config);
  const members = new Set<string>([
    keys.entityMapKey,
    keys.idsKey,
    keys.entitiesKey,
  ]);
  for (const flag of keys.flags) {
    for (const member of [flag.idsKey, flag.mapKey]) {
      if (members.has(member)) {
        throw new Error(
          `@ngrx-toolkit/core: withFlaggedEntities flag names produce the same member "${member}".`,
        );
      }
      members.add(member);
    }
  }
}
