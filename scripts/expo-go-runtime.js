// Expo Go only opens EAS updates whose runtime version is "exposdk:<SDK>".
// Run after `eas init` / `eas update:configure` in CI so the update targets Expo Go.
const fs = require('fs');
const path = require('path');

const appJsonPath = path.join(__dirname, '..', 'app.json');
const app = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
const sdkMajor = require('expo/package.json').version.split('.')[0];

app.expo.runtimeVersion = `exposdk:${sdkMajor}.0.0`;
delete app.expo.ios?.runtimeVersion;
delete app.expo.android?.runtimeVersion;

fs.writeFileSync(appJsonPath, JSON.stringify(app, null, 2) + '\n');
console.log(`runtimeVersion set to ${app.expo.runtimeVersion}`);
