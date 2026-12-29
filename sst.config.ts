/// <reference path="./.sst/platform/config.d.ts" />

/** Shared: owned by dev and prod, borrowed by previews. */
async function importGlobalInfra() {
  await import("./infrastructure/global");

  return {};
}

/** Per stage: every stage gets its own copy. */
async function importServiceInfra() {
  const { edgeDeviceGroup, deviceIotPolicy, deviceRoleAlias } = await import(
    "./infrastructure/services"
  );

  // The enrolment script needs these.
  return {
    edgeDeviceGroup: edgeDeviceGroup.name,
    deviceIotPolicy: deviceIotPolicy.name,
    deviceRoleAlias: deviceRoleAlias.alias,
  };
}


export default $config({
  async app(input) {
    const { isSharedStage } = await import("./infrastructure/stage");

    const region = "eu-west-2";
    const sharedStage = isSharedStage(input.stage);

    return {
      name: "aws-iot-edge-reference-architecture",
      home: "aws",
      removal: sharedStage ? "retain" : "remove",
      protect: sharedStage,
      providers: {
        aws: { region },
        "aws-native": {
          package: "@pulumi/aws-native",
          version: "1.89.0",
          region,
        },
      },
    };
  },
  async run() {
    const globalOutputs = await importGlobalInfra();
    const serviceOutputs = await importServiceInfra();

    return { ...globalOutputs, ...serviceOutputs };
  },
});