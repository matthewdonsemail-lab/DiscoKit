// node:sqlite returns loosely typed rows; these read them as the shape the query selects.
import type { StatementSync } from 'node:sqlite';

export const rows = <T>(stmt: StatementSync, ...params: (string | number | null)[]): T[] => stmt.all(...params) as unknown as T[];
export const row = <T>(stmt: StatementSync, ...params: (string | number | null)[]): T | undefined => stmt.get(...params) as unknown as T | undefined;
