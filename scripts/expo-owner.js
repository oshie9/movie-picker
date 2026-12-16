// Publishes under an Expo organization when EXPO_OWNER is set, so friends who are
// members of that organization can open the app in Expo Go.
const fs = require('fs');
const path = require('path');

const owner = process.env.EXPO_OWNER?.trim();
if (!owner) {
  console.log('EXPO_OWNER not set; publishing under the token’s own account.');
  process.exit(0);
}
const appJsonPath = path.join(__dirname, '..', 'app.json');
const app = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
app.expo.owner = owner;
fs.writeFileSync(appJsonPath, JSON.stringify(app, null, 2) + '\n');
console.log(`Publishing under the Expo organization "${owner}".`);
