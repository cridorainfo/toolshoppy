'use strict';
// All money maths is done in paise (integers) to avoid floating point drift.

function ratePaise(prices, f) {
  const v = prices[f.color ? 'color' : 'bw'][f.duplex ? 'double' : 'single'];
  return Math.round(Number(v) * 100);
}

function filePaise(prices, f) {
  return ratePaise(prices, f) * f.pages * f.copies;
}

function orderPaise(prices, order) {
  return order.files.reduce((sum, f) => sum + filePaise(prices, f), 0);
}

function sheetsFor(f) {
  return (f.duplex ? Math.ceil(f.pages / 2) : f.pages) * f.copies;
}

module.exports = { ratePaise, filePaise, orderPaise, sheetsFor };
