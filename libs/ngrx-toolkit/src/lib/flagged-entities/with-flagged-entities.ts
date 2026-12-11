import { computed, Signal } from '@angular/core';
import {
  EmptyFeatureResult,
  SignalStoreFeature,
  signalStoreFeature,
  withComputed,
  withProps,
  withState,
} from '@ngrx/signals';
import { EntityId, EntityMap } from '@ngrx/signals/entities';
import { isDevMode } from '../immutable-state/is-dev-mode';
import { assertFlaggedEntityConfig } from './config';
import { getFlaggedEntityStateKeys, getFlagStateKeys } from './keys';
import {
  AnyFlaggedEntityConfig,
  FlaggedEntityProps,
  FlaggedEntityState,
} from './models';

/**
 * @description
 *
 * Owns an entity collection and a closed set of boolean flags per entity,
 * such as `selected` or `dirty`. Pass the object created by
 * {@link flaggedEntityConfig}.
 *
 * Adds the state `flaggedEntityMap`, `flaggedIds`, and `{flag}FlagIds` per
 * flag, and the computed `flaggedEntities` and `{flag}FlagMap` per flag.
 * With a collection, every member is prefixed: `todoFlaggedIds`,
 * `todoSelectedFlagIds`.
 *
 * Write through the flagged-entity updaters. They keep flags in step with
 * the collection, so removing an entity clears its flags in the same
 * `patchState`. The `@ngrx/signals/entities` updaters do not apply to this
 * collection.
 *
 * @usageNotes
 *
 * ```ts
 * const todoConfig = flaggedEntityConfig({
 *   entity: type<Todo>(),
 *   flags: ['selected', 'dirty'],
 *   collection: 'todo',
 * });
 *
 * export const TodoStore = signalStore(
 *   withFlaggedEntities(todoConfig),
 *   withMethods((store) => ({
 *     toggle(id: number): void {
 *       patchState(store, toggleEntityFlag('selected', id, todoConfig));
 *     },
 *     removeSelected(): void {
 *       patchState(
 *         store,
 *         removeFlaggedEntities(store.todoSelectedFlagIds(), todoConfig),
 *       );
 *     },
 *   })),
 * );
 * ```
 */
export function withFlaggedEntities<Config extends AnyFlaggedEntityConfig>(
  config: Config,
): SignalStoreFeature<
  EmptyFeatureResult,
  EmptyFeatureResult & {
    state: FlaggedEntityState<Config>;
    props: FlaggedEntityProps<Config>;
  }
>;
export function withFlaggedEntities(
  config: AnyFlaggedEntityConfig,
): SignalStoreFeature {
  assertFlaggedEntityConfig(config);
  const { entityMapKey, idsKey, entitiesKey } =
    getFlaggedEntityStateKeys(config);
  const flagKeys = config.flags.map((flag) => getFlagStateKeys(config, flag));

  return signalStoreFeature(
    // Decided when the store is defined, so production stores skip the check.
    isDevMode()
      ? withUniqueMembers([
          entityMapKey,
          idsKey,
          entitiesKey,
          ...flagKeys.flatMap(({ flagIdsKey, flagMapKey }) => [
            flagIdsKey,
            flagMapKey,
          ]),
        ])
      : noCheck,
    withState(() => {
      const state: Record<string, EntityMap<unknown> | EntityId[]> = {
        [entityMapKey]: {},
        [idsKey]: [],
      };
      for (const { flagIdsKey } of flagKeys) {
        state[flagIdsKey] = [];
      }
      return state;
    }),
    withComputed((store: Record<string, Signal<unknown>>) => {
      const entityMap = store[entityMapKey] as Signal<EntityMap<unknown>>;
      const ids = store[idsKey] as Signal<EntityId[]>;
      const props: Record<string, Signal<unknown>> = {
        [entitiesKey]: computed(() => {
          const entities = entityMap();
          return ids().map((id) => entities[id]);
        }),
      };
      for (const { flagIdsKey, flagMapKey } of flagKeys) {
        const flagIds = store[flagIdsKey] as Signal<EntityId[]>;
        props[flagMapKey] = computed(() => {
          const entities = entityMap();
          const flaggedEntities: EntityMap<unknown> = {};
          for (const id of flagIds()) {
            flaggedEntities[id] = entities[id];
          }
          return flaggedEntities;
        });
      }
      return props;
    }),
  );
}

const noCheck: SignalStoreFeature<EmptyFeatureResult, EmptyFeatureResult> = (
  store,
) => store;

/**
 * Dev-mode guard: throws if the store already has one of `memberKeys`. Two
 * flagged collections can generate the same member, for example collection
 * `a` with flag `bC` and collection `aB` with flag `c` (`aBCFlagIds`), and
 * would then share one flag array.
 */
function withUniqueMembers(
  memberKeys: readonly string[],
): SignalStoreFeature<EmptyFeatureResult, EmptyFeatureResult> {
  return withProps((store: Record<string, unknown>) => {
    const takenKey = memberKeys.find((key) => Object.hasOwn(store, key));
    if (takenKey !== undefined) {
      throw new Error(
        `@ngrx-toolkit/core: withFlaggedEntities cannot add member "${takenKey}": the store already has a member with that name. Rename the collection or the flag.`,
      );
    }
    return {};
  });
}
