import { PythonComponent } from "../lib/python-component";
import { artifacts } from "./artifacts";

export const helloWorld = new PythonComponent("HelloWorld", {
  version: "1.0.0",
  description: "Logs a message every 10 seconds.",
  bucket: artifacts.name,
  source: "apps/hello-world",
});
