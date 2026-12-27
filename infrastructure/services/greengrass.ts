// Devices join this group when they enrol, and deployments target it. One group
// per stage means a preview can never reach a dev or prod device.
export const thingGroup = new aws.iot.ThingGroup("EdgeDevices", {
  name: `edge-${$app.stage}`,
});
