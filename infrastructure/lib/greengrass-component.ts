import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { shouldRetainVersions } from "../stage";

const NAME_PREFIX = "io.github.adilsaid64";

export interface GreengrassComponentArgs {
  /** Can't be overwritten: bump it whenever anything here or in the file changes. */
  version: string;
  description: string;
  /** File the device downloads, as a path from the repo root. Zips are unpacked. */
  download?: { bucket: $util.Input<string>; file: string };

  // The rest goes into the recipe as is, in Greengrass's own format.
  /** Scripts such as install, run and shutdown. */
  lifecycle: Record<string, unknown>;
  /** Defaults to any Linux device. */
  platform?: Record<string, string>;
  /** Default settings, including accessControl for permissions such as MQTT. */
  configuration?: Record<string, unknown>;
  dependencies?: Record<
    string,
    { VersionRequirement: string; DependencyType?: "HARD" | "SOFT" }
  >;
}

/**
 * Software that runs on a device. The name, versioning, upload and retention
 * rules are fixed. Everything else is up to the app.
 */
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

    // Components are shared across the account, so the name includes the stage.
    this.componentName = `${NAME_PREFIX}.${$app.stage}.${name}`;

    const recipeArtifacts = [];
    if (args.download) {
      const { bucket, file } = args.download;
      // The hash means a changed file never overwrites one a device may still need.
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

    // Taken from the resource, so deployments wait for it to exist.
    this.version = componentVersion.componentVersion;
    this.registerOutputs({
      componentName: this.componentName,
      version: this.version,
    });
  }
}
