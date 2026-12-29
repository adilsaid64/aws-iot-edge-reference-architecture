import { shouldRetainVersions } from "../../stage";
import { helloWorld } from "./components";

// Keep in step with the version installed in the device image.
const NUCLEUS_VERSION = "2.19.0";

// One group per stage, so a preview never reaches a dev or prod device.
export const edgeDeviceGroup = new aws.iot.ThingGroup("EdgeDeviceGroup", {
  name: `edge-${$app.stage}`,
});

export const greengrassDeployment = new awsnative.greengrassv2.Deployment(
  "GreengrassDeployment",
  {
    deploymentName: `edge-${$app.stage}`,
    targetArn: edgeDeviceGroup.arn,
    // The full list: devices remove anything left out.
    components: {
      "aws.greengrass.Nucleus": { componentVersion: NUCLEUS_VERSION },
      [helloWorld.componentName]: { componentVersion: helloWorld.version },
    },
    // A device that fails an update restores itself, so it can receive the fix.
    deploymentPolicies: { failureHandlingPolicy: "ROLLBACK" },
    iotJobConfiguration: {
      // Slow on purpose, so a bad version is caught before it reaches everyone.
      jobExecutionsRolloutConfig: { maximumPerMinute: 1 },
      // A device that hangs counts as failed.
      timeoutConfig: { inProgressTimeoutInMinutes: 15 },
      // Stop the rollout once 25% of updated devices have failed.
      abortConfig: {
        criteriaList: [
          {
            action: "CANCEL",
            failureType: "ALL",
            minNumberOfExecutedThings: 1,
            thresholdPercentage: 25,
          },
        ],
      },
    },
  },
  { retainOnDelete: shouldRetainVersions() },
);
