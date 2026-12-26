// Settings are in config.js and places in places.json. Most users never need to edit this file.
const CFG = {
  title: '口袋美食名單',
  description: '',
  timeZone: 'Asia/Taipei',
  language: 'zh-TW',
  region: 'TW',
  currency: '$',
  prices: ['200 以下', '200–400', '400–600', '600 以上'],
  categories: {},
  startPoints: [],
  googleMapsKey: '',
  googleListPhotos: true,
  syncUrl: '',
  ...window.CONFIG,
};
const $ = (i) => document.getElementById(i);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
// GitHub Pages sites of one account share storage, so keys include the path.
const NS = 'food:' + location.pathname.replace(/index\.html$/, '') + ':';
const store = {
  get(k) {
    try {
      return localStorage.getItem(NS + k);
    } catch (e) {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(NS + k, v);
      return true;
    } catch (e) {
      return false;
    }
  },
  del(k) {
    try {
      localStorage.removeItem(NS + k);
    } catch (e) {}
  },
};
const EDIT = new URLSearchParams(location.search).has('edit');
// Optional Cloudflare Worker, see docs/sync.en.md
const SYNC = String(CFG.syncUrl || '')
  .trim()
  .replace(/\/+$/, '');
const data = { places: [] };
let cloud = false, // the places are kept in Cloudflare instead of places.json
  loadError = '',
  drafted = false,
  merged = false,
  draft = null;
if (SYNC) {
  // Start with the list seen last time, which sync() brings up to date. Without one, wait for the server.
  try {
    data.places = JSON.parse(store.get('list'));
    cloud = Array.isArray(data.places);
  } catch (e) {}
  if (!cloud)
    try {
      const res = await fetch(SYNC + '/places', { signal: AbortSignal.timeout(8000) }),
        d = await res.json();
      if (d.ready && Array.isArray(d.places)) {
        data.places = d.places;
        cloud = true;
      }
      if (Array.isArray(d.hidden)) store.set('gone', JSON.stringify(d.hidden));
    } catch (e) {}
}
if (!cloud)
  try {
    const res = await fetch('places.json', { cache: 'no-cache' });
    if (!res.ok) throw Error('讀不到 places.json');
    let j;
    try {
      j = JSON.parse(await res.text());
    } catch (e) {
      throw Error('places.json 格式有錯：' + e.message);
    }
    data.places = Array.isArray(j) ? j : j.places;
    if (!Array.isArray(data.places)) throw Error('places.json 裡找不到店家清單');
  } catch (e) {
    data.places = [];
    loadError = e.message;
  }
const hash = (s) => {
  let h = 5381;
  for (const c of s) h = (Math.imul(h, 33) ^ c.codePointAt(0)) >>> 0;
  return h.toString(36);
};
const HOURS = /^(\d{1,2}:\d{2}-\d{1,2}:\d{2}( \d{1,2}:\d{2}-\d{1,2}:\d{2})*)?$/;
const texts = (a) =>
  []
    .concat(a ?? [])
    .filter((x) => typeof x === 'string' && x.trim())
    .map((x) => x.trim());
// Repair hand-written data so one bad place cannot break the page, and make every ID unique.
// A missing ID comes from the name, not the position, so it stays the same when places move.
const tidy = (a) => {
  const list = a.filter((p) => p && typeof p === 'object' && p.name),
    given = new Set(list.map((p) => p.id && String(p.id)).filter(Boolean)),
    used = new Set();
  return list.map((p) => {
    const own = p.id ? String(p.id) : '',
      base = own || 'n' + hash(String(p.name));
    let id = base;
    for (let n = 2; used.has(id) || (id !== own && given.has(id)); n++) id = base + '-' + n;
    used.add(id);
    const o = { ...p, id, name: String(p.name), url: String(p.url || '') };
    for (const k of ['city', 'price', 'note', 'addr', 'tel', 'rated'])
      if (o[k] !== undefined) o[k] = String(o[k] ?? '');
    o.cats = texts(p.cats);
    o.tags = texts(p.tags);
    o.hours =
      Array.isArray(p.hours) &&
      p.hours.length === 7 &&
      p.hours.every((x) => typeof x === 'string' && HOURS.test(x))
        ? p.hours
        : null;
    return o;
  });
};
const published = tidy(data.places);
if (EDIT && !cloud) {
  try {
    const d = JSON.parse(store.get('draft'));
    draft = Array.isArray(d) ? { base: {}, places: d } : d;
    drafted = Array.isArray(draft?.places);
  } catch (e) {}
}
data.places = tidy(drafted ? draft.places : data.places);
let city = '',
  cat = '',
  tags = [],
  q = '',
  now = false,
  prices = [],
  editing = null,
  armed = false;

$('root').innerHTML =
  `<header><div class="top"><h1></h1><div class="tools"><button type="button" class="quiet" id="owner" hidden></button><button type="button" class="quiet" id="mode"></button><button type="button" id="add" hidden>新增店家</button></div></div>
<input id="q" type="search" placeholder="搜尋店名、標籤或備註" aria-label="搜尋">
<div class="chips" id="cats" role="group" aria-label="大類"></div><div class="chips" id="tags" role="group" aria-label="細項"></div><div class="chips" id="state" role="group" aria-label="營業狀態與每人價格"></div><div class="chips" id="cities" role="group" aria-label="地區"></div></header>
<main><div id="editbar" hidden><strong id="editmsg" role="status"></strong><div class="tools"><button type="button" id="dl">下載 places.json</button><a id="up" target="_blank" rel="noopener" hidden>上傳到 GitHub</a><button type="button" class="quiet" id="drop">放棄修改</button></div></div><div class="from"><label>出發點<select id="from"></select></label><button type="button" class="quiet" id="gps">用我的位置</button><small id="gpsmsg" role="status">也可以直接點地圖上的位置</small></div>
<p id="gnote" role="status"></p><div id="map" role="group" aria-label="店家地圖"></div><div id="sel" aria-live="polite"></div>
<div class="bar"><strong id="count" aria-live="polite"></strong><div class="tools"><button type="button" class="quiet" id="near" aria-pressed="false">由近到遠</button><button class="quiet" id="clear">清除篩選</button></div></div><div id="list"></div></main><footer><a href="privacy.html">隱私與資料來源</a></footer>
<div id="toast" role="status" hidden><span></span><button type="button" hidden>復原</button></div>
<dialog id="dlg" aria-labelledby="dt"><form id="form" novalidate><h2 id="dt"></h2>
<div class="ways" id="ways" hidden role="group" aria-label="新增方式"><button type="button" data-way="web" aria-pressed="true">在網頁加入</button><button type="button" data-way="list" aria-pressed="false">從清單匯入</button></div>
<label>Google 地圖連結<small>貼上店家的連結，店名和位置會自動填好。</small><input id="f-url" type="url" placeholder="https://www.google.com/maps/place/…" autocomplete="off"></label><small id="urlmsg" role="status"></small>
<div id="basics"><label>店名<input id="f-name" autocomplete="off"></label>
<label>座標（顯示在地圖上用）<small>在 Google 地圖長按店家位置，複製出現的兩個數字貼上。</small><input id="f-pos" placeholder="例如：22.9971, 120.2133" autocomplete="off"></label></div>
<div id="catbox"><p id="sugmsg" role="status" hidden></p><label id="catlabel">大類（可選多個，第一個是主要的）<input id="f-cats" placeholder="例如：甜點咖啡" autocomplete="off"></label><div class="chips" id="cpick"></div><div id="tagbox"><label>細項（用逗號隔開，可以自創）<input id="f-tags" placeholder="例如：甜點, 咖啡" autocomplete="off"></label><div class="chips" id="pick"></div></div></div>
<div id="more"><label>地區<input id="f-city" list="cl" placeholder="例如：台南" autocomplete="off"></label><datalist id="cl"></datalist>
<label>每人價格<select id="f-price"><option value="">不確定</option></select></label>
<label>營業時間<small>一行一種，例如：二-五 11:00-14:00 17:00-21:00。沒寫到的日子算公休，整格留空代表不確定。</small><textarea id="f-hours" rows="4"></textarea></label>
<label>照片<small>選一張，或在這個視窗直接貼上圖片。請用自己拍的，或有取得同意的照片。</small><input id="f-photo" type="file" accept="image/*"></label>
<img id="prev" alt="照片預覽" hidden><button type="button" class="quiet" id="nophoto" hidden>移除照片</button>
<label>備註<textarea id="f-note" rows="2"></textarea></label></div><p id="msg" role="alert"></p>
<div class="row"><button id="save">儲存</button><button type="button" class="quiet" id="cancel">取消</button><button type="button" class="quiet" id="del">刪除</button></div></form></dialog>
<dialog id="keydlg" aria-labelledby="keyt"><form novalidate><h2 id="keyt">登入</h2><p>登入後可以標記去過、評價和寫筆記，也看得到其他人寫的。密碼請向名單主人拿。</p>
<input type="text" name="username" autocomplete="username" value="me" hidden><label>同步密碼<input id="keyin" type="password" autocomplete="current-password"></label><p id="keymsg" role="alert"></p>
<div class="row"><button>登入</button><button type="button" class="quiet" data-close>取消</button></div></form></dialog>
<dialog id="listdlg" aria-labelledby="lt"><h2 id="lt">新增店家</h2>
<div class="ways" role="group" aria-label="新增方式"><button type="button" data-way="web" aria-pressed="false">在網頁加入</button><button type="button" data-way="list" aria-pressed="true">從清單匯入</button></div>
<form id="watch" novalidate><p>找出清單裡的新店，你確認後才會加入。從清單移除的店不會自動刪除，會標出來讓你決定。</p>
<label>清單連結<small>清單要設成「知道連結的人都能看」。</small><input id="listurl" type="url" placeholder="https://maps.app.goo.gl/…" autocomplete="off"></label>
<label class="check"><input id="listauto" type="checkbox">每天自動檢查</label>
<div class="row"><button type="button" id="listnow">現在檢查</button><button class="quiet">儲存設定</button></div><p id="liststate" role="status"></p>
<div id="found" hidden><label class="check"><input id="foundall" type="checkbox">全選</label><ul id="foundlist"></ul>
<div class="row"><button type="button" id="foundadd"></button><button type="button" class="quiet" id="foundskip">略過，不再列出</button><button type="button" class="quiet" id="foundstop" hidden>停止分類</button></div><p>先由 AI 建議分類，你確認後才會加入並公開。</p></div>
<button type="button" class="quiet" id="unskip" hidden></button><button type="button" class="quiet" id="showleft" hidden></button></form>
<p id="listmsg" role="alert"></p><div class="row"><button type="button" class="quiet" data-close>關閉</button></div></dialog>
<dialog id="medlg" aria-labelledby="met"><h2 id="met">帳號</h2><p id="mename"></p>
<div id="pals" hidden><form id="rename" novalidate><label>你的名字<small>朋友會看到這個名字。</small><input id="myname" maxlength="20" autocomplete="off"></label><button class="quiet">改名字</button></form>
<h3>朋友</h3><p>朋友可以標記去過、評價和寫筆記，不能刪除店家。登入的人看得到彼此的紀錄。</p><ul id="pallist"></ul>
<form id="addpal" novalidate><label>新增朋友<input id="palname" maxlength="20" placeholder="朋友的名字" autocomplete="off"></label><button>新增</button></form><div id="invite" aria-live="polite"></div>
<div id="move" hidden><h3>店家資料</h3><p>店家資料還在 GitHub 的 places.json。搬到 Cloudflare 後，可以直接在網頁新增和修改，不用再推送。名單一樣會公開。</p><button type="button" class="quiet">搬到 Cloudflare</button></div></div>
<p id="memsg" role="alert"></p><div class="row"><button type="button" class="quiet" data-close>關閉</button><button type="button" class="quiet" id="signout">登出</button></div></dialog>
<dialog id="notedlg" aria-labelledby="notet"><form novalidate><h2 id="notet"></h2>
<label>我的筆記<small>登入的人都看得到。</small><textarea id="notein" rows="5" maxlength="2000"></textarea></label>
<div class="shots" id="noteshots"></div><label>加照片<small>最多 6 張，也可以直接貼上。登入的人都看得到。</small><input id="notefile" type="file" accept="image/*" multiple></label><p id="notemsg" role="alert"></p>
<div class="row"><button>儲存</button><button type="button" class="quiet" data-close>取消</button></div></form></dialog>
<dialog id="big" aria-label="店家照片"><img alt=""><button type="button">關閉</button></dialog>`;
document.querySelector('h1').textContent = document.title = CFG.title;
// Theme: follow the system until the user switches, then remember the choice on this device.
const root = document.documentElement,
  dark = () => {
    const m = root.dataset.mode;
    return m ? m === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  };
const label = () => {
  // The text variation selector keeps phones from drawing a color emoji.
  $('mode').textContent = dark() ? '☀\ufe0e' : '☾\ufe0e';
  $('mode').title = dark() ? '切換淺色' : '切換深色';
  $('mode').setAttribute('aria-label', $('mode').title);
};
{
  const m = store.get('mode');
  if (m === 'dark' || m === 'light') root.dataset.mode = m;
}
$('mode').onclick = () => {
  root.dataset.mode = dark() ? 'light' : 'dark';
  store.set('mode', root.dataset.mode);
  label();
  mapTheme();
};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  label();
  mapTheme();
});
label();
const PRICE = CFG.prices,
  money = (v) => (/\d/.test(v) ? CFG.currency + v : v);
$('f-price').innerHTML += PRICE.map(
  (v) => `<option value="${esc(v)}">${esc(money(v))}</option>`,
).join('');

// Opening hours: hours[0] is Sunday, e.g. "11:00-14:00 17:00-01:00"; "" means closed; no hours means unknown. The time zone is set in config.js.
const D = '日一二三四五六',
  mins = (t) => {
    const [h, m] = t.split(':');
    return h * 60 + +m;
  };
