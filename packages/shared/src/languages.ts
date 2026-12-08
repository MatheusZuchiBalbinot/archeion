import { z } from 'zod';

export type Language = z.infer<typeof languageSchema>;

// The languages the app speaks: the interface, the emails and the summaries.
export const LANGUAGES = ['pt-BR', 'en'] as const;

export const languageSchema = z.enum(LANGUAGES);
