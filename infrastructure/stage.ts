// Every stage-dependent decision lives here, so the rest of infrastructure/ never
// compares stage names itself.

const SHARED_INFRA_STAGES = ["dev", "prod"];

/**
 * True for dev and prod, which are long-lived and own the shared resources in
 * global/. Every other stage is a preview: it borrows dev's shared resources and
 * must clean up fully.
 *
 * Takes the stage as input because sst.config.ts calls it in app(), before
 * $app exists.
 */
export function isSharedInfra(stage: string): boolean {
  return SHARED_INFRA_STAGES.includes(stage);
}

/**
 * Whether old Greengrass component versions and deployments outlive their
 * Pulumi resource. dev and prod keep them for rollback. Previews delete them,
 * so nothing is left behind when the pull request closes.
 *
 * Reads $app.stage, so only call it from code loaded by run().
 */
export function shouldRetainVersions(): boolean {
  return isSharedInfra($app.stage);
}
