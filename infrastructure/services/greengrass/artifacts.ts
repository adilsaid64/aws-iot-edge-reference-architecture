// Bucket for the zip of each Greengrass component. Devices download from it.
export const greengrassArtifacts = new sst.aws.Bucket("GreengrassArtifacts");