const spans = (x) =>
  (x || '')
    .split(' ')
    .filter(Boolean)
    .map((r) => {
      let [a, b] = r.split('-').map(mins);
      return [a, b <= a ? b + 1440 : b, r.split('-')];
    });
const localNow = () => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: CFG.timeZone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return [
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday),
    p.hour * 60 + +p.minute,
  ];
};
function status(p) {
  if (!p.hours) return null;
  if (p.hours.every((x) => spans(x).some(([a, b]) => b - a === 1440)))
    return { open: true, text: '24 小時營業' };
  const [d, m] = localNow();
  for (const [day, t] of [
    [d, m],
    [(d + 6) % 7, m + 1440],
  ])
    for (const [a, b, x] of spans(p.hours[day]))
      if (t >= a && t < b) return { open: true, text: '營業中，到 ' + x[1] };
  for (let i = 0; i < 8; i++) {
    const n = (d + i) % 7,
      x = spans(p.hours[n]).find((x) => i || x[0] > m);
    if (x)
      return {
        open: false,
        text:
          '休息中，' + (i === 0 ? '今天' : i === 1 ? '明天' : '週' + D[n]) + ' ' + x[2][0] + ' 開',
      };
  }
  return { open: false, text: '休息中' };
}
function parseHours(s) {
  if (!s.trim()) return null;
  const out = Array(7).fill('');
  for (let l of s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)) {
    l = l
      .replace(/[：]/g, ':')
      .replace(/[–—~～〜至到]/g, '-')
      .replace(/\s*-\s*/g, '-')
      .replace(/星期|週|周|禮拜/g, '')
      .replace(/天/g, '日')
      .replace(/每日/, '一-日');
    const i = l.search(/\d|休/),
      head = i < 0 ? l : l.slice(0, i),
      tail = i < 0 ? '' : l.slice(i),
      days = new Set();
    const O = '一二三四五六日';
    for (const g of head.matchAll(/([一二三四五六日])(?:-([一二三四五六日]))?/g)) {
      let a = O.indexOf(g[1]),
        b = g[2] ? O.indexOf(g[2]) : a;
      for (let k = a; ; k = (k + 1) % 7) {
        days.add(O[k]);
        if (k === b) break;
      }
    }
    const t = [...tail.matchAll(/(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})/g)];
    if (
      !days.size ||
      (!t.length && !/休/.test(tail)) ||
      t.some((x) => x[1] > 23 || x[3] > 24 || x[2] > 59 || x[4] > 59)
    )
      throw l;
    days.forEach(
      (x) =>
        (out[D.indexOf(x)] = t
          .map((x) => x[1].padStart(2, 0) + ':' + x[2] + '-' + x[3].padStart(2, 0) + ':' + x[4])
          .join(' ')),
    );
  }
  return out;
}
function showHours(h) {
  if (!h) return '';
  const g = [];
  [1, 2, 3, 4, 5, 6, 0].forEach((d) => {
    const l = g[g.length - 1];
    l && l[1] === h[d] ? l[0].push(D[d]) : g.push([[D[d]], h[d]]);
  });
  return g
    .map(([d, t]) => (d.length > 1 ? d[0] + '-' + d[d.length - 1] : d[0]) + ' ' + (t || '休息'))
    .join('\n');
}
// Opening hours on the card, like Google Maps: the current status, which opens to one row per day starting today.
function hoursBox(p, st) {
  if (!st) return '<p class="saved">營業時間不明</p>';
  const [today] = localNow(),
    times = (x) =>
      spans(x)
        .map(([a, b, t]) => (b - a === 1440 ? '24 小時營業' : t.join('–')))
        .join('\n') || '休息';
  return `<details class="hours saved"><summary><span class="${st.open ? 'open' : ''}">${esc(st.text)}</span></summary><table><caption>營業時間</caption>${[
    0, 1, 2, 3, 4, 5, 6,
  ]
    .map((i) => (today + i) % 7)
    .map(
      (d, i) =>
        `<tr${i ? '' : ' class="today"'}><th scope="row">星期${D[d]}</th><td>${esc(times(p.hours[d]))}</td></tr>`,
    )
    .join('')}</table></details>`;
}

// Location and distance
const hasPos = (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng);
const parsePos = (s) => {
  const m = String(s || '').match(/(-?\d{1,3}\.\d+)\s*[,， ]\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const a = +m[1],
    b = +m[2];
  return Math.abs(a) <= 85 && Math.abs(b) <= 180 ? { lat: a, lng: b } : null;
};
// A full Google Maps address holds the name, coordinates, and ID. The ID converts to the official place ID.
const placeId = (a, b) => {
  const u = new Uint8Array(20),
    v = new DataView(u.buffer);
  u.set([10, 18, 9]);
  v.setBigUint64(3, BigInt(a), true);
  u[11] = 17;
  v.setBigUint64(12, BigInt(b), true);
  return btoa(String.fromCharCode(...u))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};
function readUrl(u) {
  let t = u;
  try {
    t = decodeURIComponent(u.replace(/\+/g, ' '));
  } catch (e) {}
  // Links shared from a phone can have the name and address in "q" and the ID in "ftid".
  const f = [...t.matchAll(/(?:!1s|[?&]ftid=)(0x[0-9a-f]{1,16}):(0x[0-9a-f]{1,16})/gi)].pop(),
    n = t.match(/\/maps\/place\/([^/@]+)\//),
    q = !n && f && u.match(/[?&]q=([^&]+)/);
  let words = '';
  try {
    words = q ? decodeURIComponent(q[1].replace(/\+/g, ' ')).trim() : '';
  } catch (e) {}
  return {
    name: n && !/^-?[\d.]+,/.test(n[1]) ? n[1].trim() : words,
    check: !!words, // may also contain the address
    pos: urlPos(t),
    id: f ? BigInt(f[2]).toString() : t.match(/[?&]cid=(\d{1,20})(?!\d)/)?.[1] || '',
    placeId: f ? placeId(f[1], f[2]) : '',
  };
}
const urlPos = (u) => {
  const m = [...u.matchAll(/!3d(-?[\d.]+)!4d(-?[\d.]+)/g)].pop();
  return m ? parsePos(m[1] + ',' + m[2]) : null;
};
const SPOTS = Object.fromEntries(
  CFG.startPoints.filter(hasPos).map((p) => [String(p.name), { lat: p.lat, lng: p.lng }]),
);
if (!Object.keys(SPOTS).length) {
  const P = data.places.filter(hasPos),
    avg = (k) => P.reduce((a, p) => a + p[k], 0) / P.length;
  SPOTS['名單中心'] = P.length
    ? { lat: avg('lat'), lng: avg('lng') }
    : { lat: 25.0478, lng: 121.517 };
}
let from = { name: Object.keys(SPOTS)[0], ...Object.values(SPOTS)[0] },
  near = true,
  picked = '',
  fitKey = null,
  shown = [];
try {
  const f = JSON.parse(store.get('from'));
  if (f && hasPos(f)) from = { name: String(f.name), lat: f.lat, lng: f.lng };
} catch (e) {}
const km = (p) => {
  const R = Math.PI / 180,
    a =
      Math.sin(((p.lat - from.lat) * R) / 2) ** 2 +
      Math.cos(p.lat * R) * Math.cos(from.lat * R) * Math.sin(((p.lng - from.lng) * R) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};
const far = (p) => {
  if (!hasPos(p)) return '';
  const d = km(p);
  return d < 1
    ? Math.round(d * 100) * 10 + ' 公尺'
    : (d < 20 ? d.toFixed(1) : Math.round(d)) + ' 公里';
};
const route = (p) =>
  hasPos(p)
    ? `<a href="https://www.google.com/maps/dir/?api=1&amp;destination=${p.lat},${p.lng}" target="_blank" rel="noopener">路線</a>`
    : '';
// ---- Map: Google when there is a key, OpenStreetMap when there is none or Google fails ----
let map = null,
  marks = [],
  mapKey = '',
  bounds = [],
  selId = '',
  selHtml = '',
  G = false;
const gnote = (t) => {
  $('gnote').textContent = t;
};
const spotHere = (lat, lng) => {
  if (picked) return shut();
  setFrom({ name: '地圖上選的位置', lat: +lat.toFixed(6), lng: +lng.toFixed(6) });
};
const script = (src) =>
  new Promise((ok, no) => {
    const x = document.createElement('script');
    x.src = src;
    x.onload = ok;
    x.onerror = () => no(Error('load'));
    document.head.append(x);
  });
function mapFit(P) {
  bounds = P;
  if (map && P.length) map.fit(P);
}
function mapSync() {
  if (!map?.box) return;
  const k = JSON.stringify([
    shown.map((p) => p.id + p.name + p.lat + p.lng + p.cats[0] + mine(p).visited),
    picked,
    from,
  ]);
  if (k === mapKey) return;
  mapKey = k;
  mapFill();
  mapPlace();
}
function mapBox(b) {
  b.classList.add('dots');
  let x = 0,
    y = 0;
  b.addEventListener('pointerdown', (e) => {
    x = e.clientX;
    y = e.clientY;
  });
  b.addEventListener('click', (e) => {
    const id = e.target.dataset.gid;
    if (!id) return;
    e.stopPropagation();
    if (!e.detail || Math.hypot(e.clientX - x, e.clientY - y) < 8) pick(id);
  });
  return b;
}
function mapFill() {
  const b = map.box,
    keep = b.contains(document.activeElement) && document.activeElement.dataset.gid;
  marks = [];
  b.replaceChildren();
  const mk = (tag, c, t) => {
    const d = document.createElement(tag);
    d.className = c;
    d.textContent = t || '';
    b.append(d);
    return d;
  };
  const h = mk('div', 'gh');
  h.title = '出發點：' + from.name;
  marks.push({ p: from, dot: h });
  const P = shown.filter(hasPos);
  for (const p of [...P.filter((p) => p.id === picked), ...P.filter((p) => p.id !== picked)]) {
    const on = p.id === picked,
      n = [...p.name],
      dot = mk('button', 'gd' + (on ? ' on' : '') + (mine(p).visited ? ' been' : '')),
      lab = mk('div', 'gl', n.length > 10 ? n.slice(0, 9).join('') + '…' : p.name);
    dot.type = 'button';
    dot.setAttribute('style', color(p.cats[0]));
    dot.title = p.name + (mine(p).visited ? '（去過）' : '');
    dot.setAttribute('aria-label', dot.title);
    dot.dataset.gid = lab.dataset.gid = p.id;
    map.guard?.(dot);
    map.guard?.(lab);
    marks.push({ p, dot, lab, on });
  }
  if (keep)
    [...b.querySelectorAll('button')]
      .find((x) => x.dataset.gid === keep)
      ?.focus({ preventScroll: true });
}
// Always show every dot. Show a name only if it does not overlap another name or dot.
function mapPlace() {
  if (!map?.box || !marks.length) return;
  const boxes = [];
  for (const m of marks) {
    const q = map.xy(m.p);
    if (!q) return;
    m.x = q.x;
    m.y = q.y;
    m.dot.style.left = q.x + 'px';
    m.dot.style.top = q.y + 'px';
    boxes.push([q.x - 7, q.y - 7, q.x + 7, q.y + 7, m]);
  }
  for (const m of marks) {
    if (!m.lab) continue;
    m.lab.style.display = '';
    const w = m.lab.offsetWidth,
      a = m.on ? 12 : 8;
    let ok = false;
    for (const x of [m.x + a, m.x - a - w]) {
      const c = [x, m.y - 10, x + w, m.y + 10];
      if (
        m.on ||
        !boxes.some((b) => b[4] !== m && c[0] < b[2] && c[2] > b[0] && c[1] < b[3] && c[3] > b[1])
      ) {
        m.lab.style.left = x + 'px';
        m.lab.style.top = m.y + 'px';
        boxes.push([...c, {}]);
        ok = true;
        break;
      }
    }
    if (!ok) m.lab.style.display = 'none';
  }
}
function mapUse(m) {
  map = m;
  mapKey = '';
  marks = [];
  mapTheme();
  if (bounds.length) map.fit(bounds);
  selHtml = '';
  draw();
}
function mapTheme() {
  $('map').classList.toggle('dark', dark());
  map?.theme?.();
  for (const c of [...gcards.values(), ...gthumb.values()])
    c.firstChild.style.colorScheme = dark() ? 'dark' : 'light';
}
async function osmStart(note = '') {
  G = false;
  map = null;
  $('list').classList.remove('gon');
  const el = document.createElement('div');
  $('map').replaceChildren(el);
  gnote(note);
  try {
    if (!window.L) {
      const c = document.createElement('link');
      c.rel = 'stylesheet';
      c.href = 'vendor/leaflet.css';
      const css = new Promise((ok, no) => {
        c.onload = ok;
        c.onerror = no;
      });
      document.head.append(c);
      await Promise.all([css, script('vendor/leaflet.js')]);
    }
    const m = L.map(el, { scrollWheelZoom: false }).setView([from.lat, from.lng], 14);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    el.addEventListener(
      'wheel',
      (e) => {
        const on = e.ctrlKey || e.metaKey;
        if (on) e.preventDefault();
        m.scrollWheelZoom[on ? 'enable' : 'disable']();
      },
      { passive: false, capture: true },
    );
    const box = mapBox(m.createPane('dots'));
    box.style.zIndex = 620;
    box.classList.add('leaflet-zoom-hide');
    m.on('zoomend viewreset moveend resize', mapPlace);
    m.on('click', (e) => spotHere(e.latlng.lat, e.latlng.lng));
    new ResizeObserver(() => m.invalidateSize()).observe(el);
    mapUse({
      box,
      xy: (p) => m.latLngToLayerPoint([p.lat, p.lng]),
      fit: (P) =>
        m.fitBounds(
          P.map((p) => [p.lat, p.lng]),
          { padding: [36, 36], maxZoom: 16, animate: false },
        ),
    });
  } catch (e) {
    console.error(e);
    gnote('地圖載入失敗，清單仍可正常使用。');
    draw();
  }
}
// Keep only water, parks, main roads, and district names on the Google base map, in the page colors.
function gstyle() {
  const D = dark(),
    c = D
      ? {
          bg: '#1c1b1a',
          water: '#16232f',
          park: '#1f2418',
          road: '#343331',
          main: '#403e3c',
          txt: '#878580',
          halo: '#100f0f',
        }
      : {
          bg: '#f2f0e5',
          water: '#c6dde8',
          park: '#e2e8cd',
          road: '#fffcf0',
          main: '#ffffff',
          txt: '#878580',
          halo: '#fffcf0',
        };
  const s = (featureType, elementType, ...stylers) => ({ featureType, elementType, stylers });
  return [
    s('all', 'geometry', { color: c.bg }),
    s('all', 'labels.icon', { visibility: 'off' }),
    s('all', 'labels.text.fill', { color: c.txt }),
    s('all', 'labels.text.stroke', { color: c.halo }),
    s('poi', 'all', { visibility: 'off' }),
    s('poi.park', 'geometry', { visibility: 'on' }, { color: c.park }),
    s('transit', 'all', { visibility: 'off' }),
    s('administrative', 'geometry', { visibility: 'off' }),
    s('administrative.neighborhood', 'all', { visibility: 'off' }),
    s('administrative.land_parcel', 'all', { visibility: 'off' }),
    s('water', 'geometry', { color: c.water }),
    s('water', 'labels', { visibility: 'off' }),
    s('road', 'geometry', { color: c.road }),
    s('road', 'geometry.stroke', { visibility: 'off' }),
    s('road', 'labels', { visibility: 'off' }),
    s('road.arterial', 'geometry', { color: c.main }),
    s('road.highway', 'geometry', { color: c.main }),
  ];
}
let gdead = false;
const googleOff = (why) => {
  if (gdead) return;
  gdead = true;
  console.warn('Google 地圖無法使用：' + why);
  osmStart('Google 地圖暫時無法使用，先改用 OpenStreetMap。');
};
window.gm_authFailure = () =>
  googleOff('金鑰不被接受，請檢查 config.js 的金鑰、網址限制和付款帳戶。');
async function mapStart() {
  const key = String(CFG.googleMapsKey || '').trim();
  if (!key) return osmStart();
  $('list').classList.toggle('gon', CFG.googleListPhotos);
  try {
    await new Promise((ok, no) => {
      window.__gready = ok;
      script(
        'https://maps.googleapis.com/maps/api/js?' +
          new URLSearchParams({
            key,
            v: 'weekly',
            loading: 'async',
            language: CFG.language,
            region: CFG.region,
            libraries: 'maps,places',
            callback: '__gready',
          }),
      ).catch(no);
    });
    const [{ Map: GMap }] = await Promise.all([
      google.maps.importLibrary('maps'),
      google.maps.importLibrary('places'),
    ]);
    const el = document.createElement('div');
    $('map').replaceChildren(el);
    const gm = new GMap(el, {
      center: { lat: from.lat, lng: from.lng },
      zoom: 14,
      styles: gstyle(),
      backgroundColor: 'transparent',
      clickableIcons: false,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      gestureHandling: matchMedia('(pointer:coarse)').matches ? 'greedy' : 'cooperative',
    });
    gm.addListener('click', (e) => spotHere(e.latLng.lat(), e.latLng.lng()));
    const o = new google.maps.OverlayView(),
      me = {
        box: null,
        theme: () => gm.setOptions({ styles: gstyle() }),
        guard: (x) => google.maps.OverlayView.preventMapHitsFrom(x),
        xy: (p) => o.getProjection()?.fromLatLngToDivPixel(new google.maps.LatLng(p.lat, p.lng)),
        fit: (P) => {
          const b = new google.maps.LatLngBounds();
          P.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }));
          gm.fitBounds(b, 36);
          if (P.length < 2) gm.setZoom(15);
        },
      };
    o.onAdd = () => {
      me.box = mapBox(document.createElement('div'));
      o.getPanes().overlayMouseTarget.append(me.box);
      if (map === me) mapSync();
    };
    o.draw = () => {
      if (map === me) mapPlace();
    };
    o.onRemove = () => me.box?.remove();
    o.setMap(gm);
    if (gdead) return;
    G = true;
    mapUse(me);
  } catch (e) {
    googleOff(e.message);
  }
}
let gcards = new Map(),
  gtimer = 0;
