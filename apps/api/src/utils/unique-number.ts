const DEFAULT_ATTEMPTS = 5;

function targetsField(error: unknown, field: string): boolean {
  if (!error || typeof error !== "object" || !("code" in error) || error.code !== "P2002") {
    return false;
  }
  const meta = "meta" in error && error.meta && typeof error.meta === "object" ? error.meta : null;
  const target = meta && "target" in meta ? meta.target : undefined;
  if (Array.isArray(target)) return target.some((entry) => entry === field);
  return typeof target === "string" && target.includes(field);
}

export async function retryUniqueNumber<T>(
  field: string,
  operation: () => Promise<T>,
  attempts = DEFAULT_ATTEMPTS,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!targetsField(error, field) || attempt === attempts) throw error;
    }
  }
  throw lastError;
}
