import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { shouldRetainVersions } from "../stage";

const NAME_PREFIX = "io.github.adilsaid64";

export interface GreengrassComponentArgs {
  /** Bump on every change. Versions can't be overwritten. */
  version: string;
  description: string;
  /** File for the device to download. Zips are unpacked. */
  download?: { bucket: $util.Input<string>; file: string };

  // Passed straight into the Greengrass recipe.
  lifecycle: Record<string, unknown>;
  /** @default `{ os: "linux" }` */
  platform?: Record<string, string>;
  configuration?: Record<string, unknown>;
  dependencies?: Record<
    string,
    { VersionRequirement: string; DependencyType?: "HARD" | "SOFT" }
  >;
}

/** Software that runs on a device. */
export class GreengrassComponent extends $util.ComponentResource {
  readonly componentName: string;
  readonly version: $util.Output<string>;

  constructor(
    name: string,
    args: GreengrassComponentArgs,
    opts?: $util.ComponentResourceOptions,
  ) {
    super("aws-iot-edge:index:GreengrassComponent", name, {}, opts);

    const childOpts = { parent: this, retainOnDelete: shouldRetainVersions() };

    // Component names are shared across the account.
    this.componentName = `${NAME_PREFIX}.${$app.stage}.${name}`;

    const recipeArtifacts = [];
    if (args.download) {
      const { bucket, file } = args.download;
      // Never overwrite a file a device may still need.
      const hash = createHash("sha256")
        .update(readFileSync(file))
        .digest("hex")
        .slice(0, 12);

      const uploadedFile = new aws.s3.BucketObjectv2(
        `${name}File`,
        {
          bucket,
          key: `${this.componentName}/${args.version}/${hash}/${basename(file)}`,
          source: new $util.asset.FileAsset(file),
        },
        childOpts,
      );
      recipeArtifacts.push({
        URI: $interpolate`s3://${uploadedFile.bucket}/${uploadedFile.key}`,
        Unarchive: file.endsWith(".zip") ? "ZIP" : "NONE",
      });
    }

    const recipe = {
      RecipeFormatVersion: "2020-01-25",
      ComponentName: this.componentName,
      ComponentVersion: args.version,
      ComponentDescription: args.description,
      ComponentPublisher: $app.name,
      ComponentConfiguration: args.configuration && {
        DefaultConfiguration: args.configuration,
      },
      ComponentDependencies: args.dependencies,
      Manifests: [
        {
          Platform: args.platform ?? { os: "linux" },
          Artifacts: recipeArtifacts,
          Lifecycle: args.lifecycle,
        },
      ],
    };

    const componentVersion = new awsnative.greengrassv2.ComponentVersion(
      `${name}Version`,
      { inlineRecipe: $jsonStringify(recipe) },
      childOpts,
    );

    // Makes deployments wait for the version to exist.
    this.version = componentVersion.componentVersion;
    this.registerOutputs({
      componentName: this.componentName,
      version: this.version,
    });
  }
}
