import { execFileSync } from "node:child_process";
import { basename } from "node:path";
import {
  GreengrassComponent,
  type GreengrassComponentArgs,
} from "./greengrass-component";

interface PythonComponentArgs
  extends Omit<GreengrassComponentArgs, "download" | "lifecycle"> {
  bucket: $util.Input<string>;
  /** Folder with main.py, pyproject.toml and uv.lock. */
  source: string;
  /** Python version on the devices, such as "3.9". */
  python: string;
  /** Device platforms, as pip names them. The zip has packages for all of them. */
  platforms: string[];
  /** Adds to or replaces the default install and run scripts. */
  lifecycle?: Record<string, unknown>;
}

/** A Python app with its own packages and virtual env. main.py gets the version. */
export class PythonComponent extends GreengrassComponent {
  constructor(
    name: string,
    { bucket, source, python, platforms, lifecycle, ...args }: PythonComponentArgs,
    opts?: $util.ComponentResourceOptions,
  ) {
    const folder = basename(source);
    const zip = `.build/${folder}.zip`;
    execFileSync("uv", [
      ...["run", "-q", "--no-project"],
      ...["scripts/bundle-python.py", source, zip, python, ...platforms],
    ]);

    const app = `{artifacts:decompressedPath}/${folder}`;
    // One per version, so a failed update can go back to the old one untouched.
    const venv = `{work:path}/venv-${args.version}`;

    super(
      name,
      {
        ...args,
        download: { bucket, file: zip },
        lifecycle: {
          // Offline: every package is already in the zip.
          install: [
            `python3 -m venv ${venv}`,
            `${venv}/bin/pip install --no-index --find-links ${app}/wheels -r ${app}/requirements.txt`,
          ].join(" && "),
          // -u sends each line to the log straight away.
          run: `${venv}/bin/python -u ${app}/main.py ${args.version}`,
          ...lifecycle,
        },
      },
      opts,
    );
  }
}
