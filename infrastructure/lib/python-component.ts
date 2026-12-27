import { execFileSync } from "node:child_process";
import { basename } from "node:path";
import { GreengrassComponent } from "./greengrass-component";

interface PythonComponentArgs {
  version: string;
  description: string;
  bucket: $util.Input<string>;
  /** Folder with main.py, pyproject.toml and uv.lock. */
  source: string;
}

/** A Python app with its own packages and virtual env. main.py gets the version. */
export class PythonComponent extends GreengrassComponent {
  constructor(
    name: string,
    { source, ...args }: PythonComponentArgs,
    opts?: $util.ComponentResourceOptions,
  ) {
    const folder = basename(source);
    const zip = `.build/${folder}.zip`;
    execFileSync("uv", [
      ...["run", "-q", "--no-project"],
      ...["scripts/bundle-python.py", source, zip],
    ]);

    const app = `{artifacts:decompressedPath}/${folder}`;
    // One per version, so a failed update can go back to the old one untouched.
    const venv = `{work:path}/venv-${args.version}`;

    super(
      name,
      {
        ...args,
        file: zip,
        // Offline: every package is already in the zip.
        install: [
          `python3 -m venv ${venv}`,
          `${venv}/bin/pip install --no-index --find-links ${app}/wheels -r ${app}/requirements.txt`,
        ].join(" && "),
        // -u sends each line to the log straight away.
        run: `${venv}/bin/python -u ${app}/main.py ${args.version}`,
      },
      opts,
    );
  }
}
