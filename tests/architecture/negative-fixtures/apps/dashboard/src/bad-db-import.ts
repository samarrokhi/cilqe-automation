// Intentional negative fixture: dashboard importing database driver directly
import { pgSchema } from 'drizzle-orm/pg-core';

export const badDashboardDb = pgSchema;
