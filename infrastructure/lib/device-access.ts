/** AWS fills this in with the device's own name. Use it in IoT permissions. */
export const THING_NAME = "${iot:Connection.Thing.ThingName}";

type Permission = aws.types.input.iam.GetPolicyDocumentStatementArgs;
type IotPermission = Omit<Permission, "resources"> & {
  resources: $util.Input<string>[];
};

interface DeviceAccessArgs {
  /** Bucket with the component files. */
  artifactsBucketArn: $util.Input<string>;
  /** Extra AWS access, such as S3 or DynamoDB. Resources are ARNs. */
  awsPermissions?: Permission[];
  /** Extra MQTT access. Resources are the end of an IoT ARN: "topic/alerts". */
  iotPermissions?: IotPermission[];
}

/**
 * What a device may do, using only its certificate. No AWS keys on the device.
 * Starts with the least Greengrass needs to run. The args can only add to it.
 */
export class DeviceAccess extends $util.ComponentResource {
  /** Attach to each device's certificate. */
  readonly iotPolicy: aws.iot.Policy;
  /** Lets a device swap its certificate for short-lived AWS credentials. */
  readonly roleAlias: aws.iot.RoleAlias;

  constructor(
    name: string,
    args: DeviceAccessArgs,
    opts?: $util.ComponentResourceOptions,
  ) {
    super("aws-iot-edge:index:DeviceAccess", name, {}, opts);

    const parent = { parent: this };
    const physicalName = `edge-${$app.stage}-device`;

    const role = new aws.iam.Role(
      `${name}Role`,
      {
        assumeRolePolicy: aws.iam.getPolicyDocumentOutput({
          statements: [
            {
              actions: ["sts:AssumeRole"],
              principals: [
                {
                  type: "Service",
                  identifiers: ["credentials.iot.amazonaws.com"],
                },
              ],
            },
          ],
        }).json,
      },
      parent,
    );

    const awsPermissions: Permission[] = [
      {
        actions: ["s3:GetObject"],
        resources: [$interpolate`${args.artifactsBucketArn}/*`],
      },
      // Greengrass looks up the bucket's region before each download.
      {
        actions: ["s3:GetBucketLocation"],
        resources: [args.artifactsBucketArn],
      },
      ...(args.awsPermissions ?? []),
    ];

    new aws.iam.RolePolicy(
      `${name}RolePolicy`,
      {
        role: role.id,
        policy: aws.iam.getPolicyDocumentOutput({ statements: awsPermissions })
          .json,
      },
      parent,
    );

    this.roleAlias = new aws.iot.RoleAlias(
      `${name}RoleAlias`,
      { alias: physicalName, roleArn: role.arn },
      parent,
    );

    const { accountId } = aws.getCallerIdentityOutput({}, parent);
    const { region } = aws.getRegionOutput({}, parent);
    const ownTopics = `$aws/things/${THING_NAME}`;

    const iotPermissions: IotPermission[] = [
      {
        actions: ["iot:Connect"],
        // Greengrass adds #2, #3 and so on when it needs more connections.
        resources: [`client/${THING_NAME}`, `client/${THING_NAME}#*`],
      },
      {
        actions: ["iot:Publish", "iot:Receive"],
        // jobs delivers deployments, shadow reports their progress.
        resources: [
          `topic/${ownTopics}/jobs/*`,
          `topic/${ownTopics}/shadow/*`,
          `topic/${ownTopics}/greengrass/health/json`,
          `topic/${ownTopics}/greengrassv2/health/json`,
        ],
      },
      {
        actions: ["iot:Subscribe"],
        resources: [
          `topicfilter/${ownTopics}/jobs/*`,
          `topicfilter/${ownTopics}/shadow/*`,
        ],
      },
      ...(args.iotPermissions ?? []),
    ];

    this.iotPolicy = new aws.iot.Policy(
      `${name}IotPolicy`,
      {
        name: physicalName,
        policy: aws.iam.getPolicyDocumentOutput({
          statements: [
            ...iotPermissions.map((permission) => ({
              ...permission,
              resources: permission.resources.map(
                (resource) =>
                  $interpolate`arn:aws:iot:${region}:${accountId}:${resource}`,
              ),
            })),
            {
              actions: ["iot:AssumeRoleWithCertificate"],
              resources: [this.roleAlias.arn],
            },
            {
              actions: [
                "greengrass:GetComponentVersionArtifact",
                "greengrass:GetDeploymentConfiguration",
                "greengrass:ListThingGroupsForCoreDevice",
                "greengrass:ResolveComponentCandidates",
              ],
              // As in AWS's minimal policy for Greengrass devices.
              resources: ["*"],
            },
          ],
        }).json,
      },
      parent,
    );

    this.registerOutputs({
      iotPolicy: this.iotPolicy.name,
      roleAlias: this.roleAlias.alias,
    });
  }
}
