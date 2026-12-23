import { createClient } from '@supabase/supabase-js';

const SB_URL = 'https://qmvnobnkzdqgasollkzv.supabase.co';
const SB_KEY = 'sb_publishable_AETlvXHTGMEtQPQCQOhEKQ_Bn7tJX0K';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_HUMANS = 8;

let client = null;
function sb() {
  if (!client) {
    client = createClient(SB_URL, SB_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 25 } },
    });
  }
  return client;
}

export function randomCode() {
  let s = '';
  for (let i = 0; i < 4; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return s;
}

export function makePid() {
  return 'p' + Math.random().toString(36).slice(2, 9);
}

export class Room {
  constructor({ code, me, onPresence, onState, onEvent, onStatus }) {
    this.code = code;
    this.me = me;                       // {pid, name, char, bot}
    this.onPresence = onPresence || (() => {});
    this.onState = onState || (() => {});
    this.onEvent = onEvent || (() => {});
    this.onStatus = onStatus || (() => {});
    this.players = new Map();           // pid -> meta
    this.ch = null;
    this.joinedAt = Date.now();
    this.closed = false;
  }

  connect(timeoutMs = 9000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('timeout'));
      }, timeoutMs);

      const ch = sb().channel('waha:' + this.code, { config: { broadcast: { self: false } } });
      this.ch = ch;

      const hello = (re) => {
        try { ch.send({ type: 'broadcast', event: 'hi', payload: { pid: this.me.pid, name: this.me.name, char: this.me.char, at: this.joinedAt, re: re ? 1 : 0 } }); } catch (e) {}
      };
      this.hello = hello;

      ch.on('broadcast', { event: 's' }, ({ payload }) => { this.rc = this.rc || {s:0,hi:0,ev:0}; this.rc.s++; this.onState(payload); });
      ch.on('broadcast', { event: 'ev' }, ({ payload }) => { this.rc = this.rc || {s:0,hi:0,ev:0}; this.rc.ev++; this.onEvent(payload); });
      ch.on('broadcast', { event: 'hi' }, ({ payload }) => {
        this.rc = this.rc || {s:0,hi:0,ev:0}; this.rc.hi++;
        if (!payload || !payload.pid || payload.pid === this.me.pid) return;
        const known = this.players.has(payload.pid);
        this.players.set(payload.pid, payload);
        if (!payload.re) hello(true);
        if (!known) this.onPresence([...this.players.values()]);
      });
      ch.on('broadcast', { event: 'bye' }, ({ payload }) => {
        if (!payload) return;
        this.players.delete(payload.pid);
        this.onPresence([...this.players.values()]);
      });

      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          hello(false);
          if (!settled) { settled = true; clearTimeout(timer); resolve(); }
          this.onStatus('online');
          clearInterval(this._hb);
          this._hb = setInterval(() => { if (!this.closed) hello(false); }, 5000);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.onStatus('error');
          if (!settled) { settled = true; clearTimeout(timer); reject(new Error('channel')); }
        } else if (status === 'CLOSED' && !this.closed) {
          this.onStatus('closed');
        }
      });
    });
  }

  _syncPresence() {}

  humanCount() { return this.players.size; }

  isHost() {
    const all = [...this.players.values()].sort((a, b) => (a.at || 0) - (b.at || 0) || (a.pid < b.pid ? -1 : 1));
    return all.length ? all[0].pid === this.me.pid : true;
  }

  sendState(payload) {
    if (!this.ch) return;
    try {
      const r = this.ch.send({ type: 'broadcast', event: 's', payload });
      if (r && r.then) r.then(v => { this.lastSend = v; }).catch(e => { this.lastSend = 'err:' + e.message; });
    } catch (e) { this.lastSend = 'throw:' + e.message; }
  }

  sendEvent(payload) {
    if (!this.ch) return;
    try { this.ch.send({ type: 'broadcast', event: 'ev', payload }); } catch (e) {}
  }

  async leave() {
    this.closed = true;
    clearInterval(this._hb);
    try {
      if (this.ch) {
        this.ch.send({ type: 'broadcast', event: 'bye', payload: { pid: this.me.pid } });
        await sb().removeChannel(this.ch);
      }
    } catch (e) {}
    this.ch = null;
  }
}
