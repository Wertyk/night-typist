import type { EffectKeyResult } from "@night-typist/domain";

/** Placeholder until the night shift use cases land; it only proves the layer compiles. */
export type ApplicationPlaceholder = {
  readonly layer: "application";
  readonly describe: (result: EffectKeyResult) => string;
};
