import { createServerOnlyFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

export const connection = createServerOnlyFn(async (): Promise<void> => {
  getRequest(); // Throws when there's no Start request.
});
