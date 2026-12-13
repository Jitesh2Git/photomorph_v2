import type { Db, Document } from "mongodb";

// One numbered setup step, like a SQL migration. Never edit a step that has
// already run anywhere: add a new one instead.
export type SetupStep = {
  version: number;
  name: string;
  up: (db: Db) => Promise<void>;
};

// Creates the collection with this validator, or replaces the validator if the
// collection already exists (Better Auth creates its own collections on first use).
export const setValidator = async (db: Db, name: string, schema: Document) => {
  const options = {
    validator: { $jsonSchema: schema },
    validationLevel: "strict",
    validationAction: "error",
  } as const;
  const exists = (await db.listCollections({ name }, { nameOnly: true }).toArray()).length > 0;
  if (exists) {
    await db.command({ collMod: name, ...options });
  } else {
    await db.createCollection(name, options);
  }
};
