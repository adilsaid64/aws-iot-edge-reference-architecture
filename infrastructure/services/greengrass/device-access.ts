import { greengrassArtifacts } from "./artifacts";

// What a device may do, using only its certificate. No AWS keys on the device.

const { accountId } = aws.getCallerIdentityOutput();
const { region } = aws.getRegionOutput();
const iotArn = $interpolate`arn:aws:iot:${region}:${accountId}`;

/** The AWS role a device borrows to download its component files. */
export const deviceRole = new aws.iam.Role("DeviceRole", {
  assumeRolePolicy: aws.iam.getPolicyDocumentOutput({
    statements: [
      {
        actions: ["sts:AssumeRole"],
        principals: [
          { type: "Service", identifiers: ["credentials.iot.amazonaws.com"] },
        ],
      },
    ],
  }).json,
});

new aws.iam.RolePolicy("DeviceDownloadPolicy", {
  role: deviceRole.id,
  policy: aws.iam.getPolicyDocumentOutput({
    statements: [
      {
        actions: ["s3:GetObject"],
        resources: [$interpolate`${greengrassArtifacts.arn}/*`],
      },
      // Greengrass looks up the bucket's region before each download.
      {
        actions: ["s3:GetBucketLocation"],
        resources: [greengrassArtifacts.arn],
      },
    ],
  }).json,
});

/** Lets a device swap its certificate for short-lived credentials for the role. */
export const deviceRoleAlias = new aws.iot.RoleAlias("DeviceRoleAlias", {
  alias: `edge-${$app.stage}-device`,
  roleArn: deviceRole.arn,
});

// AWS fills this in for each connection, so one policy limits every device to
// its own topics.
const thingName = "${iot:Connection.Thing.ThingName}";
const ownTopics = `$aws/things/${thingName}`;

/** Attached to each device's certificate when it enrols. */
export const deviceIotPolicy = new aws.iot.Policy("DeviceIotPolicy", {
  name: `edge-${$app.stage}-device`,
  policy: $jsonStringify({
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Action: "iot:Connect",
        // Greengrass adds #2, #3 and so on when it needs more connections.
        Resource: [
          $interpolate`${iotArn}:client/${thingName}`,
          $interpolate`${iotArn}:client/${thingName}#*`,
        ],
      },
      {
        Effect: "Allow",
        Action: ["iot:Publish", "iot:Receive"],
        // jobs delivers deployments, shadow reports their progress.
        Resource: [
          $interpolate`${iotArn}:topic/${ownTopics}/jobs/*`,
          $interpolate`${iotArn}:topic/${ownTopics}/shadow/*`,
          $interpolate`${iotArn}:topic/${ownTopics}/greengrass/health/json`,
          $interpolate`${iotArn}:topic/${ownTopics}/greengrassv2/health/json`,
        ],
      },
      {
        Effect: "Allow",
        Action: "iot:Subscribe",
        Resource: [
          $interpolate`${iotArn}:topicfilter/${ownTopics}/jobs/*`,
          $interpolate`${iotArn}:topicfilter/${ownTopics}/shadow/*`,
        ],
      },
      {
        Effect: "Allow",
        Action: "iot:AssumeRoleWithCertificate",
        Resource: deviceRoleAlias.arn,
      },
      {
        Effect: "Allow",
        Action: [
          "greengrass:GetComponentVersionArtifact",
          "greengrass:GetDeploymentConfiguration",
          "greengrass:ListThingGroupsForCoreDevice",
          "greengrass:ResolveComponentCandidates",
        ],
        // As in AWS's minimal policy for Greengrass devices.
        Resource: "*",
      },
    ],
  }),
});
