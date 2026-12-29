import { DeviceAccess } from "../../lib/device-access";
import { greengrassArtifacts } from "./artifacts";

export const deviceAccess = new DeviceAccess("DeviceAccess", {
  awsPermissions: [
    {
      actions: ["s3:GetObject"],
      resources: [$interpolate`${greengrassArtifacts.arn}/*`],
    },
    // Greengrass checks this before each download.
    {
      actions: ["s3:GetBucketLocation"],
      resources: [greengrassArtifacts.arn],
    },
  ],
});
