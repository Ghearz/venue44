/** Carries what the host already told us (from their plan or these filters) into "Tell us about your event". */
export function tellUs(v: Record<string, string | undefined>) { return new URLSearchParams(Object.entries(v).filter((x): x is [string, string] => Boolean(x[1]))).toString(); }
