import { z } from 'zod';

export const SetFlagRequestSchema = z.object({ enabled: z.boolean() }).strict();

export type SetFlagRequest = z.infer<typeof SetFlagRequestSchema>;
