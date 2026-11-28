'use strict';
// Runs a fixed PowerShell script. Values from the app are passed as environment variables,
// never spliced into the script text, so a device or file name cannot run commands.
const { execFile } = require('child_process');

function runPowerShell(script, env = {}, timeout = 30000) {
  // Errors are written as plain text; PowerShell would otherwise send them as XML.
  const wrapped = "$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.Encoding]::UTF8;\n"
    + 'try {\n' + script + '\n} catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }';
  const encoded = Buffer.from(wrapped, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { env: { ...process.env, ...env }, timeout, maxBuffer: 4 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) => {
        if (err) {
          const line = String(stderr || '').split(/\r?\n/).find((l) => l.trim() && !l.startsWith('#<') && !l.startsWith('<Objs'));
          return reject(new Error(err.killed ? 'Windows took too long to answer.' : (line || 'Windows command failed.').trim()));
        }
        resolve(stdout);
      },
    );
  });
}

module.exports = { runPowerShell };