const byId = (id) => data.places.find((p) => p.id === id);
// Request each Google card once and reuse it. When switching quickly, wait for a pause before loading to save quota.
function gcard(p) {
  clearTimeout(gtimer);
  const id = p.placeId;
  if (!G || !id) return;
  const show = (c) => {
    const slot = $('google');
    if (!slot || picked !== p.id) return;
    if (c.firstChild !== slot.firstChild) slot.replaceChildren(c);
  };
  const card = $('sel').firstElementChild;
  card.classList.add('live'); // reserve the space so nothing jumps when it loads
  if (gcards.has(p.id)) return show(gcards.get(p.id));
  gtimer = setTimeout(() => {
    const c = document.createElement('div'),
      d = document.createElement('gmp-place-details'),
      q = document.createElement('gmp-place-details-place-request');
    q.place = id;
    q.setAttribute('place', id);
    d.append(q);
    for (const n of [
      'media',
      'rating',
      'price',
      'type',
      'opening-hours',
      'address',
      'phone-number',
      'website',
      'reviews',
      'attribution',
    ]) {
      const x = document.createElement('gmp-place-' + n);
      if (n === 'media') x.setAttribute('lightbox-preferred', '');
      d.append(x);
    }
    d.style.colorScheme = dark() ? 'dark' : 'light';
    c.append(d);
    d.addEventListener('gmp-load', () => {
      c.dataset.ok = '1';
      gnote('');
      show(c);
    });
    d.addEventListener('gmp-error', () => {
      gcards.delete(p.id);
      c.remove();
      if (picked === p.id) $('sel').firstElementChild?.classList.remove('live');
      gnote('Google 店家資料暫時載入不了，先顯示存下來的資料。');
    });
    gcards.set(p.id, c);
    show(c);
  }, 350);
}
// List thumbnails: load on scroll, once per place. On an error, stop and keep the color block.
let gthumb = new Map(),
  gwatch = null,
  gstop = false;
function gput(a, c) {
  const old = a.querySelector('.pic');
  if (old && c.dataset.ok === '1') {
    old.replaceWith(c);
    a.classList.add('gt');
  }
}
function gthumbs() {
  gwatch?.disconnect();
  if (!G || !CFG.googleListPhotos) return;
  const wait = new Map();
  gwatch = new IntersectionObserver(
    (E) =>
      E.forEach((e) => {
        const a = e.target;
        clearTimeout(wait.get(a));
        if (e.isIntersecting)
          wait.set(
            a,
            setTimeout(() => {
              gwatch.unobserve(a);
              gload(a.dataset.card);
            }, 400),
          );
      }),
    { rootMargin: '0px' },
  );
  for (const a of $('list').querySelectorAll('article')) {
    const id = a.dataset.card,
      c = gthumb.get(id);
    if (c) gput(a, c);
    else if (byId(id)?.placeId && !gstop && a.querySelector('div.pic')) gwatch.observe(a);
  }
}
function gload(id) {
  if (gthumb.has(id) || gstop || !G) return;
  const c = document.createElement('div'),
    d = document.createElement('gmp-place-details-compact'),
    q = document.createElement('gmp-place-details-place-request');
  c.className = 'gth loading';
  d.setAttribute('orientation', 'vertical');
  q.setAttribute('place', byId(id).placeId);
  d.append(q, document.createElement('gmp-place-media'));
  // Without saved hours, let Google show whether the place is open. This is the same request, so it costs nothing more.
  if (!byId(id).hours) d.append(document.createElement('gmp-place-open-now-status'));
  d.style.colorScheme = dark() ? 'dark' : 'light';
  c.append(d);
  gthumb.set(id, c);
  const at = () => [...$('list').children].find((a) => a.dataset.card === id);
  d.addEventListener('gmp-load', () => {
    c.dataset.ok = '1';
    c.className = 'gth';
    const a = at();
    if (a) gput(a, c);
  });
  d.addEventListener('gmp-error', () => {
    gthumb.delete(id);
    c.remove();
    gstop = true;
  });
  at()?.append(c);
}
$('gps').onclick = () => {
  const m = $('gpsmsg');
  if (!navigator.geolocation) {
    m.textContent = '這個瀏覽器不支援定位。';
    return;
  }
  m.textContent = '定位中…';
  navigator.geolocation.getCurrentPosition(
    (g) => {
      m.textContent = '誤差約 ' + Math.round(g.coords.accuracy) + ' 公尺';
      fitKey = '';
      setFrom({
        name: '我的位置',
        lat: +g.coords.latitude.toFixed(6),
        lng: +g.coords.longitude.toFixed(6),
      });
    },
    (e) => {
      m.textContent =
        e.code === 1
          ? '沒有取得定位權限，可以直接點地圖上的位置。'
          : '抓不到位置，可以直接點地圖上的位置。';
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
  );
};
function setFrom(f) {
  from = f;
  store.set('from', JSON.stringify(f));
  draw();
}
function drawFrom() {
  const n = Object.keys(SPOTS);
  $('from').innerHTML = [...n, ...(n.includes(from.name) ? [] : [from.name])]
    .map((v) => `<option${v === from.name ? ' selected' : ''}>${esc(v)}</option>`)
    .join('');
}
$('from').onchange = (e) => {
  const v = e.target.value;
  if (SPOTS[v]) {
    fitKey = '';
    setFrom({ name: v, ...SPOTS[v] });
  }
};
// Fit the area with the most filtered places. Far-away places stay reachable by panning or zooming out.
function fit() {
  const P = shown.filter(hasPos);
  if (!P.length) return mapFit([from]);
  const n = new Map();
  P.forEach((p) => n.set(p.city, (n.get(p.city) || 0) + 1));
  const top = [...n].sort((a, b) => b[1] - a[1])[0][0],
    G = P.filter((p) => p.city === top);
  mapFit(G.some((p) => km(p) < 15) ? [...G, from] : G);
}
function drawSel() {
  const p = shown.find((x) => x.id === picked);
  if (!p) {
    picked = sure = '';
    $('sel').innerHTML = '';
    return;
  }
  if (selId !== p.id) sure = '';
  const h = detail(p),
    old = $('sel').querySelector('.scrolls'),
    same = old && selId === p.id;
  if (same && h === selHtml) return;
  const y = same ? old.scrollTop : 0,
    wasOpen = !!(same && $('sel').querySelector('.hours')?.open);
  selId = p.id;
  selHtml = h;
  $('sel').innerHTML = h;
  const hours = $('sel').querySelector('.hours');
  if (hours) hours.open = wasOpen;
  loadShots($('sel'));
  gcard(p);
  if (y) $('sel').querySelector('.scrolls').scrollTop = y;
}
// Step through the list in its current filter and order, wrapping at the end. The map does not move.
function turn(d) {
  const a = order(),
    i = a.findIndex((p) => p.id === picked);
  if (i < 0 || a.length < 2) return;
  picked = a[(i + d + a.length) % a.length].id;
  drawSel();
  mapSync();
}
{
  let x0 = null,
    y0 = 0;
  const el = $('sel');
  el.addEventListener(
    'touchstart',
    (e) => {
      // Swipes on the Google card belong to its own photo strip.
      x0 = e.touches.length === 1 && !e.target.closest('#google') ? e.touches[0].clientX : null;
      y0 = e.touches[0].clientY;
    },
    { passive: true },
  );
  el.addEventListener(
    'touchend',
    (e) => {
      if (x0 === null) return;
      const t = e.changedTouches[0],
        dx = t.clientX - x0,
        dy = t.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
    },
    { passive: true },
  );
  el.addEventListener(
    'touchcancel',
    () => {
      x0 = null;
    },
    { passive: true },
  );
}
const shut = () => {
  if (picked) pick(picked);
};
addEventListener('keydown', (e) => {
  if (
    document.querySelector('dialog[open]') ||
    !picked ||
    /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)
  )
    return;
  if (e.key === 'Escape') shut();
  else if (e.key === 'ArrowRight') turn(1);
  else if (e.key === 'ArrowLeft') turn(-1);
});
function pick(id) {
  picked = id === picked ? '' : id;
  drawSel();
  mapSync();
}
const uniq = (a) => [...new Set(a)];
const split = (s) =>
  uniq(
    s
      .split(/[,，、]/)
      .map((x) => x.trim())
      .filter(Boolean),
  );
const count = (k) => {
  const m = new Map();
  pool().forEach((p) =>
    []
      .concat(p[k])
      .filter(Boolean)
      .forEach((v) => m.set(v, (m.get(v) || 0) + 1)),
  );
  return [...m].sort((a, b) => b[1] - a[1]);
};
const chip = (v, n, on) =>
  `<button type="button" data-v="${esc(v)}" aria-pressed="${on}">${esc(v || '全部')}${n ? ' ' + n : ''}</button>`;
// Photos are shrunk and stored in places.json. A file in the photos folder also works, as "photos/name.jpg".
const okPhoto = (x) =>
  /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$|^photos\/[^"'<>&\s:]+\.(jpe?g|png|webp)$/i.test(
    x || '',
  );
let photo = '',
  job = 0;
