/** Whether a guard calls next(): English "next", dropped. */
export const usesNext = (text: string) => text.includes("next(");
