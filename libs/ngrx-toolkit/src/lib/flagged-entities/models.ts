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

/** Union of the characters of `S`. */
type CharOf<S extends string> = S extends `${infer Char}${infer Rest}`
  ? Char | CharOf<Rest>
  : never;

type LowercaseLetter = CharOf<'abcdefghijklmnopqrstuvwxyz'>;
type IdentifierChar =
  | LowercaseLetter
  | Uppercase<LowercaseLetter>
  | CharOf<'0123456789_$'>;

type IsIdentifierTail<Rest extends string> =
  Rest extends `${infer Char}${infer Tail}`
    ? Char extends IdentifierChar
      ? IsIdentifierTail<Tail>
      : false
    : true;

/**
 * Type counterpart of the dev-mode regex `/^[a-z$][a-zA-Z0-9_$]*$/`: a flag
 * name is a JavaScript identifier, so every member works with dot access, and
 * it starts with a lowercase letter or `$`. That rules out a leading uppercase
 * letter (`Selected` and `selected` would generate the same members), a
 * leading `_` (a private member without a collection, a public one with it),
 * a leading digit, spaces, `-`, and `''`.
 */
type FlagName<Flag extends string> = string extends Flag
  ? Flag
  : Flag extends `${infer First}${infer Rest}`
    ? First extends LowercaseLetter | '$'
      ? IsIdentifierTail<Rest> extends true
        ? Flag
        : never
      : never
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
 * `changes` of the update updaters: NgRx's `EntityChanges` of the entity.
 * An update that would change the id is skipped at runtime.
 */
export type FlaggedEntityChanges<Config extends AnyFlaggedEntityConfig> =
  EntityChanges<EntityOf<Config>>;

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
