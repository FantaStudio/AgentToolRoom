import * as z from 'zod/mini';
import { marketCountSchema } from '../contracts/marketplace';
import {
  gitShaSchema,
  gitSkillSourceFields,
  repositorySchema,
} from '../contracts/skill-management';

const catalogueSkills = z.array(
  z.strictObject({
    path: gitSkillSourceFields.path,
    blob: gitShaSchema,
    name: z.string().check(z.minLength(1), z.maxLength(64)),
    description: z.string().check(z.minLength(1), z.maxLength(2048)),
  }),
);

export const skillCatalogueSchema = z.strictObject({
  version: z.literal(1),
  generatedAt: z.iso.datetime(),
  repositories: z.array(
    z.strictObject({
      repository: repositorySchema,
      commit: gitShaSchema,
      repositoryStars: z.nullable(marketCountSchema),
      skills: catalogueSkills,
    }),
  ),
});

export type SkillCatalogue = z.infer<typeof skillCatalogueSchema>;
