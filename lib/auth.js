'use strict';
const crypto = require('crypto');
const { db } = require('./store');

const COOKIE = 'ps_admin';
const SESSION_MS = 12 * 60 * 60 * 1000;

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(pw, salt, 32).toString('hex');
  return `scrypt$${salt}$${h}`;
}

function checkPassword(pw, stored) {
  if (!stored || typeof pw !== 'string') return false;
  const [scheme, salt, h] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !h) return false;
  const a = Buffer.from(h, 'hex');
  const b = crypto.scryptSync(pw, salt, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', db.auth.secret).update(body).digest('base64url');
  return `${body}.${mac}`;
}

function verify(token) {
  if (typeof token !== 'string') return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const expect = crypto.createHmac('sha256', db.auth.secret).update(body).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!p.exp || p.exp < Date.now()) return null;
    if (p.role !== 'admin' && p.role !== 'staff') return null;
    return p;
  } catch (_) {
    return null;
  }
}

function readCookie(req, name) {
  const h = req.headers.cookie;
  if (!h) return null;
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function setSession(res, role) {
  const token = sign({ role, exp: Date.now() + SESSION_MS });
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}`);
}

function clearSession(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
}

function sessionOf(req) {
  return verify(readCookie(req, COOKIE));
}

// role 'staff' = staff or admin, role 'admin' = admin only
function requireRole(role) {
  return (req, res, next) => {
    const s = sessionOf(req);
    if (!s) return res.status(401).json({ error: 'Please log in.' });
    if (role === 'admin' && s.role !== 'admin') return res.status(403).json({ error: 'Admin only.' });
    req.session = s;
    next();
  };
}

module.exports = { hashPassword, checkPassword, setSession, clearSession, sessionOf, requireRole };
