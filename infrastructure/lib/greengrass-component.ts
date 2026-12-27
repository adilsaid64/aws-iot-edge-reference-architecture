import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { shouldRetainVersions } from "../stage";

const NAME_PREFIX = "io.github.adilsaid64";

interface GreengrassComponentArgs {
  /** Can't be overwritten: bump it whenever anything here or in the file changes. */
  version: string;
  description: string;
  /** Bucket the device downloads the file from. */
  bucket: $util.Input<string>;
  /** Path from the repo root. Zips are unpacked on the device. */
  file: string;
  /** Runs before each start, so it must be safe to repeat. */
  install?: string;
  /** Command that keeps running on the device. */
  run: string;
}

/** Software that runs on a device. Applies the rules every one must follow. */
export class GreengrassComponent extends $util.ComponentResource {
  readonly componentName: string;
  readonly version: $util.Output<string>;

  constructor(
    name: string,
    args: GreengrassComponentArgs,
    opts?: $util.ComponentResourceOptions,
  ) {
    super("edge:greengrass:Component", name, {}, opts);

    const childOpts = { parent: this, retainOnDelete: shouldRetainVersions() };

    // Components are shared across the account, so the name includes the stage.
    this.componentName = `${NAME_PREFIX}.${$app.stage}.${name}`;

    // The hash means a changed file never overwrites one a device may still need.
    const hash = createHash("sha256")
      .update(readFileSync(args.file))
      .digest("hex")
      .slice(0, 12);

    const artifact = new aws.s3.BucketObjectv2(
      `${name}Artifact`,
      {
        bucket: args.bucket,
        key: `${this.componentName}/${args.version}/${hash}/${basename(args.file)}`,
        source: new $util.asset.FileAsset(args.file),
      },
      childOpts,
    );

    const recipe = {
      RecipeFormatVersion: "2020-01-25",
      ComponentName: this.componentName,
      ComponentVersion: args.version,
      ComponentDescription: args.description,
      ComponentPublisher: $app.name,
      Manifests: [
        {
          Platform: { os: "linux" },
          Artifacts: [
            {
              URI: $interpolate`s3://${artifact.bucket}/${artifact.key}`,
              Unarchive: args.file.endsWith(".zip") ? "ZIP" : "NONE",
            },
          ],
          Lifecycle: { install: args.install, run: args.run },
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
