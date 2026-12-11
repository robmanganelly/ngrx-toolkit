import { capitalize } from '../with-data-service';

export type FlagStateKeys = {
  flagIdsKey: string;
  flagMapKey: string;
};

export type FlaggedEntityStateKeys = {
  entityMapKey: string;
  idsKey: string;
  entitiesKey: string;
  flagIdsKeys: string[];
};

function getMemberKey(collection: string | undefined, name: string): string {
  return collection === undefined ? name : `${collection}${capitalize(name)}`;
}

/**
 * Runtime counterpart of the member names in `FlaggedEntityState` and
 * `FlaggedEntityProps`.
 */
export function getFlaggedEntityStateKeys(config: {
  collection?: string;
  flags: readonly string[];
}): FlaggedEntityStateKeys {
  const { collection, flags } = config;
  return {
    entityMapKey: getMemberKey(collection, 'flaggedEntityMap'),
    idsKey: getMemberKey(collection, 'flaggedIds'),
    entitiesKey: getMemberKey(collection, 'flaggedEntities'),
    flagIdsKeys: flags.map((flag) =>
      getMemberKey(collection, `${flag}FlagIds`),
    ),
  };
}

export function getFlagStateKeys(
  config: { collection?: string },
  flag: string,
): FlagStateKeys {
  return {
    flagIdsKey: getMemberKey(config.collection, `${flag}FlagIds`),
    flagMapKey: getMemberKey(config.collection, `${flag}FlagMap`),
  };
}
