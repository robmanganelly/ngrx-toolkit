import { Signal } from '@angular/core';
import {
  EntityChanges,
  EntityId,
  EntityMap,
  SelectEntityId,
} from '@ngrx/signals/entities';
import { Prettify } from '../shared/prettify';

/**
 * A flag name starts with a lowercase letter or `$`, not with an uppercase
 * letter or `_`. `F extends Uncapitalize<F>` rejects `Selected`.
 * `F extends \`_${string}\`` rejects `_archived`.
 */
export type FlagName<F extends string> =
  F extends Uncapitalize<F> ? (F extends `_${string}` ? never : F) : never;

/** Checks each element of a flag tuple. Array members that are not names stay as they are. */
export type EnforceFlagNames<F extends readonly string[]> = {
  [K in keyof F]: F[K] extends string ? FlagName<F[K]> : F[K];
};

/**
 * Config object carried by {@link flaggedEntityConfig} and passed to
 * {@link withFlaggedEntities} and every updater.
 */
export type FlaggedEntityConfig<
  E,
  F extends string,
  C extends string | undefined = undefined,
> = {
  entity: E;
  flags: readonly [FlagName<F>, ...FlagName<F>[]];
  collection?: C;
  selectId?: SelectEntityId<E>;
};

/** Union of the flag names declared on a config. */
export type FlagOf<Config extends { flags: readonly string[] }> =
  Config['flags'][number];

/** Widest config constraint used by updater generics. */
export type FlaggedEntityConfigConstraint = FlaggedEntityConfig<
  unknown,
  string,
  string | undefined
>;

export type EntityOf<Config> = Config extends { entity: infer E } ? E : never;

/**
 * Collection prefix. A required `collection: 'todo'` stays `'todo'`.
 * A missing collection stays `undefined` (unprefixed members).
 */
type CollectionName<Config> = [Config] extends [{ collection: infer C }]
  ? [C] extends [string]
    ? C
    : undefined
  : undefined;

type MemberName<
  C extends string | undefined,
  Rest extends string,
> = C extends string ? `${C}${Rest}` : Uncapitalize<Rest>;

type EntityMapKey<C extends string | undefined> = MemberName<
  C,
  'FlaggedEntityMap'
>;
type IdsKey<C extends string | undefined> = MemberName<C, 'FlaggedIds'>;
type EntitiesKey<C extends string | undefined> = MemberName<
  C,
  'FlaggedEntities'
>;
type FlagIdsKey<C extends string | undefined, F extends string> = MemberName<
  C,
  `${Capitalize<F>}FlagIds`
>;
type FlagMapKey<C extends string | undefined, F extends string> = MemberName<
  C,
  `${Capitalize<F>}FlagMap`
>;

type EntityStateFor<E, C extends string | undefined> = {
  [K in EntityMapKey<C>]: EntityMap<E>;
} & {
  [K in IdsKey<C>]: EntityId[];
};

type FlagIdsStateFor<F extends string, C extends string | undefined> = {
  [K in F as FlagIdsKey<C, K>]: EntityId[];
};

type EntitiesPropFor<E, C extends string | undefined> = {
  [K in EntitiesKey<C>]: Signal<E[]>;
};

type FlagMapPropsFor<E, F extends string, C extends string | undefined> = {
  [K in F as FlagMapKey<C, K>]: Signal<EntityMap<E>>;
};

/** State slices for a flagged collection, keyed by the naming rules. */
export type FlaggedEntityState<Config> =
  Config extends FlaggedEntityConfig<infer E, infer F, string | undefined>
    ? Prettify<
        EntityStateFor<E, CollectionName<Config>> &
          FlagIdsStateFor<F & string, CollectionName<Config>>
      >
    : never;

/** Computed members for a flagged collection. */
export type FlaggedEntityProps<Config> =
  Config extends FlaggedEntityConfig<infer E, infer F, string | undefined>
    ? Prettify<
        EntitiesPropFor<E, CollectionName<Config>> &
          FlagMapPropsFor<E, F & string, CollectionName<Config>>
      >
    : never;

/**
 * `changes` for an update. The default `selectId` (`entity.id`) cannot
 * change `id`. A custom `selectId` uses NgRx `EntityChanges`.
 */
export type FlaggedEntityChanges<E, Config> = Config extends {
  selectId: SelectEntityId<E>;
}
  ? EntityChanges<E>
  : Partial<Omit<E, 'id'>> | ((entity: E) => Partial<Omit<E, 'id'>>);
