/// <reference path="./.sst/platform/config.d.ts" />
export default $config({
  app(input) {
    return {
      name: "aws-iot-edge-reference-architecture",
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: ["production"].includes(input?.stage),
      home: "aws",
      providers: {
        "aws-native": { package: "@pulumi/aws-native", version: "1.89.0" },
      },
    };
  },
  async run() {},
});
