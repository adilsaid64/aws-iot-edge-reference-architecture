import { DeviceAccess } from "../../lib/device-access";
import { greengrassArtifacts } from "./artifacts";

export const deviceAccess = new DeviceAccess("DeviceAccess", {
  artifactsBucketArn: greengrassArtifacts.arn,
});
