let sessionGeneration = 0;
let branchGeneration = 0;
let sessionCredentialsActive = false;
let branchContextReady = false;

export function getSessionGeneration(): number {
  return sessionGeneration;
}

/** Starts a new identity boundary and prevents stored credentials being attached mid-transition. */
export function beginSessionTransition(): number {
  sessionCredentialsActive = false;
  sessionGeneration += 1;
  return sessionGeneration;
}

export function activateSessionCredentials(expectedGeneration: number): boolean {
  if (expectedGeneration !== sessionGeneration) return false;
  sessionCredentialsActive = true;
  return true;
}

export function canAttachSessionCredentials(): boolean {
  return sessionCredentialsActive;
}

export function getBranchGeneration(): number {
  return branchGeneration;
}

export function advanceBranchGeneration(): number {
  branchGeneration += 1;
  return branchGeneration;
}

export function beginBranchContextTransition(): number {
  branchContextReady = false;
  branchGeneration += 1;
  return branchGeneration;
}

export function completeBranchContextTransition(expectedGeneration: number): boolean {
  if (expectedGeneration !== branchGeneration) return false;
  branchContextReady = true;
  return true;
}

export function isBranchContextReady(): boolean {
  return branchContextReady;
}
