export type FlagKeyNames = {
  flag: string;
  idsKey: string;
  mapKey: string;
};

export type FlaggedEntityKeyNames = {
  entityMapKey: string;
  idsKey: string;
  entitiesKey: string;
  flags: FlagKeyNames[];
};

function memberName(prefix: string, rest: string): string {
  const raw = `${prefix}${rest}`;
  if (prefix) {
    return raw;
  }
  return raw ? raw.charAt(0).toLowerCase() + raw.slice(1) : raw;
}

function capitalize(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/**
 * The only runtime mapping from a config to member names.
 * Matches the template-literal keys in `models.ts`.
 */
export function getFlaggedEntityKeys(config: {
  collection?: string;
  flags: readonly string[];
}): FlaggedEntityKeyNames {
  const prefix = config.collection ?? '';
  return {
    entityMapKey: memberName(prefix, 'FlaggedEntityMap'),
    idsKey: memberName(prefix, 'FlaggedIds'),
    entitiesKey: memberName(prefix, 'FlaggedEntities'),
    flags: config.flags.map((flag) => ({
      flag,
      idsKey: memberName(prefix, `${capitalize(flag)}FlagIds`),
      mapKey: memberName(prefix, `${capitalize(flag)}FlagMap`),
    })),
  };
}
