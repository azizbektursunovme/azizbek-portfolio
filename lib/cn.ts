import { clsx, type ClassValue } from "clsx";

/** Joins class names. Nothing is merged: where two would set the same thing, only one of them may be passed. */
export const cn = (...inputs: ClassValue[]) => clsx(inputs);