function setPhoto(x) {
  photo = okPhoto(x) ? x : '';
  $('prev').hidden = $('nophoto').hidden = !photo;
  if (photo) $('prev').src = photo;
  else $('prev').removeAttribute('src');
}
async function shrink(file, size, quality) {
  const b = await createImageBitmap(file),
    k = Math.min(1, size / Math.max(b.width, b.height)),
    c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(b.width * k));
  c.height = Math.max(1, Math.round(b.height * k));
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality);
}
async function take(file) {
  if (!file) return;
  const j = ++job;
  $('msg').textContent = '處理照片中…';
  try {
    const small = await shrink(file, 640, 0.72);
    if (j !== job) return;
    setPhoto(small);
    $('msg').textContent = '';
  } catch (e) {
    if (j === job) $('msg').textContent = '這張照片讀不出來，請改用 JPG 或 PNG。';
  }
}
// Each place has categories (cats) and tags. A category offers every tag its places use, so a tag can appear under several.
const clean = (p) => {
  const o = {};
  for (const k of [
    'id',
    'placeId',
    'name',
    'url',
    'lat',
    'lng',
    'city',
    'cats',
    'tags',
    'price',
    'hours',
    'note',
    'addr',
    'tel',
    'rate',
    'reviews',
    'rated',
    'photo',
    'source',
  ])
    if (p[k] !== undefined && p[k] !== null && p[k] !== '') o[k] = p[k];
  return o;
};
const NONE = '未分類';
const norm = (p) => {
  if (!p.cats?.length) p.cats = [NONE];
  p.tags = p.tags || [];
  p.city = p.city || '';
};
data.places.forEach(norm);
published.forEach(norm);
// The draft remembers a hash of every published place it started from. If places.json has changed since,
// apply only the changes made here to the new version, so places published elsewhere are kept.
const mark = (p) => hash(JSON.stringify(clean(p)));
const marks0 = Object.fromEntries(published.map((p) => [p.id, mark(p)]));
if (drafted && !loadError) {
  const base = draft.base || {},
    mine = new Map(data.places.map((p) => [p.id, p])),
    live = new Set(published.map((p) => p.id)),
    changed = (p) => base[p.id] !== mark(p);
  if (JSON.stringify(base) !== JSON.stringify(marks0)) {
    data.places = [
      ...data.places.filter((p) => !live.has(p.id) && changed(p)),
      ...published
        .filter((p) => mine.has(p.id) || changed(p))
        .map((p) => (mine.has(p.id) && changed(mine.get(p.id)) ? mine.get(p.id) : p)),
    ];
    merged = saveDraft(data.places);
  }
}
// Drop the draft once it has been published.
if (drafted && JSON.stringify(data.places.map(clean)) === JSON.stringify(published.map(clean))) {
  store.del('draft');
  drafted = merged = false;
}
function saveDraft(places) {
  return store.set('draft', JSON.stringify({ base: marks0, places: places.map(clean) }));
}
function subs(cs) {
  const used = new Set(
    pool()
      .filter((p) => p.cats.some((c) => cs.includes(c)))
      .flatMap((p) => p.tags),
  );
  return count('tags')
    .map((x) => x[0])
    .filter((t) => used.has(t));
}
const COLOR = CFG.categories,
  HUES = [
    'pink',
    'peach',
    'yellow',
    'red',
    'teal',
    'mauve',
    'blue',
    'green',
    'sky',
    'flamingo',
    'lavender',
    'gray',
    'brown',
  ];
const color = (c) =>
  `--c:var(--${HUES.includes(COLOR[c]) ? COLOR[c] : HUES[[...c].reduce((a, x) => a + x.codePointAt(0), 0) % HUES.length]})`;
const card = (p, st = status(p)) =>
  `<article data-card="${esc(p.id)}">${okPhoto(p.photo) ? `<button type="button" class="pic" data-pic="${esc(p.id)}" aria-label="放大 ${esc(p.name)} 的照片"><img src="${p.photo}" alt="" loading="lazy"></button>` : `<div class="pic" style="${color(p.cats[0])}" aria-hidden="true">${esc((p.tags[0] || '店家').slice(0, 4)).replace(/^(..)(.+)$/, '$1<br>$2')}</div>`}<div><h3><button type="button" aria-haspopup="true">${esc(p.name)}</button></h3><p>${esc([p.city, ...p.tags].filter(Boolean).join('・'))}${hasPos(p) ? `・<span class="dist">直線 ${far(p)}</span>` : ''}</p><p>${st ? `<span class="${st.open ? 'open' : ''}">${esc(st.text)}</span>${p.price ? '・' : ''}` : `<span class="nohours">營業時間不明${p.price ? '・' : ''}</span>`}${p.price ? '每人約 ' + esc(money(p.price)) : ''}</p>${rated(p) ? `<p>★ ${p.rate.toFixed(1)}（${esc(num(p.reviews || 0))}）</p>` : ''}${p.note ? `<p>${esc(p.note)}</p>` : ''}${brief(p)}<div class="act">${/^https:\/\//.test(p.url) ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Google 地圖</a>` : ''}${route(p)}${EDIT && canEdit() ? `<button type="button" data-id="${esc(p.id)}" aria-label="編輯 ${esc(p.name)}">編輯</button>` : ''}</div></div></article>`;
const num = (n) => Number(n).toLocaleString('en-US'),
  rated = (p) => Number.isFinite(p.rate) && p.rate > 0;
// Detail card for the selected dot, laid out like Google Maps. Rating, address, and phone are stored values, not live ones.
const order = () => shown;
const turnBar = (p) => {
  const a = order();
  return a.length < 2
    ? ''
    : `<div class="turn"><button type="button" data-turn="-1">‹ 上一家</button><span>${a.indexOf(p) + 1} / ${a.length}</span><button type="button" data-turn="1">下一家 ›</button></div>`;
};
function detail(p) {
  const st = status(p),
    link = /^https:\/\//.test(p.url),
    openLink = link
      ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">在 Google Maps 中開啟</a>`
      : '',
    editLink =
      !EDIT && canEdit()
        ? `<button type="button" data-id="${esc(p.id)}">編輯店家資料</button>`
        : '',
    row = (k, v) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : '');
  return `<section aria-label="${esc(p.name)}"><button type="button" id="shut" aria-label="關閉 ${esc(p.name)} 的資料">×</button><div class="scrolls">${okPhoto(p.photo) ? `<button type="button" class="hero" data-pic="${esc(p.id)}" aria-label="放大 ${esc(p.name)} 的照片"><img src="${p.photo}" alt=""></button>` : `<div class="hero none" style="${color(p.cats[0])}" aria-hidden="true">${esc(p.tags[0] || '店家')}</div>`}
<div class="info"><h3>${esc(p.name)}</h3><p class="saved">${rated(p) ? `${p.rate.toFixed(1)}<span class="stars" style="--r:${Math.min(5, p.rate)}" aria-hidden="true">★★★★★</span>(${esc(num(p.reviews || 0))})` : '沒有評分'}${p.price ? '・' + esc(money(p.price)) : ''}</p>
<p>${esc([...p.tags, ...p.cats.filter((c) => c !== NONE && !p.tags.includes(c))].join('・'))}</p>${hoursBox(p, st)}${hasPos(p) ? `<p><span class="dist">直線 ${far(p)}</span></p>` : ''}
${p.note ? `<p class="note">備註：${esc(p.note)}</p>` : ''}${talk(p)}<div class="go">${markBar(p)}${route(p)}${EDIT && canEdit() ? `<button type="button" data-id="${esc(p.id)}">${p.photo ? '編輯' : '編輯／加照片'}</button>` : ''}${rateBar(p)}</div>${openLink || editLink ? `<p class="gopen">${openLink}${editLink}</p>` : ''}
<div id="google"></div><dl class="saved">${row('地址', esc(p.addr || ''))}${row('電話', p.tel ? `<a href="tel:${esc(String(p.tel).replace(/[^\d+]/g, ''))}">${esc(p.tel)}</a>` : '')}</dl>${rated(p) ? `<small class="saved">名單主人的評分${p.rated ? '，' + esc(p.rated.replace(/-/g, '/')) : ''}</small>` : ''}${removeBar(p)}</div></div>${turnBar(p)}</section>`;
}
// ---- Visited marks, notes and deletions, kept in an optional Cloudflare Worker (docs/sync.en.md) ----
// Everyone who is signed in sees all marks and notes and can change only their own. Only the owner deletes places.
const BLANK = { visited: false, rating: 0, note: '', hidden: false, photos: [] };
let key = (SYNC && store.get('key')) || '',
  saved = new Map(), // what the server has confirmed
  own = new Map(), // saved plus changes still being sent
  gone = new Set(), // IDs of deleted places, known to every visitor
  visited = '', // filter: '', 'yes', 'no' or 'good'
  bin = false, // show the deleted places instead of the list
  sure = '', // ID of the place whose delete button was pressed once
  sending = 0,
  version = 0, // goes up on every change, so an older reply cannot undo a newer change
  synced = 0,
  left = new Set(), // IDs of places that were taken out of the Google Maps list, known only to the owner
  onlyLeft = false, // show only those
  waiting = 0, // new places from the Google Maps list that the owner has not confirmed yet
  queue = Promise.resolve();
const NOBODY = { id: '', name: '', owner: false };
let me = NOBODY,
  users = [], // everyone who can sign in
  others = new Map(), // place ID -> [{ name, visited, note, photos }] from other people
  rest = []; // the same marks as the server sent them
// Places in Cloudflare can be changed by the signed-in owner, places.json by anyone in edit mode (as a draft).
const canEdit = () => (cloud ? me.owner : EDIT);
const mine = (p) => own.get(p.id) || BLANK;
const theirs = (p) => others.get(p.id) || [];
// Leave out places that I ('1') or anyone ('2') rated down, or nothing ('0'). This changes only my own view.
let hideBad = store.get('hidebad') || '1';
const hiding = () => (hideBad === '2' && !others.size ? '1' : hideBad);
const skipped = (p) =>
  !bin &&
  !onlyLeft &&
  hiding() !== '0' &&
  (mine(p).rating < 0 || (hiding() === '2' && theirs(p).some((m) => m.rating < 0)));
const pool = () => data.places.filter((p) => gone.has(p.id) === bin && !skipped(p));
const nameOf = (id) => byId(id)?.name || '這家店';
function useSaved() {
  own = new Map(saved);
  gone = new Set([...own].filter(([, m]) => m.hidden).map(([id]) => id));
}
function readSaved(d) {
  const read = (m) => ({
    visited: !!m.visited,
    rating: Math.sign(m.rating) || 0,
    note: String(m.note || ''),
    photos: texts(m.photos),
    hidden: false,
  });
  if (!d?.me?.id) throw Error('bad reply');
  me = d.me;
  users = d.users;
  waiting = d.waiting || 0;
  left = new Set(d.left || []);
  saved = new Map(d.marks.filter((m) => m.user === me.id).map((m) => [m.id, read(m)]));
  for (const id of d.hidden) saved.set(id, { ...(saved.get(id) || BLANK), hidden: true });
  rest = d.marks.filter((m) => m.user !== me.id);
  others = new Map();
  for (const m of rest) {
    const name = users.find((u) => u.id === m.user)?.name;
    if (name) others.set(m.id, [...(others.get(m.id) || []), { name, ...read(m) }]);
  }
  useSaved();
}
// Show the last known state at once, before the server answers.
if (SYNC) {
  try {
    const old = JSON.parse(store.get(key ? 'own' : 'gone'));
    if (key) readSaved(old);
    else gone = new Set(old || []);
  } catch (e) {}
}
const remember = () =>
  store.set(
    'own',
    JSON.stringify({
      me,
      users,
      hidden: [...saved].filter(([, m]) => m.hidden).map(([id]) => id),
      marks: [
        ...rest,
        ...[...saved].map(([id, { visited, rating, note, photos }]) => ({
          user: me.id,
          id,
          visited,
          rating,
          note,
          photos,
        })),
      ],
    }),
  );
