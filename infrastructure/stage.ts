// Every stage-dependent decision lives here, so the rest of infrastructure/ never
// compares stage names itself.

const SHARED_STAGES = ["dev", "prod"];

/**
 * True for dev and prod, which are long-lived and own the shared resources in
 * global/. Every other stage is a preview: it borrows dev's shared resources and
 * must clean up fully.
 *
 * Takes the stage as input because sst.config.ts calls it in app(), before
 * $app exists.
 */
export function isSharedStage(stage: string): boolean {
  return SHARED_STAGES.includes(stage);
}

/**
 * dev and prod keep old versions as a record of what shipped, and so a version
 * number is never reused. Previews delete theirs. Only call this from run().
 */
export function shouldRetainVersions(): boolean {
  return isSharedStage($app.stage);
}
