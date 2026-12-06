const { spawnSync } = require('node:child_process');
const { cpSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'delivery-openapi-'));
const destination = join(
  'src',
  'delivery',
  'adapters',
  'in',
  'http',
  'generated',
  'server',
);
try {
  const command =
    process.platform === 'win32'
      ? 'openapi-generator-cli.cmd'
      : 'openapi-generator-cli';
  const result = spawnSync(
    command,
    [
      'generate',
      '-i',
      'contracts/openapi.yml',
      '-g',
      'typescript-nestjs-server',
      '-o',
      temporaryDirectory,
      '--additional-properties=nestVersion=10.0.0',
    ],
    { stdio: 'inherit', shell: process.platform === 'win32' },
  );
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(`OpenAPI Generator failed: ${result.status}`);
  for (const directory of ['api', 'models']) {
    rmSync(join(destination, directory), { recursive: true, force: true });
    cpSync(join(temporaryDirectory, directory), join(destination, directory), {
      recursive: true,
    });
  }
} finally {
  rmSync(temporaryDirectory, { recursive: true, force: true });
}