const LOST = '同步密碼已經失效。內容會先留著，重新登入後再打開這則筆記，就能儲存。';
const REFUSED = {
  wrong_key: '同步密碼不對。',
  owner_only: '只有名單主人可以這樣做。',
  name_taken: '這個名字已經有人用了。',
  too_many_photos: '照片已經滿了。',
  too_many_friends: '朋友人數已經滿了。',
  already_moved: '店家資料已經搬過了，請重新整理網頁。',
  not_moved: '請先把店家資料搬到 Cloudflare。',
  not_a_list: '這不是 Google 地圖清單的連結。',
  link_not_found: '打不開這個連結，請確認有沒有貼完整。',
  no_list: '請先貼上清單連結。',
  list_unreadable:
    '讀不到清單。請確認清單設成「知道連結的人都能看」；如果設定沒錯，可能是 Google 改版了。',
  place_too_big: '照片太大，請換一張。',
};
async function api(path, k, body, method = body ? 'PUT' : 'GET') {
  const headers = {};
  if (k) headers.Authorization = 'Bearer ' + k;
  if (body) headers['Content-Type'] = typeof body === 'string' ? 'text/plain' : 'application/json';
  let r;
  try {
    r = await fetch(SYNC + path, {
      method,
      headers,
      body: typeof body === 'object' ? JSON.stringify(body) : body,
      signal: AbortSignal.timeout(
        typeof body === 'string' || path.startsWith('/list') || path === '/suggest' ? 60000 : 15000,
      ),
    });
  } catch (e) {
    throw Error('連不上同步服務，請確認網路後再試一次。');
  }
  const reply = await r.json().catch(() => null);
  if (!r.ok || reply === null)
    throw Object.assign(Error(REFUSED[reply?.error] || '同步服務暫時不能用，請稍後再試。'), {
      denied: r.status === 401,
    });
  return reply;
}
let toastTimer = 0;
function toast(text, undo) {
  const [t, b] = $('toast').children;
  t.textContent = text;
  b.hidden = !undo;
  b.onclick = () => {
    $('toast').hidden = true;
    undo();
  };
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').hidden = true), undo ? 8000 : 4000);
}
function setKey(k) {
  key = k;
  version++;
  if (k) store.set('key', k);
  else {
    store.del('key');
    store.del('own');
    // Deleted places stay hidden after signing out; everything private goes away.
    saved = new Map();
    own = new Map();
    others = new Map();
    users = rest = [];
    waiting = 0;
    left = new Set();
    me = NOBODY;
    for (const d of ['medlg', 'listdlg']) if ($(d).open) $(d).close();
    // A note that is being written stays open, and is offered again after signing in.
    if ($('notedlg').open) {
      pad.text = $('notein').value;
      kept = pad;
      $('notemsg').textContent = LOST;
    }
    shots.clear();
    visited = '';
    bin = false;
    store.set('gone', JSON.stringify([...gone]));
  }
  ownerBar();
}
function ownerBar() {
  $('owner').hidden = !SYNC;
  $('owner').textContent = key ? '帳號' : '登入';
  $('add').textContent = '新增店家' + (waiting && canEdit() ? `（${waiting}）` : '');
  for (const b of document.querySelectorAll('[data-way=list]'))
    b.textContent = '從清單匯入' + (waiting ? `（${waiting}）` : '');
  $('add').title = waiting && canEdit() ? `Google 地圖清單有 ${waiting} 家新店等你確認` : '';
}
let again = false; // a reply was dropped because of a change here, so ask once more
async function sync() {
  if (!SYNC) return;
  const v = version,
    k = key;
  synced = Date.now();
  try {
    const [list, marks] = await Promise.all([api('/places'), k ? api('/marks', k) : null]);
    if (sending) return (again = true);
    if (v !== version) return sync();
    if (!Array.isArray(list.places) || !Array.isArray(list.hidden)) throw Error('bad reply');
    if (list.ready) {
      cloud = true;
      drafted = merged = false;
      useList(list.places);
    } else if (cloud) {
      // The database was replaced. Go back to places.json.
      store.del('list');
      return location.reload();
    }
    if (k) {
      readSaved(marks);
      remember();
    } else {
      gone = new Set(list.hidden.map(String));
      store.set('gone', JSON.stringify(list.hidden));
    }
    draw();
  } catch (e) {
    if (v !== version || !k) return;
    if (e.denied) {
      setKey('');
      draw();
      toast('同步密碼已經失效，請重新登入。');
    } else toast('連不上同步服務，先顯示上次的紀錄。');
  }
}
// After the last change has been sent, show what the server has and fetch a reply that was dropped meanwhile.
function settle() {
  if (!sending) {
    if (key) useSaved();
    if (again) {
      again = false;
      sync();
    }
  }
  draw();
}
// Show a change at once and send changes one by one. If one fails, go back to what the server has.
async function save(id, patch) {
  const k = key;
  version++;
  sending++;
  own.set(id, { ...(own.get(id) || BLANK), ...patch });
  if (patch.hidden === true) gone.add(id);
  if (patch.hidden === false) gone.delete(id);
  draw();
  const sent = queue.then(() => api('/marks/' + encodeURIComponent(id), k, patch));
  queue = sent.catch(() => {});
  try {
    await sent;
    if (k === key) saved.set(id, { ...(saved.get(id) || BLANK), ...patch });
  } catch (e) {
    if (e.denied && k === key) setKey('');
    throw e;
  } finally {
    sending--;
    if (k && k === key) remember();
    settle();
  }
}
const saveOrTell = (id, patch) =>
  save(id, patch).then(
    () => true,
    (e) => {
      toast('「' + nameOf(id) + '」沒有存到。' + e.message);
      return false;
    },
  );
// Would I go again?
const RATED = { 1: '頂', '-1': '拉' };
// The same drawing is turned upside down for "no".
const THUMB =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10.5v10H4.7A1.7 1.7 0 0 1 3 18.8v-6.6a1.7 1.7 0 0 1 1.7-1.7zM7 10.5l4.1-7.1c.2-.4.6-.6 1.1-.6a2.2 2.2 0 0 1 2.1 2.8l-1.1 3.9h5.3a2.4 2.4 0 0 1 2.3 3l-1.6 6.1a2.5 2.5 0 0 1-2.4 1.9H7z"/></svg>';
const ONLY_GOOD = '值得再訪';
const ONLY_LEFT = '已從清單移除';
const HIDE_BAD = { 0: '隱藏我不推薦', 1: '隱藏我不推薦', 2: '隱藏有人不推薦' };
const markButton = (p, act, text, more = '') =>
  `<button type="button" data-mark="${act}" data-of="${esc(p.id)}"${more}>${text}</button>`;
function markBar(p) {
  if (!key) return '';
  return gone.has(p.id)
    ? markButton(p, 'restore', '復原到名單')
    : markButton(p, 'visited', '去過', ` aria-pressed="${mine(p).visited}"`) +
        markButton(p, 'note', '筆記');
}
function rateBar(p) {
  if (!key || gone.has(p.id)) return '';
  const thumb = (act, n) =>
    markButton(
      p,
      act,
      THUMB,
      ` class="${act}" aria-pressed="${mine(p).rating === n}" aria-label="${RATED[n]}" title="${RATED[n]}"`,
    );
  return `<span class="rate" role="group" aria-label="評價">${thumb('good', 1)}${thumb('bad', -1)}</span>`;
}
// Deleting affects everyone. The button shows once a place was taken out of the Google Maps list, or in edit mode.
const isLeft = (p) => left.has(p.id) && !gone.has(p.id);
const removeBar = (p) =>
  me.owner && !gone.has(p.id) && (EDIT || isLeft(p))
    ? `<div class="remove">${isLeft(p) ? '<p>已從 Google 地圖清單移除</p>' : ''}<button type="button" class="quiet" data-mark="delete" data-of="${esc(p.id)}">${sure === p.id ? '確定刪除？' : isLeft(p) ? '刪除' : '從名單刪除'}</button></div>`
    : '';
// Photos in notes are not public, so they are fetched with the key and kept in memory only.
const shots = new Map(),
  MAX_SHOTS = 6;
const shotBar = (photos) =>
  photos.length
    ? `<div class="shots">${photos
        .map(
          (id, i) =>
            `<button type="button" data-shot="${esc(id)}" aria-label="放大筆記照片 ${i + 1}"><img alt=""></button>`,
        )
        .join('')}</div>`
    : '';
const matches = (m) => ({ yes: m.visited, no: !m.visited, good: m.rating > 0 })[visited];
// Everyone's marks on one place, mine first. A rating already says the person has been there.
const said = (p) =>
  [{ ...mine(p), name: '我', self: true }, ...theirs(p)].filter(
    (m) => m.visited || m.note || m.photos.length,
  );
const verdict = (m) =>
  m.rating
    ? `<span class="verdict ${m.rating > 0 ? 'yes' : 'no'}">${THUMB}${RATED[m.rating]}</span>`
    : m.visited
      ? '<span class="verdict">去過</span>'
      : '';
// On the card each person gets a block, like a comment. My own block is left out when the buttons already say it all.
const talk = (p) => {
  const all = said(p).filter((m) => !m.self || m.note || m.photos.length);
  return all.length
    ? `<ul class="talk" aria-label="筆記和評價">${all
        .map(
          (m) =>
            `<li><p class="who"><strong>${esc(m.name)}</strong>${verdict(m)}</p>${m.note ? `<p class="own">${esc(m.note)}</p>` : ''}${shotBar(m.photos)}</li>`,
        )
        .join('')}</ul>`
    : '';
};
// In the list each person gets one short line.
const brief = (p) =>
  said(p)
    .map(
      (m) =>
        `<p class="brief"><strong>${esc(m.name)}</strong> ${verdict(m)} ${esc(m.note)}${m.photos.length ? `（照片 ${m.photos.length} 張）` : ''}</p>`,
    )
    .join('');
async function getShot(id) {
  if (!shots.has(id)) {
    const k = key,
      src = 'data:image/jpeg;base64,' + (await api('/photos/' + encodeURIComponent(id), k));
    if (!okPhoto(src)) throw Error('bad photo');
    if (k === key) shots.set(id, src);
    return src;
  }
  return shots.get(id);
}
function loadShots(box) {
  for (const b of box.querySelectorAll('[data-shot]')) {
    const i = b.querySelector('img'),
      id = b.dataset.shot;
    if (shots.has(id)) i.src = shots.get(id);
    else
      getShot(id).then(
        (src) => (i.src = src),
        () => b.classList.add('failed'),
      );
  }
}
// The open note: { id, user, text, note, had, shots }. note and had are what the server had when it was opened, and
// shots are the photos in the window: { id, src } where src is set only for new ones. Opening another note makes a
// new object, so a save that is still running keeps its own data.
let pad = { shots: [] },
  kept = null, // a note that could not be saved because the password stopped working
  shotJob = Promise.resolve();
function drawNoteShots() {
  $('noteshots').innerHTML = pad.shots
    .map(
      (s, i) =>
        `<span data-shot="${esc(s.id)}"><img alt="筆記照片 ${i + 1}"><button type="button" data-drop="${esc(s.id)}" aria-label="移除照片 ${i + 1}">×</button></span>`,
    )
    .join('');
  pad.shots.forEach((s, i) => {
    if (s.src) $('noteshots').children[i].querySelector('img').src = s.src;
  });
  $('noteshots')
    .querySelectorAll('[data-shot]')
    .forEach((b, i) => {
      if (pad.shots[i].src) b.removeAttribute('data-shot');
    });
  loadShots($('noteshots'));
}
function addShots(files) {
  const n = pad;
  shotJob = shotJob.then(async () => {
    for (const f of files) {
      if (pad !== n || !$('notedlg').open) return;
      if (pad.shots.length >= MAX_SHOTS) {
        $('notemsg').textContent = `每家店最多 ${MAX_SHOTS} 張照片。`;
        return;
      }
      $('notemsg').textContent = '處理照片中…';
      try {
        let src = '';
        // The server takes about 500 KB per photo, so shrink detailed photos further.
        for (const [size, quality] of [
          [1280, 0.75],
          [1280, 0.55],
          [960, 0.5],
        ]) {
          src = await shrink(f, size, quality);
          if (src.length < 690000) break;
        }
        if (pad !== n || !$('notedlg').open) return;
        pad.shots.push({ id: crypto.randomUUID(), src });
        $('notemsg').textContent = '';
        drawNoteShots();
      } catch (e) {
        $('notemsg').textContent = '這張照片讀不出來，請改用 JPG 或 PNG。';
      }
    }
  });
  return shotJob;
}
// Send new and removed photos. Each success is recorded at once, so a retry sends only what is left.
async function saveShots(n) {
  const k = key,
    { id } = n,
    has = (x) => (saved.get(id) || BLANK).photos.includes(x),
    done = (change) => {
      if (k !== key) throw Error('已經登出。');
      const photos = change((saved.get(id) || BLANK).photos);
      for (const m of [saved, own]) m.set(id, { ...(m.get(id) || BLANK), photos });
      remember();
    };
  version++;
  sending++;
  try {
    // Remove only what was removed in this window, so photos added on another device stay.
    for (const x of n.had.filter((x) => has(x) && !n.shots.some((s) => s.id === x))) {
      await api('/photos/' + encodeURIComponent(x), k, undefined, 'DELETE');
      done((all) => all.filter((y) => y !== x));
      shots.delete(x);
    }
    for (const s of n.shots.filter((s) => s.src && !has(s.id))) {
      await api(
        `/photos/${s.id}?place=${encodeURIComponent(id)}`,
        k,
        s.src.slice(s.src.indexOf(',') + 1),
      );
      shots.set(s.id, s.src);
      done((all) => [...all, s.id]);
    }
  } catch (e) {
    if (e.denied && k === key) setKey('');
    throw e;
  } finally {
    sending--;
    settle();
  }
}
async function onMark(act, id) {
  if (act === 'note') {
    const { note, photos } = own.get(id) || BLANK;
    pad =
      kept?.id === id && kept.user === me.id
        ? kept
        : { id, user: me.id, text: note, note, had: photos, shots: photos.map((x) => ({ id: x })) };
    kept = null;
    $('notet').textContent = nameOf(id);
    $('notein').value = pad.text;
    $('notemsg').textContent = $('notefile').value = '';
    $('notedlg').querySelector('.row button').disabled = !!pad.saving;
    drawNoteShots();
    $('notedlg').showModal();
  } else if (act === 'visited') {
    // A rating only makes sense for a place I have been to, so the two change together.
    const m = own.get(id) || BLANK;
    saveOrTell(id, m.visited ? { visited: false, rating: 0 } : { visited: true });
  } else if (act === 'good' || act === 'bad') {
    const n = act === 'good' ? 1 : -1,
      { rating, visited: seenIt } = own.get(id) || BLANK;
    const done = await saveOrTell(id, rating === n ? { rating: 0 } : { visited: true, rating: n });
    if (done && rating !== n && skipped({ id }))
      toast(`「${nameOf(id)}」已從清單隱藏，關掉上面的「${HIDE_BAD[hiding()]}」就看得到。`, () =>
        saveOrTell(id, { visited: seenIt, rating }),
      );
  } else if (act === 'restore') {
    if (await saveOrTell(id, { hidden: false })) toast('已復原「' + nameOf(id) + '」。');
  } else if (sure !== id) {
    sure = id;
    drawSel();
  } else {
    sure = '';
    if (await saveOrTell(id, { hidden: true }))
      toast('已刪除「' + nameOf(id) + '」。', () => onMark('restore', id));
  }
}
$('notedlg').querySelector('form').onsubmit = async (e) => {
  e.preventDefault();
  const n = pad,
    b = $('notedlg').querySelector('.row button'),
    text = $('notein').value.trim(),
    shown = () => pad === n && $('notedlg').open;
  if (n.saving) return;
  if (!key) return ($('notemsg').textContent = LOST);
  n.saving = b.disabled = true;
  $('notemsg').textContent = '儲存中…';
  try {
    await shotJob; // photos still being prepared
    if (shown()) $('notemsg').textContent = '儲存中…';
    // Send the text only if it was changed here, so an older window cannot undo a newer note.
    if (text !== n.note) {
      await save(n.id, { note: text });
      n.note = text;
    }
    await saveShots(n);
    if (shown()) $('notedlg').close();
  } catch (x) {
    const why = x.denied ? LOST : '沒有存到，內容還在上面。' + x.message;
    if (shown()) $('notemsg').textContent = why;
    else toast('「' + nameOf(n.id) + '」的筆記沒有存到。' + x.message);
  }
  n.saving = false;
  if (pad === n) b.disabled = false;
};
$('keydlg').querySelector('form').onsubmit = async (e) => {
  e.preventDefault();
  const k = $('keyin').value.trim();
  $('keymsg').textContent = '登入中…';
  try {
    // Only plain ASCII can be sent in a header.
    if (!/^[\x21-\x7e]+$/.test(k)) throw Error('同步密碼不對。');
    const list = await api('/marks', k);
    setKey(k);
    readSaved(list);
    toast('已登入：' + me.name);
    remember();
    $('keydlg').close();
    draw();
  } catch (x) {
    $('keymsg').textContent = x.message;
  }
};
$('notefile').onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  addShots(files);
};
$('notedlg').addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
  if (files.length) {
    e.preventDefault();
    addShots(files);
  }
});
$('noteshots').onclick = (e) => {
  const b = e.target.closest('[data-drop]');
  if (!b) return;
  pad.shots = pad.shots.filter((s) => s.id !== b.dataset.drop);
  $('notemsg').textContent = '';
  drawNoteShots();
};
for (const d of ['keydlg', 'notedlg', 'medlg', 'listdlg'])
  $(d).querySelector('[data-close]').onclick = () => $(d).close();
