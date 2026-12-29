const SHARED_STAGES = ["dev", "prod"];

/** Every other stage is a disposable preview. */
export function isSharedStage(stage: string): boolean {
  return SHARED_STAGES.includes(stage);
}

/** Previews clean up after themselves. dev and prod keep old versions. */
export function shouldRetainVersions(): boolean {
  return isSharedStage($app.stage);
}
