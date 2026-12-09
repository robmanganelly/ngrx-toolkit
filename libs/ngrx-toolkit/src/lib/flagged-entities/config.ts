import { EntityId, SelectEntityId } from '@ngrx/signals/entities';
import { isDevMode } from '../immutable-state/is-dev-mode';
import { ValidFlagNames } from './models';

/** Leading lowercase letter or `$`. `_` is allowed after the first character. */
const FLAG_NAME = /^[a-z$][a-zA-Z0-9_$]*$/;

/**
 * @experimental
 * @description
 *
 * Creates the config of a flagged entity collection and ensures strong typing.
 * Declares the entity type, the flag names, an optional collection name, and
 * an optional id selector. Pass the same object to {@link withFlaggedEntities}
 * and, as the last argument, to every flagged-entity updater.
 *
 * Flag names start with a lowercase letter or `$`.
 *
 * @usageNotes
 *
 * ```ts
 * type Todo = { key: string; title: string; done: boolean };
 *
 * const todoConfig = flaggedEntityConfig({
 *   entity: type<Todo>(),
 *   flags: ['selected', 'dirty'],
 *   collection: 'todo',
 *   selectId: (todo) => todo.key,
 * });
 *
 * export const TodoStore = signalStore(withFlaggedEntities(todoConfig));
 * ```
 */
export function flaggedEntityConfig<
  Entity extends { id: EntityId },
  const Flags extends readonly [string, ...string[]],
>(config: {
  entity: Entity;
  flags: Flags & ValidFlagNames<Flags>;
}): { entity: Entity; flags: Flags };
export function flaggedEntityConfig<
  Entity,
  const Flags extends readonly [string, ...string[]],
>(config: {
  entity: Entity;
  flags: Flags & ValidFlagNames<Flags>;
  selectId: SelectEntityId<NoInfer<Entity>>;
}): { entity: Entity; flags: Flags; selectId: SelectEntityId<Entity> };
export function flaggedEntityConfig<
  Entity extends { id: EntityId },
  const Flags extends readonly [string, ...string[]],
  const Collection extends string,
>(config: {
  entity: Entity;
  flags: Flags & ValidFlagNames<Flags>;
  collection: Collection;
}): { entity: Entity; flags: Flags; collection: Collection };
export function flaggedEntityConfig<
  Entity,
  const Flags extends readonly [string, ...string[]],
  const Collection extends string,
>(config: {
  entity: Entity;
  flags: Flags & ValidFlagNames<Flags>;
  collection: Collection;
  selectId: SelectEntityId<NoInfer<Entity>>;
}): {
  entity: Entity;
  flags: Flags;
  collection: Collection;
  selectId: SelectEntityId<Entity>;
};
export function flaggedEntityConfig<
  Config extends { flags: readonly string[]; collection?: string },
>(config: Config): Config {
  assertFlaggedEntityConfig(config);
  return config;
}

/**
 * Dev-mode checks shared by {@link flaggedEntityConfig} and
 * {@link withFlaggedEntities}, which also receives configs built by hand.
 */
export function assertFlaggedEntityConfig(config: {
  flags: readonly string[];
  collection?: string;
}): void {
  if (!isDevMode()) {
    return;
  }

  if (config.flags.length === 0) {
    throw new Error(
      '@ngrx-toolkit/core: withFlaggedEntities `flags` must contain at least one flag name.',
    );
  }

  const flags = new Set<string>();
  for (const flag of config.flags) {
    if (!FLAG_NAME.test(flag)) {
      throw new Error(
        `@ngrx-toolkit/core: withFlaggedEntities flag name "${flag}" is not a valid identifier.`,
      );
    }
    if (flags.has(flag)) {
      throw new Error(
        `@ngrx-toolkit/core: withFlaggedEntities duplicate flag name "${flag}".`,
      );
    }
    flags.add(flag);
  }

  if (config.collection === '') {
    throw new Error(
      '@ngrx-toolkit/core: withFlaggedEntities `collection` must be a non-empty string.',
    );
  }
}
