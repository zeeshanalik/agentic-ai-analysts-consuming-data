// Seeds the presenter's demo targets and actions, or resets the app to them between sessions.
// Run from taxi-zone-action-center after `rayfin up`:
//   node scripts/demo-data.mjs           add the demo targets and actions that are missing
//   node scripts/demo-data.mjs --reset   also delete every other target and action (for example
//                                        the room's) and move the demo actions back to Planned
//   add --dry to only print what would change
// Signs in with your Rayfin CLI session and writes through the app's data API as you.
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const appDir = fileURLToPath(new URL('..', import.meta.url));
const dry = process.argv.includes('--dry');
const reset = process.argv.includes('--reset');
const entry = (name) => pathToFileURL(`${appDir}node_modules/${name}/dist/index.js`).href;
const { RayfinClient } = await import(entry('@microsoft/rayfin-client'));
const { browserSession } = await import(entry('@microsoft/rayfin-auth'));
const { dataService } = await import(entry('@microsoft/rayfin-data'));
const { signInWithEntraToken } = await import(entry('@microsoft/rayfin-auth-provider-fabric'));
const { ensureAuthenticated } = await import(pathToFileURL(`${appDir}node_modules/@microsoft/rayfin-cli/dist/auth/index.js`).href);

const envFile = `${appDir}rayfin/.env`;
if (!fs.existsSync(envFile)) throw new Error('rayfin/.env not found: deploy the app with rayfin up first.');
const env = Object.fromEntries(
  fs.readFileSync(envFile, 'utf8').split('\n').filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()])
);
const log = (...args) => console.log(...args);

const targets = [
  { zone_id: 161, zone: 'Midtown Center', borough: 'Manhattan', month: '2026-09', target_revenue: 4_200_000, note: 'Close the September gap at rush hour' },
  { zone_id: 138, zone: 'LaGuardia Airport', borough: 'Queens', month: '2026-09', target_revenue: 7_200_000, note: 'Late flights recovery' },
  { zone_id: 132, zone: 'JFK Airport', borough: 'Queens', month: '2026-09', target_revenue: 12_000_000, note: 'Airport plan for the autumn' },
  { zone_id: 93, zone: 'Flushing Meadows-Corona Park', borough: 'Queens', month: '2026-10', target_revenue: 500_000, note: 'Quieter month after the US Open' },
];
const actions = [
  { zone_id: 132, zone: 'JFK Airport', borough: 'Queens', action_type: 'Add cabs', title: 'Add cabs at JFK Airport for the evening peak', owner: 'Airport desk', due: '2026-12-04', priority: 'High', note: 'Arrivals 5pm to 9pm are short of cabs' },
  { zone_id: 138, zone: 'LaGuardia Airport', borough: 'Queens', action_type: 'Driver incentive', title: 'Driver incentive for late arrivals at LaGuardia', owner: 'Driver relations', due: '2026-12-11', priority: 'Medium' },
  { zone_id: 161, zone: 'Midtown Center', borough: 'Manhattan', action_type: 'Pricing review', title: 'Review rush hour pricing in Midtown Center', owner: 'Pricing team', due: '2026-11-20', priority: 'High', note: 'September revenue $190,709 below target' },
  { zone_id: 93, zone: 'Flushing Meadows-Corona Park', borough: 'Queens', action_type: 'Add cabs', title: 'Plan cab supply for the 2027 US Open', owner: 'Events desk', due: '2027-01-15', priority: 'Medium', note: 'Demand ran up to 7.8x a usual day' },
  { zone_id: 237, zone: 'Upper East Side South', borough: 'Manhattan', action_type: 'Data check', title: 'Check the trip data for Upper East Side South', owner: 'Data team', due: '2026-11-30', priority: 'Low' },
  { zone_id: 230, zone: 'Times Sq/Theatre District', borough: 'Manhattan', action_type: 'Promotion', title: 'Promote late night rides from Times Square', owner: 'Marketing', due: '2026-12-18', priority: 'Medium' },
];
const targetKey = (target) => `${target.zone_id}|${target.month}`;

const client = RayfinClient.create({
  baseUrl: env.RAYFIN_PUBLIC_API_URL,
  publishableKey: env.RAYFIN_PUBLIC_PUBLISHABLE_KEY,
  auth: browserSession({ storage: false }),
  services: { data: dataService() },
});
const { token } = await ensureAuthenticated(undefined, { silent: true });
await signInWithEntraToken(client.auth, { entraToken: token });
const user = client.auth.getSession().user;
log(`Signed in as ${user?.email}${dry ? ' (dry run, nothing is written)' : ''}`);

try {
  if (reset) {
    const demoKeys = new Set(targets.map(targetKey));
    const demoTitles = new Set(actions.map((action) => action.title));
    // Repeat until a pass finds nothing to delete: a busy session can leave more rows than one page.
    for (;;) {
      const extraTargets = (await client.data.ZoneTarget.select(['id', 'target_key']).first(1000).execute())
        .filter((row) => !demoKeys.has(row.target_key));
      const kept = new Set();
      const extraActions = [];
      for (const row of await client.data.ZoneAction.select(['id', 'title', 'status']).first(1000).execute()) {
        if (demoTitles.has(row.title) && !kept.has(row.title)) {
          kept.add(row.title);
          if (row.status !== 'Planned') {
            if (!dry) await client.data.ZoneAction.update({ id: row.id }, { status: 'Planned' });
            log(`${dry ? 'Would move' : 'Moved'} back to Planned: ${row.title}`);
          }
        } else extraActions.push(row);
      }
      for (const row of extraTargets) {
        if (!dry) await client.data.ZoneTarget.delete({ id: row.id });
        log(`${dry ? 'Would delete' : 'Deleted'} target ${row.target_key}`);
      }
      for (const row of extraActions) {
        if (!dry) await client.data.ZoneAction.delete({ id: row.id });
        log(`${dry ? 'Would delete' : 'Deleted'} action: ${row.title}`);
      }
      if (dry || extraTargets.length + extraActions.length === 0) break;
    }
  }

  for (const target of targets) {
    const key = targetKey(target);
    const row = { ...target, target_key: key, set_by: user.email, set_by_id: user.id, set_at: new Date() };
    const existing = await client.data.ZoneTarget.select(['id']).where({ target_key: { eq: key } }).findFirst();
    if (!dry) {
      if (existing) await client.data.ZoneTarget.update({ id: existing.id }, row);
      else await client.data.ZoneTarget.create({ id: crypto.randomUUID(), ...row });
    }
    log(`${dry ? 'Would save' : 'Saved'} target ${target.zone}, ${target.month}: $${target.target_revenue.toLocaleString('en-US')}`);
  }

  const titles = new Set((await client.data.ZoneAction.select(['title']).first(1000).execute()).map((row) => row.title));
  let minute = 0;
  for (const action of actions) {
    if (titles.has(action.title)) continue;
    const { due, note, ...rest } = action;
    if (!dry) {
      await client.data.ZoneAction.create({
        ...rest,
        id: crypto.randomUUID(),
        status: 'Planned',
        due_date: new Date(`${due}T00:00:00Z`),
        note: note ?? null,
        created_by: user.email,
        created_by_id: user.id,
        created_at: new Date(Date.now() - (actions.length - minute++) * 60_000),
      });
    }
    log(`${dry ? 'Would add' : 'Added'} action: ${action.title}`);
  }
  log('Done.');
} finally {
  client.auth.destroy?.();
}
