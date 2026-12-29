import { PythonComponent } from "../../lib/python-component";
import { greengrassArtifacts } from "./artifacts";

export const helloWorld = new PythonComponent("HelloWorld", {
  version: "1.0.0",
  description: "Logs a message every 10 seconds.",
  bucket: greengrassArtifacts.name,
  source: "apps/hello-world",
  python: "3.9",
  platforms: ["manylinux2014_x86_64", "manylinux2014_aarch64"],
});
