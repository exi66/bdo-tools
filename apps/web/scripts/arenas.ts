// The 3D models of the arenas are the game's and heavy, so they are not kept in git but in a Docker image that holds
// nothing else. The site's image copies them out of the version named in the Dockerfile.
//
//   pnpm arenas:pull                          puts that version into public/solare/3d, for development
//   pnpm arenas:publish <version> [folder]    pushes the models of the folder and names the version in the Dockerfile
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const DOCKERFILE = join(ROOT, 'Dockerfile');
const MODELS = join(ROOT, 'apps', 'web', 'public', 'solare', '3d');
const LINE = /^ARG ARENAS=(\S+):(\S+)$/m;
const USAGE = 'arenas pull | arenas publish <version> [folder]';

/** Runs docker with a Dockerfile on its input. */
function docker(args: string[], dockerfile: string) {
  execFileSync('docker', args, { input: dockerfile, stdio: ['pipe', 'inherit', 'inherit'] });
}

function pinned() {
  const text = readFileSync(DOCKERFILE, 'utf8');
  const found = LINE.exec(text);
  if (!found) throw new Error('the Dockerfile has no "ARG ARENAS=<image>:<version>"');
  return { text, image: found[1]!, version: found[2]! };
}

function pull() {
  const { image, version } = pinned();
  // Built to a folder instead of an image: the files of the image are written there as they are.
  docker(['build', '--output', `type=local,dest=${MODELS}`, '-'], `FROM ${image}:${version}\n`);
}

function publish(version: string, folder: string) {
  const models = readdirSync(folder).filter((name) => name.endsWith('.glb'));
  if (!models.length) throw new Error(`no .glb files in ${folder}`);
  const { text, image } = pinned();
  const name = `${image}:${version}`;
  // A version is what a release of the site was built with: it is never replaced.
  if (spawnSync('docker', ['manifest', 'inspect', name], { stdio: 'ignore' }).status === 0)
    throw new Error(`${name} is published already, take another version`);
  const dockerfile = [
    'FROM scratch',
    // Links the package to the repository on GitHub.
    'LABEL org.opencontainers.image.source=https://github.com/exi66/bdo-tools',
    'COPY *.glb /',
  ].join('\n');
  docker(['build', '--provenance=false', '--platform', 'linux/amd64', '-t', name, '-f', '-', folder], dockerfile);
  execFileSync('docker', ['push', name], { stdio: 'inherit' });
  writeFileSync(DOCKERFILE, text.replace(LINE, `ARG ARENAS=${name}`));
  console.log(`${name}: ${models.length} models, named in the Dockerfile`);
}

const [command, version, folder] = process.argv.slice(2);
try {
  if (command === 'pull') pull();
  else if (command === 'publish' && version) publish(version, folder ? resolve(folder) : MODELS);
  else throw new Error(USAGE);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