$('owner').onclick = () => {
  if (key) return openAccount();
  $('keyin').value = $('keymsg').textContent = '';
  $('keydlg').showModal();
};
// Account window: who I am and signing out; for the owner also names, friends and their passwords.
let removing = '';
function openAccount() {
  removing = '';
  $('memsg').textContent = $('invite').innerHTML = $('palname').value = '';
  drawAccount();
  $('medlg').showModal();
}
function openWatch() {
  $('listmsg').textContent = '';
  $('listdlg').showModal();
  loadWatch();
}
// The Google Maps list that is checked for new places, by hand or once a day.
let finds = [], // new places in the list window
  listBusy = false, // a change or an AI run started in the list window is still going
  editingRow = '', // ID of the place whose categories are being changed
  stopSorting = false;
const plans = new Map(); // place ID -> { cats, tags, offered, problem, mine }: suggestions, until the place is added
function planBox(p, plan) {
  const open = editingRow === p.id,
    text =
      (plan.cats.join('・') || '未分類') + (plan.tags.length ? '｜' + plan.tags.join('・') : ''),
    chips = (kind, all) =>
      `<div class="chips" data-kind="${kind}">${all.map((v) => chip(v, 0, plan[kind].includes(v))).join('')}</div>`;
  return `<div class="plan"><div class="say"><span>${plan.mine || plan.problem ? '分類：' : plan.cats.length ? 'AI 建議：' : 'AI 判斷不出來，先放'}<b>${esc(text)}</b></span><button type="button" class="quiet" data-plan aria-expanded="${open}">${open ? '完成' : '修改'}</button></div>${plan.problem ? `<small>${esc(WHY[plan.problem] || plan.problem)}</small>` : ''}${
    open
      ? `<p>大類，第一個選的是主要分類</p>${chips(
          'cats',
          Object.keys(COLOR).filter((c) => c !== NONE),
        )}<p>細項</p>${chips('tags', [
          ...new Set([...subs(plan.cats), ...plan.offered, ...plan.tags]),
        ])}<input data-newtag aria-label="自創細項" placeholder="自創細項，按 Enter 加入" autocomplete="off">`
      : ''
  }</div>`;
}
function foundRow(p, on = false) {
  const plan = plans.get(p.id);
  return `<div class="line"><label class="check"><input type="checkbox" value="${esc(p.id)}"${on ? ' checked' : ''}><span>${esc(p.name)}${p.note ? `<small>${esc(p.note)}</small>` : ''}</span></label><a href="${esc(p.url)}" target="_blank" rel="noopener">地圖</a></div>${plan ? planBox(p, plan) : ''}`;
}
function drawRow(id) {
  const li = $('foundlist').querySelector(`[data-row="${CSS.escape(id)}"]`),
    p = finds.find((x) => x.id === id);
  if (li && p) li.innerHTML = foundRow(p, li.querySelector('.line input').checked);
}
function drawWatch({ url, auto, last, waiting: found, skipped }) {
  $('listurl').value = url;
  $('listauto').checked = auto;
  const when =
    last &&
    new Date(last.at).toLocaleString(CFG.language, { dateStyle: 'short', timeStyle: 'short' });
  $('liststate').textContent = !last
    ? '還沒有檢查過。'
    : `上次檢查：${when}。` +
      (last.error
        ? REFUSED[last.error] || '同步服務出錯，請再試一次。'
        : (found.length ? `有 ${found.length} 家新店等你確認。` : '沒有新店。') +
          (last.failed ? `有 ${last.failed} 個項目讀不到。` : '') +
          (last.complete === false ? '清單沒有讀完整，這次沒有檢查移除的店。' : ''));
  finds = found;
  $('foundlist').innerHTML = found
    .map((p) => `<li data-row="${esc(p.id)}">${foundRow(p)}</li>`)
    .join('');
  $('found').hidden = !found.length;
  $('foundall').checked = false;
  $('unskip').hidden = !skipped;
  $('unskip').textContent = `重新列出略過的 ${skipped} 家`;
  drawFound();
}
const chosen = () =>
  [...$('foundlist').querySelectorAll('.line input:checked')].map((x) => x.value);
// A failed suggestion can be asked for again, until the owner chooses the categories.
const unsorted = (id) => !plans.has(id) || !!plans.get(id).problem;
function drawFound() {
  const m = data.places.filter(isLeft).length;
  $('showleft').hidden = !m;
  $('showleft').textContent = `查看已從清單移除的 ${m} 家`;
  const n = chosen().length;
  const rest = chosen().filter(unsorted).length;
  $('foundadd').textContent = rest ? `讓 AI 分類 ${rest} 家` : `確認加入 ${n} 家`;
  $('foundadd').disabled = $('foundskip').disabled = listBusy || !n;
  $('foundall').checked = n > 0 && n === $('foundlist').children.length;
}
async function loadWatch() {
  const k = key;
  $('liststate').textContent = '';
  try {
    const d = await api('/list', k);
    if (k === key) drawWatch(d);
  } catch (e) {
    if (k === key) $('liststate').textContent = e.message;
  }
}
const manageList = (work) => manage(work, 'watch', $('listmsg'));
const saveWatch = (k) =>
  api('/list', k, { url: $('listurl').value.trim(), auto: $('listauto').checked });
$('watch').onsubmit = (e) => {
  e.preventDefault();
  if ($('listauto').checked && !$('listurl').value.trim())
    return ($('listmsg').textContent = REFUSED.no_list);
  manageList(async (k) => {
    drawWatch(await saveWatch(k));
    toast('已儲存清單設定。');
  });
};
const checkNow = async (k) => {
  $('liststate').textContent = '檢查清單中…';
  try {
    await api('/list', k, {}, 'POST');
  } finally {
    await loadWatch();
  }
};
$('listnow').onclick = () => {
  if (!$('listurl').value.trim()) return ($('listmsg').textContent = REFUSED.no_list);
  manageList(async (k) => {
    await saveWatch(k);
    await checkNow(k);
  });
};
$('showleft').onclick = () => {
  $('listdlg').close();
  $('clear').onclick();
  onlyLeft = true;
  draw();
  $('list').scrollIntoView();
};
$('foundlist').onchange = (e) => {
  if (e.target.matches('[data-newtag]')) addTags(e.target);
  drawFound();
};
$('foundall').onchange = (e) => {
  for (const x of $('foundlist').querySelectorAll('.line input')) x.checked = e.target.checked;
  drawFound();
};
$('foundskip').onclick = () => {
  const ids = chosen();
  manageList(async (k) => drawWatch(await api('/list/skip', k, { ids }, 'POST')));
};
// The first press asks for categories, the second one adds the places with the categories shown.
$('foundadd').onclick = () => {
  const ids = chosen(),
    rest = ids.filter(unsorted);
  if (rest.length) return manageList((k) => sortFound(rest, k));
  const confirmed = (kind) => Object.fromEntries(ids.map((id) => [id, plans.get(id)[kind]])),
    [cats, tags] = [confirmed('cats'), confirmed('tags')];
  manageList(async (k) => {
    drawWatch(await api('/list/add', k, { ids, cats, tags }, 'POST'));
    ids.forEach((id) => plans.delete(id));
    toast(`已加入 ${ids.length} 家店。`);
  });
};
async function sortFound(ids, k) {
  const todo = [...ids];
  let done = 0;
  stopSorting = false;
  $('foundstop').hidden = $('foundstop').disabled = false;
  const work = async () => {
    while (todo.length && !stopSorting && $('listdlg').open && k === key) {
      const id = todo.shift();
      let r;
      try {
        r = await suggest(
          finds.find((p) => p.id === id),
          k,
        );
      } catch (e) {
        r = { cats: [], tags: [], problem: e.message };
        if (e.denied) throw e;
      }
      plans.set(id, { cats: r.cats, tags: r.tags, offered: r.tags, problem: r.problem });
      drawRow(id);
      $('listmsg').textContent = `AI 分類中，完成 ${++done} / ${ids.length} 家…`;
      // Every other place would fail in the same way, so leave them for the owner to sort.
      if (r.problem === 'ai_unavailable')
        for (const rest of todo.splice(0)) {
          plans.set(rest, { cats: [], tags: [], offered: [], problem: r.problem });
          drawRow(rest);
        }
    }
  };
  try {
    await Promise.all([work(), work(), work()]);
  } finally {
    $('foundstop').hidden = true;
  }
  // The same button now adds the places, so show the suggestions first.
  const first = ids.find((id) => plans.has(id));
  if (!first) return '';
  $('foundlist')
    .querySelector(`[data-row="${CSS.escape(first)}"]`)
    ?.scrollIntoView({ block: 'nearest' });
  const failed = ids.filter(unsorted).length;
  if (failed)
    return `還沒加入。有 ${failed} 家沒有分類好，可以再按一次「讓 AI 分類」，或按「修改」自己選。`;
  return '分類好了，還沒加入。請先看每家店下方的分類，要改就按「修改」，沒問題再按「確認加入」。';
}
$('foundstop').onclick = () => (stopSorting = true);
$('foundlist').onclick = (e) => {
  const b = e.target.closest('.plan button');
  if (!b) return;
  const id = b.closest('li').dataset.row;
  if ('plan' in b.dataset) {
    const old = editingRow;
    editingRow = old === id ? '' : id;
    if (old) drawRow(old);
  } else {
    const plan = plans.get(id),
      v = b.dataset.v,
      { kind } = b.parentNode.dataset;
    plan[kind] = plan[kind].includes(v) ? plan[kind].filter((c) => c !== v) : [...plan[kind], v];
    plan.problem = '';
    plan.mine = true; // changed by the owner
  }
  const kind = b.parentNode.dataset.kind; // read before the row is drawn again
  drawRow(id);
  drawFound();
  const row = $('foundlist').querySelector(`[data-row="${CSS.escape(id)}"]`);
  row
    .querySelector(
      kind ? `[data-kind=${kind}] [data-v="${CSS.escape(b.dataset.v)}"]` : '[data-plan]',
    )
    ?.focus({ preventScroll: true });
};
// Typing a new tag. Enter must not submit the list settings around it.
const addTags = (box) => {
  const id = box.closest('li').dataset.row,
    plan = plans.get(id),
    more = split(box.value).filter((t) => !plan.tags.includes(t));
  if (!more.length) return;
  plan.tags = [...plan.tags, ...more];
  plan.problem = '';
  plan.mine = true;
  plan.offered = [...new Set([...plan.offered, ...more])];
  drawRow(id);
};
$('foundlist').onkeydown = (e) => {
  if (e.key !== 'Enter' || !e.target.matches('[data-newtag]')) return;
  e.preventDefault();
  if (e.isComposing) return;
  const { row } = e.target.closest('li').dataset;
  addTags(e.target);
  drawFound();
  $('foundlist')
    .querySelector(`[data-row="${CSS.escape(row)}"] [data-newtag]`)
    ?.focus();
};
$('unskip').onclick = () =>
  manageList(async (k) => {
    await api('/list/skip', k, { ids: [] }, 'POST');
    await checkNow(k);
  });
function drawAccount() {
  $('mename').textContent = '目前登入：' + me.name;
  $('pals').hidden = !me.owner;
  if (!me.owner) return;
  $('myname').value = me.name;
  $('move').hidden = cloud;
  const friends = users.filter((u) => u.id !== me.id);
  $('pallist').innerHTML =
    friends
      .map(
        (u) =>
          `<li><span>${esc(u.name)}</span><button type="button" class="quiet" data-rekey="${esc(u.id)}">換密碼</button><button type="button" class="quiet" data-remove="${esc(u.id)}">${removing === u.id ? '確定移除？' : '移除'}</button></li>`,
      )
      .join('') || '<li><span>還沒有加朋友。</span></li>';
}
function showInvite(name, pass) {
  const text = `${location.origin}${location.pathname}\n同步密碼：${pass}`;
  $('invite').innerHTML =
    `<p>${esc(name)}的密碼只會顯示這一次，請現在複製後傳給對方：</p><output>${esc(pass)}</output><button type="button">複製網址和密碼</button>`;
  $('invite').querySelector('button').onclick = async (e) => {
    try {
      await navigator.clipboard.writeText(text);
      e.target.textContent = '已複製';
    } catch (x) {
      $('memsg').textContent = '複製不了，請直接選取上面的密碼。';
    }
  };
}
// Run one change on the server, then read everything again so the window shows what is stored.
async function manage(work, area = 'pals', told = $('memsg')) {
  const k = key,
    box = $(area).querySelectorAll('button');
  told.textContent = '處理中…';
  if (area === 'watch') listBusy = true;
  box.forEach((b) => (b.disabled = true));
  try {
    const note = await work(k); // some changes end with a message for the owner
    told.textContent = typeof note === 'string' ? note : '';
  } catch (e) {
    told.textContent = e.message;
  }
  if (area === 'watch') listBusy = false;
  box.forEach((b) => (b.disabled = false));
  drawFound();
  await sync();
  if (k !== key) return;
  drawAccount();
  drawFound();
}
$('addpal').onsubmit = (e) => {
  e.preventDefault();
  const name = $('palname').value.trim();
  if (!name) return ($('memsg').textContent = '請填朋友的名字。');
  $('invite').innerHTML = '';
  manage(async (k) => {
    const u = await api('/users', k, { name }, 'POST');
    $('palname').value = '';
    showInvite(u.name, u.key);
  });
};
$('rename').onsubmit = (e) => {
  e.preventDefault();
  const name = $('myname').value.trim();
  if (!name) return ($('memsg').textContent = '請填你的名字。');
  manage((k) => api('/users/' + me.id, k, { name }));
};
$('pallist').onclick = (e) => {
  const { rekey, remove } = e.target.dataset,
    id = rekey || remove;
  if (!id) return;
  const name = users.find((u) => u.id === id)?.name;
  if (remove && removing !== id) {
    removing = id;
    drawAccount();
    $('memsg').textContent = `移除後，${name}寫的筆記、照片和去過紀錄都會刪除，不能復原。`;
    $('pallist').querySelector(`[data-remove="${id}"]`)?.focus();
    return;
  }
  removing = '';
  $('invite').innerHTML = '';
  manage(async (k) => {
    if (remove) return api('/users/' + id, k, undefined, 'DELETE');
    showInvite(name, (await api('/users/' + id, k, { newKey: true })).key);
  });
};
$('move').querySelector('button').onclick = () =>
  manage(async (k) => {
    await moveList(k);
    useList(data.places);
    cloud = true;
    drafted = merged = false;
    store.del('draft');
    toast('店家資料已經搬到 Cloudflare。');
  });
