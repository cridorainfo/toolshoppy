'use strict';

function duplexAllowed(settings, color) {
  const base = (color ? settings.colorSetup : settings.bwSetup) || {};
  return base.duplex !== false && (!settings.duplexPrinter || !color || settings.duplexSetup?.color === true);
}

function routePrint(settings, opts) {
  if (opts.color && !settings.colorPrinter) throw new Error('No colour printer is set. Choose one in Settings, then print again.');
  if (opts.duplex && !duplexAllowed(settings, opts.color)) {
    throw new Error('Both-sides printing is unavailable for this colour mode. Check the printer assignments in Settings, then print again.');
  }
  const dedicated = opts.duplex && settings.duplexPrinter;
  return {
    target: dedicated || (opts.color ? settings.colorPrinter : settings.bwPrinter),
    setup: (dedicated ? settings.duplexSetup : opts.color ? settings.colorSetup : settings.bwSetup) || {},
  };
}

module.exports = { duplexAllowed, routePrint };
