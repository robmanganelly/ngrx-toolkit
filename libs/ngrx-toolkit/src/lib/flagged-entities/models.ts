import { Signal } from '@angular/core';
import { PartialStateUpdater } from '@ngrx/signals';
import {
  EntityChanges,
  EntityId,
  EntityMap,
  SelectEntityId,
} from '@ngrx/signals/entities';
import { Prettify } from '../shared/prettify';

/**
 * Config object created by {@link flaggedEntityConfig} and passed to
 * {@link withFlaggedEntities} and to every flagged-entity updater.
 */
export type FlaggedEntityConfig<
  Entity,
  Flag extends string,
  Collection extends string | undefined = undefined,
> = {
  entity: Entity;
  flags: readonly [Flag, ...Flag[]];
  collection?: Collection;
  selectId?: SelectEntityId<Entity>;
};

/**
 * Widest config shape. Public functions constrain their `Config` type
 * parameter with it.
 */
export type AnyFlaggedEntityConfig = {
  entity: unknown;
  flags: readonly [string, ...string[]];
  collection?: string;
  selectId?: SelectEntityId<never>;
};

/** Union of the flag names declared on a config. */
export type FlagOf<Config extends AnyFlaggedEntityConfig> =
  Config['flags'][number];

export type EntityOf<Config extends AnyFlaggedEntityConfig> = Config['entity'];

/**
 * Rejects flag names that start with an uppercase letter (`Selected` and
 * `selected` would generate the same members) or with `_` (a private member
 * without a collection, a public one with it).
 */
type FlagName<Flag extends string> = Flag extends `_${string}`
  ? never
  : Flag extends Uncapitalize<Flag>
    ? Flag
    : never;

export type ValidFlagNames<Flags extends readonly string[]> = {
  [K in keyof Flags]: FlagName<Flags[K]>;
};

type CollectionOf<Config extends AnyFlaggedEntityConfig> = [
  Exclude<Config['collection'], undefined>,
] extends [never]
  ? undefined
  : Exclude<Config['collection'], undefined>;

type MemberKey<
  Collection extends string | undefined,
  Name extends string,
> = Collection extends string ? `${Collection}${Capitalize<Name>}` : Name;

/** State slices of a flagged collection. */
export type FlaggedEntityState<Config extends AnyFlaggedEntityConfig> =
  Prettify<
    {
      [K in MemberKey<CollectionOf<Config>, 'flaggedEntityMap'>]: EntityMap<
        EntityOf<Config>
      >;
    } & {
      [K in MemberKey<CollectionOf<Config>, 'flaggedIds'>]: EntityId[];
    } & {
      [Flag in FlagOf<Config> as MemberKey<
        CollectionOf<Config>,
        `${Flag}FlagIds`
      >]: EntityId[];
    }
  >;

/** Computed members of a flagged collection. */
export type FlaggedEntityProps<Config extends AnyFlaggedEntityConfig> =
  Prettify<
    {
      [K in MemberKey<CollectionOf<Config>, 'flaggedEntities'>]: Signal<
        EntityOf<Config>[]
      >;
    } & {
      [Flag in FlagOf<Config> as MemberKey<
        CollectionOf<Config>,
        `${Flag}FlagMap`
      >]: Signal<EntityMap<EntityOf<Config>>>;
    }
  >;

/**
 * `changes` of the update updaters. With the default `selectId`
 * (`entity.id`), `id` cannot be changed.
 */
export type FlaggedEntityChanges<Config extends AnyFlaggedEntityConfig> =
  Config extends { selectId: SelectEntityId<never> }
    ? EntityChanges<EntityOf<Config>>
    :
        | Partial<Omit<EntityOf<Config>, 'id'>>
        | ((entity: EntityOf<Config>) => Partial<Omit<EntityOf<Config>, 'id'>>);

export type FlaggedEntityPredicate<Config extends AnyFlaggedEntityConfig> = (
  entity: EntityOf<Config>,
) => boolean;

/** An id, a list of ids, or a predicate over the collection's entities. */
export type FlaggedEntityTarget<Config extends AnyFlaggedEntityConfig> =
  | EntityId
  | readonly EntityId[]
  | FlaggedEntityPredicate<Config>;

export type FlaggedEntityUpdater<Config extends AnyFlaggedEntityConfig> =
  PartialStateUpdater<FlaggedEntityState<Config>>;