$('signout').onclick = () => {
  setKey('');
  draw();
  toast('已登出，這台裝置上的筆記和去過紀錄已清除。');
};
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - synced > 30000) sync();
});
let seen = '';
const sig = () => data.places.map((p) => status(p)?.text).join();
function draw() {
  editBar();
  ownerBar();
  if (!me.owner || !gone.size) bin = false;
  const anyGood = [...own.values()].some((m) => m.rating > 0);
  if (visited === 'good' && !anyGood) visited = '';
  const anyLeft = data.places.some(isLeft);
  if (!anyLeft) onlyLeft = false;
  if (bin && !data.places.some((p) => gone.has(p.id))) bin = false;
  const K = count('cats'),
    C = count('city');
  if (!K.some((x) => x[0] === cat)) cat = '';
  const S = cat ? subs([cat]) : [];
  tags = tags.filter((t) => S.includes(t));
  if (!C.some((x) => x[0] === city)) city = '';
  $('cities').innerHTML = chip('', 0, !city) + C.map(([v, n]) => chip(v, n, v === city)).join('');
  $('cats').innerHTML =
    chip('', 0, !cat) +
    K.map(([v, n]) => chip(v, n, v === cat).replace('<button', `<button style="${color(v)}"`)).join(
      '',
    );
  $('tags').innerHTML = S.length > 1 ? S.map((v) => chip(v, 0, tags.includes(v))).join('') : '';
  $('state').innerHTML =
    chip('營業中', 0, now) +
    PRICE.map((v) =>
      chip(v, 0, prices.includes(v)).replace('>' + esc(v), '>' + esc(money(v))),
    ).join('') +
    (key
      ? chip('去過', 0, visited === 'yes') +
        chip('還沒去', 0, visited === 'no') +
        (anyGood ? chip(ONLY_GOOD, 0, visited === 'good') : '') +
        (anyLeft ? chip(ONLY_LEFT, 0, onlyLeft) : '') +
        (me.owner && gone.size ? chip('已刪除', 0, bin) : '') +
        '<i class="br"></i>' +
        chip(HIDE_BAD[hiding()], 0, hiding() !== '0').replace(
          '<button',
          `<button class="hollow${hiding() === '2' ? ' anyone' : ''}"`,
        )
      : '');
  const st = new Map(data.places.map((p) => [p, status(p)]));
  seen = sig();
  const k = q.trim().toLowerCase();
  let hit = pool().filter(
    (p) =>
      (!cat || p.cats.includes(cat)) &&
      (!city || p.city === city) &&
      (!now || !st.get(p) || st.get(p).open) && // null means the hours are not known
      (!prices.length || prices.includes(p.price)) &&
      (!visited || matches(mine(p))) &&
      (!onlyLeft || isLeft(p)) &&
      (!tags.length || tags.some((t) => p.tags.includes(t))) &&
      (!k ||
        [
          p.name,
          p.city,
          p.note,
          mine(p).note,
          ...theirs(p).map((m) => m.note),
          ...p.cats,
          ...p.tags,
        ]
          .join(' ')
          .toLowerCase()
          .includes(k)),
  );
  if (near) hit.sort((a, b) => (hasPos(a) ? km(a) : 1e9) - (hasPos(b) ? km(b) : 1e9));
  // Places without saved hours cannot be checked, so list them after the open ones instead of leaving them out.
  const unsure = now ? hit.filter((p) => !st.get(p)) : [],
    known = hit.length - unsure.length;
  if (unsure.length) hit = [...hit.filter((p) => st.get(p)), ...unsure];
  $('count').textContent = unsure.length
    ? `${known} 家營業中，${unsure.length} 家不確定`
    : hit.length + ' 家店';
  $('clear').hidden = !(
    city ||
    cat ||
    tags.length ||
    k ||
    now ||
    prices.length ||
    visited ||
    onlyLeft ||
    bin
  );
  $('list').innerHTML =
    hit
      .map(
        (p, i) =>
          (unsure.length && i === known
            ? `<p class="part">這 ${unsure.length} 家沒有存營業時間，${G && CFG.googleListPhotos ? '請看照片下方 Google 的狀態' : '請先確認有沒有開'}。</p>`
            : '') + card(p),
      )
      .join('') ||
    `<p>${esc(loadError || (data.places.length ? '沒有符合的店，換個標籤或清除篩選試試。' : '名單還是空的。在網址後面加上 ?edit 就能新增第一家店。'))}</p>`;
  gthumbs();
  shown = hit;
  drawFrom();
  $('near').setAttribute('aria-pressed', near);
  const fk = [city, cat, tags, k, now, prices, visited, onlyLeft, bin, hiding()].join('|');
  if (fk !== fitKey) {
    fitKey = fk;
    fit();
  }
  drawSel();
  mapSync();
}
const F = ['name', 'url', 'pos', 'city', 'cats', 'tags', 'price', 'hours', 'note'];
const read = () => ({ ...Object.fromEntries(F.map((k) => [k, $('f-' + k).value])), photo });
let offered = []; // tags the AI suggested for the form, still shown after they are switched off
function picks() {
  const cs = split($('f-cats').value),
    on = split($('f-tags').value);
  // Categories from config.js first, then any others already in use.
  const all = new Set([...Object.keys(COLOR), ...count('cats').map((x) => x[0])]);
  $('cpick').innerHTML = [...all]
    .filter((v) => v !== NONE)
    .map((v) => chip(v, 0, cs.includes(v)))
    .join('');
  $('pick').innerHTML = [...new Set([...subs(cs), ...offered, ...on])]
    .map((v) => chip(v, 0, on.includes(v)))
    .join('');
}
function open(id, vals) {
  editing = id;
  before = data.places.find((x) => x.id === id);
  armed = false;
  opened++;
  $('ways').hidden = !cloud || !!id;
  $('save').disabled = false;
  const p = data.places.find((x) => x.id === id);
  const v =
    vals ||
    (p
      ? {
          ...p,
          cats: p.cats.filter((c) => c !== NONE).join(', '),
          tags: p.tags.join(', '),
          hours: showHours(p.hours),
          pos: hasPos(p) ? p.lat + ', ' + p.lng : '',
        }
      : {});
  // Keep a price that is no longer in config.js, so saving does not erase it.
  $('f-price').querySelector('[data-old]')?.remove();
  if (v.price && !PRICE.includes(v.price)) {
    const o = new Option(money(v.price), v.price);
    o.dataset.old = '1';
    $('f-price').append(o);
  }
  F.forEach((k) => ($('f-' + k).value = v[k] || ''));
  job++;
  $('f-photo').value = '';
  setPhoto(v.photo);
  // A new place needs only its link. Name and location appear when the link does not contain them.
  $('more').hidden = $('basics').hidden = $('catbox').hidden = !p;
  $('catlabel').hidden = !p;
  $('tagbox').hidden = false;
  offered = [];
  $('sugmsg').hidden = true;
  $('save').textContent = '儲存';
  reading = suggesting = null;
  $('dt').textContent = p ? '編輯店家' : '新增店家';
  // In Cloudflare, only places that no list check covers or that left the list can be deleted here.
  $('del').hidden = !p || (cloud && !EDIT && p.source !== 'web' && !isLeft(p));
  $('del').textContent = '刪除';
  $('msg').textContent = '';
  $('cl').innerHTML = count('city')
    .map(([c]) => `<option value="${esc(c)}">`)
    .join('');
  picks();
  $('urlmsg').textContent = '';
  $('dlg').showModal();
}
// Edit mode: changes stay in this browser until places.json is downloaded and uploaded to GitHub.
const repo = (() => {
  const m = location.hostname.match(/^([\w-]+)\.github\.io$/i);
  if (!m) return '';
  const d = location.pathname.split('/')[1];
  return `https://github.com/${m[1]}/${d && !/\.html$/.test(d) ? d : m[1] + '.github.io'}`;
})();
function editBar() {
  $('add').hidden = !canEdit();
  $('editbar').hidden = !EDIT || (cloud && me.owner);
  $('dl').hidden = cloud;
  if (cloud) {
    $('editmsg').textContent = '只有名單主人登入後才能新增和修改店家。';
    $('drop').hidden = $('up').hidden = true;
    return;
  }
  $('editmsg').textContent = drafted
    ? (merged ? '名單在別處更新過，已經合併你的修改。' : '有還沒公開的修改。') +
      '下載後上傳到 GitHub 就會更新。'
    : '編輯模式：修改只會先存在這個瀏覽器。';
  $('drop').hidden = !drafted;
  $('up').hidden = !repo || !drafted;
  if (repo) $('up').href = repo + '/upload';
}
let reading = null; // the short link being read, if any
let before; // the edited place as it was when the form opened
let opened = 0; // goes up whenever the form opens, so a slow reply cannot close a newer form
async function commit(places, p) {
  if (cloud) return publish(p);
  if (!saveDraft(places)) {
    $('msg').textContent =
      '照片太多，瀏覽器存不下。請先下載 places.json，或把照片放進 photos 資料夾。';
    return;
  }
  data.places = places;
  drafted = true;
  $('dlg').close();
  editBar();
  draw();
}
const FIELDS = 'name url lat lng placeId city cats tags price hours photo note'.split(' '); // set by the form
// Store one place in Cloudflare. It is online as soon as this succeeds.
async function publish(p) {
  const form = opened;
  $('save').disabled = true;
  $('msg').textContent = '儲存中…';
  version++;
  sending++;
  try {
    const path = '/places/' + encodeURIComponent(p.id);
    if (editing === p.id && before) {
      // Send only what was changed in the form, and then read what others changed meanwhile.
      const [a, b] = [clean(before), clean(p)];
      const changed = FIELDS.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      await api(path + '?change', key, Object.fromEntries(changed.map((k) => [k, b[k] ?? null])));
      again = true;
    } else await api(path, key, clean(p));
    const known = data.places.some((x) => x.id === p.id);
    useList(known ? data.places.map((x) => (x.id === p.id ? p : x)) : [p, ...data.places]);
    if (form === opened) $('dlg').close();
    toast('已儲存「' + p.name + '」。');
  } catch (e) {
    if (form === opened) $('msg').textContent = '沒有存到，內容還在上面。' + e.message;
    else toast('「' + p.name + '」沒有存到。' + e.message);
  } finally {
    if (form === opened) $('save').disabled = false;
    sending--;
    settle();
  }
}
function useList(places) {
  data.places = tidy(places);
  data.places.forEach(norm);
  loadError = '';
  // An old copy must not come back, so drop it when the new one does not fit.
  if (!store.set('list', JSON.stringify(data.places.map(clean)))) store.del('list');
}
// Copy the whole list to Cloudflare in parts. The page keeps using places.json until the last part is stored.
async function moveList(k) {
  if (loadError) throw Error(loadError);
  const parts = [[]];
  let size = 0;
  for (const p of data.places.map(clean)) {
    const n = JSON.stringify(p).length;
    if (size + n > 400000 && size) {
      parts.push([]);
      size = 0;
    }
    parts.at(-1).push(p);
    size += n;
  }
  for (const [i, places] of parts.entries())
    await api('/places', k, { places, done: i === parts.length - 1 }, 'POST');
}
$('dl').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data.places.map(clean), null, 1) + '\n'], {
      type: 'application/json',
    }),
  );
  a.download = 'places.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('drop').onclick = () => {
  if ($('drop').dataset.sure) {
    store.del('draft');
    location.reload();
    return;
  }
  $('drop').dataset.sure = 1;
  $('drop').textContent = '確定放棄？';
};
// Tell that a place is already here. A deleted one cannot be seen in the list, so offer to restore it.
function tellTwin(box, p) {
  if (!gone.has(p.id)) return (box.textContent = '這家店已經在名單裡了。');
  box.textContent = '這家店之前刪除過，還在「已刪除」裡。';
  if (!me.owner) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'quiet';
  b.textContent = '復原到名單';
  b.onclick = () => {
    $('dlg').close();
    onMark('restore', p.id);
  };
  box.append(' ', b);
}
let link = {};
$('f-url').oninput = () => {
  const u = $('f-url').value.trim();
  link = readUrl(u);
  const fresh = !editing;
  if (link.name || fresh) $('f-name').value = link.name;
  if (link.pos || fresh) $('f-pos').value = link.pos ? link.pos.lat + ', ' + link.pos.lng : '';
  if (fresh) {
    $('basics').hidden = $('catbox').hidden = true;
    $('f-cats').value = $('f-tags').value = '';
    offered = [];
    $('save').textContent = '儲存';
  }
  reading = suggesting = null;
  const short = /\/\/(maps\.app\.goo\.gl|goo\.gl)\//.test(u);
  if (short && cloud && key) return (reading = openShort(u));
  if (/\/placelists\/list\/|!11m\d+!2s/.test(u) && !u.includes('/maps/place/')) {
    $('urlmsg').textContent =
      '這是一份清單，不是一家店。' + (cloud ? '請改用上面的「從清單匯入」。' : '');
    return;
  }
  $('urlmsg').textContent = !u
    ? ''
    : short
      ? '這是短網址，讀不到店家資料。請在瀏覽器打開它，再複製網址列的完整網址。'
      : link.name && link.pos && !link.check
        ? fresh
          ? '店家：' + link.name
          : '已填好店名和位置。'
        : link.name
          ? '請確認店名。' +
            (link.pos ? '' : '這個連結沒有位置，請自己填座標，不然店家不會出現在地圖上。')
          : link.id
            ? '這個連結沒有店名，請自己填。'
            : '';
  if (!fresh || short) return;
  if (!link.id) {
    if (!link.name) return;
    $('basics').hidden = !!link.pos;
    if (cloud) chooseCats(WHY.no_id);
    return;
  }
  const twin = data.places.find(
    (p) => p.id === link.id || (link.placeId && p.placeId === link.placeId),
  );
  if (twin) return tellTwin($('urlmsg'), twin);
  if (cloud && key) suggesting = suggestNew(link);
  else if (!link.name || !link.pos || link.check) $('basics').hidden = false;
};
// Links shared from a phone are short, so the Worker looks up the full address.
// ---- Suggested categories. The owner always confirms them before a place is added. ----
let suggesting = null; // the suggestion being made for the form, if any
// The descriptions of the categories are the comments in config.js.
let described = null;
const describe = () =>
  (described ??= fetch('config.js')
    .then((r) => r.text())
    .catch(() => '')
    .then((text) =>
      Object.keys(COLOR)
        .filter((c) => c !== NONE)
        .map((name) => {
          const at = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const m = text.match(new RegExp(`^\\s*['"]?${at}['"]?\\s*:[^/\\n]*//\\s*(.+)$`, 'm'));
          return { name, about: (m?.[1] || '').trim().slice(0, 300) };
        }),
    ));
