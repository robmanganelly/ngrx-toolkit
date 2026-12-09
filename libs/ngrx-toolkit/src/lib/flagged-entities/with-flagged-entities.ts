import { computed, Signal } from '@angular/core';
import {
  EmptyFeatureResult,
  SignalStoreFeature,
  signalStoreFeature,
  withComputed,
  withState,
} from '@ngrx/signals';
import { EntityId, EntityMap } from '@ngrx/signals/entities';
import { assertFlaggedEntityConfig } from './config';
import { getFlaggedEntityKeys } from './keys';
import {
  FlaggedEntityConfigConstraint,
  FlaggedEntityProps,
  FlaggedEntityState,
} from './models';

/**
 * Signal Store feature that owns an entity collection and a closed set of
 * boolean flags per entity. Pass the object returned by
 * {@link flaggedEntityConfig}.
 */
export function withFlaggedEntities<
  Config extends FlaggedEntityConfigConstraint,
>(
  config: Config,
): SignalStoreFeature<
  EmptyFeatureResult,
  {
    state: FlaggedEntityState<Config>;
    props: FlaggedEntityProps<Config>;
    methods: Record<string, never>;
  }
> {
  assertFlaggedEntityConfig(config);
  const keys = getFlaggedEntityKeys(config);

  return signalStoreFeature(
    withState(() => {
      const state: Record<string, EntityMap<unknown> | EntityId[]> = {
        [keys.entityMapKey]: {},
        [keys.idsKey]: [],
      };
      for (const flag of keys.flags) {
        state[flag.idsKey] = [];
      }
      return state;
    }),
    withComputed((store: Record<string, Signal<unknown>>) => {
      const entityMap = store[keys.entityMapKey] as Signal<EntityMap<unknown>>;
      const ids = store[keys.idsKey] as Signal<EntityId[]>;
      const props: Record<string, Signal<unknown>> = {
        [keys.entitiesKey]: computed(() => ids().map((id) => entityMap()[id])),
      };
      for (const flag of keys.flags) {
        const flagIds = store[flag.idsKey] as Signal<EntityId[]>;
        props[flag.mapKey] = computed(() => {
          const map = entityMap();
          const flagged: EntityMap<unknown> = {};
          for (const id of flagIds()) {
            const entity = map[id];
            if (entity !== undefined) {
              flagged[id] = entity;
            }
          }
          return flagged;
        });
      }
      return props;
    }),
  ) as SignalStoreFeature<
    EmptyFeatureResult,
    {
      state: FlaggedEntityState<Config>;
      props: FlaggedEntityProps<Config>;
      methods: Record<string, never>;
    }
  >;
}