async function suggest(p, k) {
  const used = [...data.places, ...plans.values()].flatMap((x) => x.tags);
  const ask = {
    id: p.id,
    name: p.name || '',
    note: p.note || '',
    categories: await describe(),
    tags: [...new Set(used)].filter((t) => t.length <= 40).slice(0, 300),
  };
  let r = await api('/suggest', k, ask, 'POST');
  if (r.problem === 'place_unreadable') r = await api('/suggest', k, ask, 'POST');
  return r;
}
const WHY = {
  no_id: '這個連結沒有店家代碼，AI 查不到，請自己選分類。',
  ai_unclear: 'AI 的回答看不懂，請再試一次，或自己選分類。',
  place_unreadable: '讀不到店家資料，請自己選分類。',
  ai_unavailable: 'AI 現在沒辦法分類，可能是今天的免費額度用完了。請自己選分類。',
};
// Show the categories to choose from. The next press on the button confirms them.
function chooseCats(text) {
  $('sugmsg').textContent = text;
  $('catbox').hidden = $('sugmsg').hidden = $('cpick').hidden = $('tagbox').hidden = false;
  $('save').textContent = '確認加入';
  picks();
}
// Ask for categories as soon as a link is pasted, and fill in the name and location if the link lacks them.
async function suggestNew(l) {
  const form = opened,
    same = () => form === opened && link === l && $('dlg').open;
  $('catbox').hidden = $('sugmsg').hidden = false;
  $('cpick').hidden = $('tagbox').hidden = true;
  $('sugmsg').textContent = 'AI 分類中…';
  let r;
  try {
    r = await suggest(l, key);
  } catch (e) {
    r = { cats: [], tags: [], problem: 'place_unreadable' };
  }
  if (!same()) return;
  if ((!l.name || l.check) && r.name) $('f-name').value = r.name;
  l.placeId ||= r.placeId || '';
  if (!l.pos && Number.isFinite(r.lat) && Number.isFinite(r.lng))
    $('f-pos').value = r.lat + ', ' + r.lng;
  const known = $('f-name').value && $('f-pos').value;
  if (known) $('urlmsg').textContent = '店家：' + $('f-name').value;
  $('basics').hidden = !!known;
  $('f-cats').value = r.cats.join(', ');
  $('f-tags').value = r.tags.join(', ');
  offered = r.tags;
  chooseCats(
    (WHY[r.problem] ||
      (r.cats.length
        ? 'AI 建議的分類如下，可以點選修改，第一個選的是主要分類。'
        : 'AI 看不出來是哪一類，請自己選分類。')) +
      (r.type ? `（Google 標示為「${r.type}」）` : ''),
  );
}
async function openShort(u) {
  $('urlmsg').textContent = '讀取連結中…';
  const same = () => $('f-url').value.trim() === u;
  try {
    const { url } = await api('/link?url=' + encodeURIComponent(u), key);
    if (!same()) return;
    $('f-url').value = url;
    $('f-url').oninput();
  } catch (e) {
    if (!same()) return;
    $('urlmsg').textContent = '讀不到這個短網址，請自己填店名和座標。';
    $('basics').hidden = false;
    if (!editing) chooseCats(WHY.no_id);
  }
}
$('form').onsubmit = async (e) => {
  e.preventDefault();
  const form = opened;
  $('msg').textContent = '';
  // Wait until a pasted short link has been read.
  if (reading) {
    const asked = $('save').textContent === '確認加入';
    await reading;
    if (form !== opened || !$('dlg').open) return;
    if (!asked && $('save').textContent === '確認加入') return; // categories to confirm just appeared
  }
  // Show the suggested categories first. Only a press after that confirms them.
  if (suggesting && $('save').textContent !== '確認加入') {
    await suggesting;
    return;
  }
  const v = read(),
    name = v.name.trim(),
    url = v.url.trim();
  if (!editing && !url) {
    $('msg').textContent = '請貼上 Google 地圖連結。';
    return $('f-url').focus();
  }
  if (!name) {
    if (!editing && $('basics').hidden) {
      if (!$('urlmsg').textContent)
        $('msg').textContent = '這個連結讀不到店家。請在 Google 地圖打開那家店，再複製連結。';
      return $('f-url').focus();
    }
    $('msg').textContent = '請填店名。';
    return $('f-name').focus();
  }
  if (url && !/^https:\/\//.test(url)) {
    $('msg').textContent = '連結要以 https:// 開頭。';
    return $('f-url').focus();
  }
  let hours;
  try {
    hours = parseHours(v.hours);
  } catch (l) {
    $('msg').textContent = '看不懂這行營業時間：' + l;
    return $('f-hours').focus();
  }
  const loc = v.pos.trim() ? parsePos(v.pos) : urlPos(url),
    old = data.places.find((p) => p.id === editing),
    fresh = !old || url !== old.url,
    info = fresh ? readUrl(url) : {},
    twin =
      info.id &&
      data.places.find((p) => p !== old && (p.id === info.id || p.placeId === info.placeId));
  if (twin) return tellTwin($('msg'), twin);
  // Some links hold only the ID. Take the place ID from the suggestion or from the place itself.
  if (info.id && !info.placeId) {
    if (link.id === info.id) info.placeId = link.placeId;
    if (old && [old.id, readUrl(old.url).id].includes(info.id)) info.placeId = old.placeId;
  }
  // Without an ID in the link, the same name within about 200 meters is taken to be the same place.
  const near200 = (p) =>
    Math.hypot(p.lat - loc.lat, (p.lng - loc.lng) * Math.cos((loc.lat * Math.PI) / 180)) < 0.0018;
  const same =
    !old &&
    !info.id &&
    loc &&
    data.places.find((p) => p.name.trim() === name && hasPos(p) && near200(p));
  if (same) return tellTwin($('msg'), same);
  if (v.pos.trim() && !loc) {
    $('msg').textContent = '座標要像 22.9971, 120.2133 這樣。';
    return $('f-pos').focus();
  }
  const p = {
    ...old,
    id: old?.id || info.id || 'p' + Date.now().toString(36),
    placeId: fresh ? info.placeId || undefined : old.placeId,
    name,
    url: info.id ? 'https://maps.google.com/?cid=' + info.id : url,
    lat: loc?.lat,
    lng: loc?.lng,
    city: v.city.trim(),
    cats: split(v.cats).length ? split(v.cats) : [NONE],
    tags: split(v.tags),
    price: v.price,
    hours,
    photo: v.photo || undefined,
    note: v.note.trim(),
  };
  if (!old) p.source = 'web'; // list checks leave these places alone (worker/index.js)
  norm(p);
  commit(old ? data.places.map((x) => (x === old ? p : x)) : [p, ...data.places], p);
};
$('del').onclick = () => {
  if (!armed) {
    armed = true;
    $('del').textContent = '確定刪除？';
    return;
  }
  if (cloud) {
    $('dlg').close();
    sure = editing;
    return onMark('delete', editing);
  }
  commit(data.places.filter((p) => p.id !== editing));
};
$('f-photo').onchange = (e) => take(e.target.files[0]);
$('nophoto').onclick = () => {
  job++;
  $('f-photo').value = '';
  $('msg').textContent = '';
  setPhoto('');
};
$('dlg').addEventListener('paste', (e) => {
  const f = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
  if (f) {
    e.preventDefault();
    take(f);
  }
});
$('big').onclick = () => $('big').close();
$('cancel').onclick = () => $('dlg').close();
$('add').onclick = () => open(null);
for (const b of document.querySelectorAll('[data-way]'))
  b.onclick = () => {
    if (b.getAttribute('aria-pressed') === 'true') return;
    b.closest('dialog').close();
    if (b.dataset.way === 'list') openWatch();
    else open(null);
  };
$('f-tags').oninput = $('f-cats').oninput = picks;
for (const [box, f] of [
  ['pick', 'f-tags'],
  ['cpick', 'f-cats'],
])
  $(box).onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const a = split($(f).value),
      v = b.dataset.v;
    $(f).value = (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]).join(', ');
    picks();
    refocus(box, v);
  };
$('list').onclick = $('sel').onclick = (e) => {
  if (e.target.closest('#shut')) return shut();
  const n = e.target.closest('[data-turn]');
  if (n) {
    const d = n.dataset.turn;
    turn(+d);
    $('sel').querySelector(`[data-turn="${d}"]`)?.focus({ preventScroll: true });
    return;
  }
  const mk = e.target.closest('[data-mark]');
  if (mk) {
    const { mark: act, of: id } = mk.dataset;
    onMark(act, id);
    if (act !== 'note')
      $('sel').querySelector(`[data-mark="${act}"]`)?.focus({ preventScroll: true });
    return;
  }
  const shot = e.target.closest('[data-shot]');
  if (shot) {
    const i = $('big').querySelector('img');
    return getShot(shot.dataset.shot).then(
      (src) => {
        i.src = src;
        i.alt = '筆記照片';
        $('big').showModal();
      },
      () => toast('照片載入不了，請稍後再試。'),
    );
  }
  const g = e.target.closest('[data-pic]');
  if (g) {
    const p = data.places.find((x) => x.id === g.dataset.pic),
      i = $('big').querySelector('img');
    i.src = p.photo;
    i.alt = p.name;
    return $('big').showModal();
  }
  const b = e.target.closest('button[data-id]');
  if (b) return open(b.dataset.id);
  const a = e.target.closest('[data-card]');
  const th = e.target.closest('.gth');
  if (th && e.clientY - th.getBoundingClientRect().top > 110) return;
  if (a && !e.target.closest('a')) {
    picked = a.dataset.card;
    drawSel();
    mapSync();
  }
};
const refocus = (box, v) => [...$(box).children].find((b) => b.dataset.v === v)?.focus();
$('cats').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    const v = b.dataset.v;
    cat = v === cat ? '' : v;
    tags = [];
    draw();
    refocus('cats', v);
  }
};
$('cities').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    city = b.dataset.v;
    draw();
    refocus('cities', b.dataset.v);
  }
};
$('tags').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    const v = b.dataset.v;
    tags = !v ? [] : tags.includes(v) ? tags.filter((t) => t !== v) : [...tags, v];
    draw();
    refocus('tags', v);
  }
};
$('state').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const v = b.dataset.v;
  if (v === '營業中') now = !now;
  else if (v === '去過') visited = visited === 'yes' ? '' : 'yes';
  else if (v === '還沒去') visited = visited === 'no' ? '' : 'no';
  else if (v === ONLY_GOOD) visited = visited === 'good' ? '' : 'good';
  else if (Object.values(HIDE_BAD).includes(v)) {
    // One button, three steps: mine, anyone's, off. Without friends' records there is no "anyone".
    hideBad = { 0: '1', 1: others.size ? '2' : '0', 2: '0' }[hiding()];
    store.set('hidebad', hideBad);
  } else if (v === ONLY_LEFT) {
    onlyLeft = !onlyLeft;
    if (onlyLeft) bin = false;
  } else if (v === '已刪除') {
    bin = !bin;
    if (bin) onlyLeft = false;
  } else prices = prices.includes(v) ? prices.filter((x) => x !== v) : [...prices, v];
  draw();
  refocus('state', v);
};
setInterval(() => {
  if (!$('dlg').open && sig() !== seen) draw();
}, 30000);
$('q').oninput = (e) => {
  q = e.target.value;
  draw();
};
$('near').onclick = () => {
  near = !near;
  draw();
};
$('clear').onclick = () => {
  city = '';
  cat = '';
  tags = [];
  now = false;
  prices = [];
  visited = '';
  onlyLeft = bin = false;
  q = $('q').value = '';
  draw();
  $('q').focus();
};
editBar();
ownerBar();
draw();
mapStart();
sync();
