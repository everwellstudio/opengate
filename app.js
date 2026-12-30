/* OpenGate app.js — Supabase connected */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const og = window.og;

if (!og) throw new Error('Supabase connection missing. Check supabase.js.');

let user = null;
let profile = null;
let listings = [];
let posts = [];
let external = [];

const kinds = {
  lesson: 'Affordable lessons',
  barn: 'Welcoming barn',
  volunteer: 'Volunteer',
  equipment: 'Equipment',
  scholarship: 'Scholarship',
  apparel: 'Apparel'
};

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

const safeUrl = v => {
  try {
    const u = new URL(v);
    return ['https:', 'http:'].includes(u.protocol) ? u.href : '';
  } catch {
    return '';
  }
};

const msg = s => {
  const el = $('#toast');
  if (!el) {
    alert(s);
    return;
  }
  el.textContent = s;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 3000);
};

const val = (o, ...keys) => {
  for (const k of keys) {
    if (o?.[k] != null) return o[k];
  }
  return '';
};

function page(name) {
  $$('main>section').forEach(x => x.classList.add('hidden'));
  ($('#' + name + 'Page') || $('#homePage'))?.classList.remove('hidden');
  $('.desktop-nav')?.classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderAll();
}

function openModal(html) {
  $('#modalContent').innerHTML = html;
  $('#modalBackdrop').classList.remove('hidden');
}

function closeModal() {
  $('#modalBackdrop').classList.add('hidden');
}

function normalizeListing(x, isExternal = false) {
  return {
    ...x,
    place: val(x, 'location_label', 'place', 'location') || 'See provider',
    cost: val(x, 'cost_label', 'cost', 'price') || 'See provider',
    desc: val(x, 'description', 'desc', 'body') || '',
    url: safeUrl(val(x, 'original_url', 'url', 'link')),
    image: safeUrl(val(x, 'image_url', 'image')),
    source: val(x, 'source_name', 'source') || 'Original provider',
    external: isExternal
  };
}

function listingCard(x) {
  const u = safeUrl(x.url);

  return `
    <article class="listing-card">
      <div class="listing-photo"
        style="background-image:url('${esc(x.image || 'https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&w=900&q=80')}')">
        <span class="tag">${esc(kinds[x.kind] || x.kind || 'Opportunity')}</span>
      </div>
      <div class="listing-body">
        ${x.external ? `<span class="external-label">External · ${esc(x.source)}</span>` : ''}
        <h3>${esc(x.title)}</h3>
        <div class="listing-meta">${esc(x.place)} · ${esc(x.cost)}</div>
        <p>${esc(x.desc)}</p>
        ${u ? `<a class="source-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${x.external ? 'Visit original source' : 'View details'} ↗</a>` : ''}
        <div class="card-bottom">
          <b>${x.external ? 'EXTERNAL' : 'COMMUNITY'}</b>
          <div>
            ${!x.external && user ? `
              <button data-save="${esc(x.id)}">♡ Save</button>
              <button data-report="${esc(x.id)}">Report</button>
            ` : ''}
          </div>
        </div>
      </div>
    </article>
  `;
}

function bindCards() {
  $$('[data-save]').forEach(b => {
    b.onclick = () => saveListing(b.dataset.save);
  });

  $$('[data-report]').forEach(b => {
    b.onclick = () => reportListing(b.dataset.report);
  });
}

function grid(selector, rows, empty) {
  const el = $(selector);
  if (!el) return;

  el.innerHTML = rows.length
    ? rows.map(listingCard).join('')
    : `<div class="empty">${esc(empty)}</div>`;

  bindCards();
}

function approved(kind) {
  return [
    ...listings.filter(x =>
      x.status === 'approved' && (!kind || x.kind === kind)
    ),
    ...external.filter(x => !kind || x.kind === kind)
  ];
}

function renderHome() {
  grid('#homeListings', approved().slice(0, 3), 'Listings will appear here as they are added.');
}

function renderDiscover() {
  const q = ($('#discoverSearch')?.value || '').toLowerCase();
  const k = $('#typeFilter')?.value || 'all';

  grid(
    '#discoverListings',
    approved().filter(x =>
      ['lesson', 'barn', 'volunteer'].includes(x.kind) &&
      (k === 'all' || x.kind === k) &&
      `${x.title} ${x.place} ${x.desc}`.toLowerCase().includes(q)
    ),
    'No matching opportunities yet.'
  );
}

function renderEquipment() {
  const q = ($('#equipmentSearch')?.value || '').toLowerCase();
  const f = $('#equipmentFilter')?.value || 'all';

  grid(
    '#equipmentListings',
    approved('equipment').filter(x =>
      `${x.title} ${x.place} ${x.desc}`.toLowerCase().includes(q) &&
      (f === 'all' || x.cost === f)
    ),
    'No equipment listings yet.'
  );
}

function renderScholarships() {
  grid('#scholarshipListings', approved('scholarship'), 'No scholarships listed yet.');
}

function renderShop() {
  const q = ($('#shopSearch')?.value || '').toLowerCase();
  const k = $('#shopFilter')?.value || 'all';

  grid(
    '#shopListings',
    approved().filter(x =>
      ['apparel', 'equipment'].includes(x.kind) &&
      (k === 'all' || x.kind === k) &&
      `${x.title} ${x.desc}`.toLowerCase().includes(q)
    ),
    'No retailer listings yet.'
  );
}

function renderSources() {
  const el = $('#sourceListings');
  if (!el) return;

  el.innerHTML = external.length
    ? external.map(x => `
        <div class="source-row">
          <h3>${esc(x.source)}</h3>
          <p>
            <a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">
              ${esc(x.title)} ↗
            </a>
          </p>
        </div>
      `).join('')
    : '<div class="empty">No external sources have been added yet.</div>';
}

function renderPosts() {
  const el = $('#communityPosts');
  if (!el) return;

  el.innerHTML = posts
    .filter(p => p.status === 'approved')
    .map(p => `
      <article class="post">
        <small>${esc(p.created_at ? new Date(p.created_at).toLocaleDateString() : 'COMMUNITY')}</small>
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.content || p.body || '')}</p>
        ${user ? `<button data-report-post="${esc(p.id)}">Report</button>` : ''}
      </article>
    `).join('') ||
    '<div class="empty">No approved posts yet. Be the first to share an update.</div>';

  $$('[data-report-post]').forEach(b => {
    b.onclick = () => reportPost(b.dataset.reportPost);
  });
}

async function renderDashboard() {
  const a = $('#savedItems');
  const b = $('#myItems');

  if (!a || !b) return;

  if (!user) {
    a.innerHTML = '<p>Sign in to view saved opportunities.</p>';
    b.innerHTML = '';
    return;
  }

  const { data: saved, error } = await og
    .from('saved_listings')
    .select('listing_id')
    .eq('user_id', user.id);

  if (error) {
    a.textContent = error.message;
  } else {
    const ids = (saved || []).map(x => x.listing_id);

    a.innerHTML = listings
      .filter(x => ids.includes(x.id))
      .map(x => `<div class="dashboard-row">${esc(x.title)}</div>`)
      .join('') || '<p>No saved opportunities yet.</p>';
  }

  const mine = listings.filter(x => x.owner_id === user.id);

  b.innerHTML = mine
    .map(x => `<div class="dashboard-row">${esc(x.title)} — ${esc(x.status)}</div>`)
    .join('') || '<p>You have not submitted anything yet.</p>';
}

async function renderAdmin() {
  const el = $('#pendingItems');
  const stats = $('#adminStats');

  if (!el) return;

  if (!user || !['admin', 'moderator'].includes(profile?.role)) {
    el.innerHTML = '<div class="notice">Moderator access is required.</div>';
    if (stats) stats.innerHTML = '';
    return;
  }

  const [
    { data: l, error: le },
    { data: p, error: pe }
  ] = await Promise.all([
    og.from('listings').select('*').eq('status', 'pending').order('created_at'),
    og.from('community_posts').select('*').eq('status', 'pending').order('created_at')
  ]);

  if (le || pe) {
    el.textContent = (le || pe).message;
    return;
  }

  const rows = [
    ...(l || []).map(x => ({
      ...x,
      _table: 'listings',
      _description: x.description
    })),
    ...(p || []).map(x => ({
      ...x,
      _table: 'community_posts',
      _description: x.content || x.body
    }))
  ];

  if (stats) {
    stats.innerHTML = `
      <div class="stat">
        <b>${rows.length}</b>
        <span>Pending reviews</span>
      </div>
    `;
  }

  el.innerHTML = rows.length
    ? rows.map(x => `
        <div class="admin-item">
          <div>
            <b>${esc(x.title)}</b>
            <p>${esc(x._description || '')}</p>
          </div>
          <div class="admin-controls">
            <button class="approve"
              data-review="${esc(x.id)}"
              data-table="${x._table}"
              data-status="approved">Approve</button>
            <button
              data-review="${esc(x.id)}"
              data-table="${x._table}"
              data-status="rejected">Reject</button>
          </div>
        </div>
      `).join('')
    : '<div class="empty">Nothing awaiting review.</div>';

  $$('[data-review]').forEach(btn => {
    btn.onclick = async () => {
      btn.disabled = true;

      const { error } = await og
        .from(btn.dataset.table)
        .update({ status: btn.dataset.status })
        .eq('id', btn.dataset.review);

      btn.disabled = false;

      if (error) {
        msg(error.message);
        return;
      }

      msg('Review updated');
      await refreshData();
    };
  });
}

function renderAll() {
  renderHome();

  if (!$('#discoverPage')?.classList.contains('hidden')) renderDiscover();
  if (!$('#equipmentPage')?.classList.contains('hidden')) renderEquipment();
  if (!$('#scholarshipsPage')?.classList.contains('hidden')) renderScholarships();
  if (!$('#shopPage')?.classList.contains('hidden')) renderShop();
  if (!$('#sourcesPage')?.classList.contains('hidden')) renderSources();
  if (!$('#communityPage')?.classList.contains('hidden')) renderPosts();
  if (!$('#dashboardPage')?.classList.contains('hidden')) renderDashboard();
  if (!$('#adminPage')?.classList.contains('hidden')) renderAdmin();
}

async function refreshData() {
  const [lr, pr, ur] = await Promise.all([
    og.from('listings').select('*').order('created_at', { ascending: false }),
    og.from('community_posts').select('*').order('created_at', { ascending: false }),
    og.auth.getUser()
  ]);

  if (lr.error) console.error('Listings:', lr.error.message);
  if (pr.error) console.error('Posts:', pr.error.message);

  listings = (lr.data || []).map(x => normalizeListing(x));
  posts = pr.data || [];
  user = ur.data?.user || null;
  profile = null;

  if (user) {
    const r = await og
      .from('profiles')
      .select('display_name,role')
      .eq('id', user.id)
      .maybeSingle();

    if (r.error) console.warn('Profile:', r.error.message);
    profile = r.data || { role: 'member' };
  }

  if ($('#loginBtn')) {
    $('#loginBtn').textContent = user ? 'My account' : 'Sign in';
  }

  if ($('#joinBtn')) {
    $('#joinBtn').textContent = user ? 'Sign out' : 'Join OpenGate';
  }

  renderAll();
}

async function loadExternal() {
  external = [];

  try {
    const db = await og
      .from('external_listings')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (!db.error) {
      external.push(...(db.data || []).map(x => normalizeListing(x, true)));
    }
  } catch (e) {
    console.warn(e);
  }

  try {
    const r = await fetch('feeds.json', { cache: 'no-store' });

    if (r.ok) {
      const cfg = await r.json();

      for (const x of (cfg.curated || [])) {
        const url = safeUrl(x.url);

        if (url && x.title && kinds[x.kind]) {
          external.push({
            id: 'curated_' + url,
            kind: x.kind,
            title: x.title,
            place: x.place || 'See provider',
            cost: x.cost || 'See provider',
            desc: x.desc || 'Visit the original source for current details.',
            url,
            image: safeUrl(x.image),
            source: x.source || 'External provider',
            external: true
          });
        }
      }
    }
  } catch (e) {
    console.warn('feeds.json:', e.message);
  }

  renderAll();
}

function auth(mode) {
  const signup = mode === 'signup';

  openModal(`
    <p class="eyebrow">YOUR OPENGATE</p>
    <h2>${signup ? 'Join the community.' : 'Welcome back.'}</h2>
    <form id="authForm">
      ${signup ? `
        <div class="field">
          <label>Display name</label>
          <input name="name" required maxlength="60">
        </div>
      ` : ''}
      <div class="field">
        <label>Email</label>
        <input name="email" type="email" required autocomplete="email">
      </div>
      <div class="field">
        <label>Password</label>
        <input name="password" type="password" minlength="8" required>
      </div>
      <button class="solid-btn">${signup ? 'Create account' : 'Sign in'} ↗</button>
      <p class="fineprint" id="authMessage"></p>
    </form>
    <button class="text-btn" id="switchAuth">
      ${signup ? 'Already registered? Sign in' : 'Need an account? Join OpenGate'}
    </button>
  `);

  $('#switchAuth').onclick = () => auth(signup ? 'login' : 'signup');

  $('#authForm').onsubmit = async e => {
    e.preventDefault();

    const d = Object.fromEntries(new FormData(e.target));
    const m = $('#authMessage');

    m.textContent = 'Working…';

    const res = signup
      ? await og.auth.signUp({
          email: d.email,
          password: d.password,
          options: { data: { display_name: d.name } }
        })
      : await og.auth.signInWithPassword({
          email: d.email,
          password: d.password
        });

    if (res.error) {
      m.textContent = res.error.message;
      return;
    }

    if (signup && !res.data.session) {
      m.textContent = 'Account created. Check your email to confirm, then sign in.';
      return;
    }

    closeModal();
    await refreshData();
    msg('Welcome to OpenGate');
    page('dashboard');
  };
}

function submitForm(type) {
  if (!user) {
    msg('Please sign in first.');
    auth('login');
    return;
  }

  const isPost = type === 'post';

  openModal(`
    <p class="eyebrow">COMMUNITY CONTRIBUTION</p>
    <h2>${isPost ? 'Share an update' : 'Submit a listing'}</h2>
    <form id="submitForm">
      <div class="field">
        <label>Title</label>
        <input name="title" required minlength="3" maxlength="90">
      </div>

      ${!isPost ? `
        <div class="field">
          <label>Category</label>
          <select name="kind" required>
            ${(type === 'equipment'
              ? ['equipment']
              : type === 'scholarship'
                ? ['scholarship']
                : ['lesson', 'barn', 'volunteer']
            ).map(k => `<option value="${k}">${kinds[k]}</option>`).join('')}
          </select>
        </div>

        <div class="field">
          <label>Location</label>
          <input name="place" maxlength="100">
        </div>

        <div class="field">
          <label>Cost</label>
          <input name="cost" maxlength="100">
        </div>

        <div class="field">
          <label>Original listing URL</label>
          <input name="url" type="url">
        </div>
      ` : ''}

      <div class="field">
        <label>${isPost ? 'Update' : 'Description'}</label>
        <textarea name="body" required minlength="10" maxlength="1000"></textarea>
      </div>

      <button class="solid-btn">Submit for review ↗</button>
      <p class="fineprint">Your submission stays pending until reviewed.</p>
    </form>
  `);

  $('#submitForm').onsubmit = async e => {
    e.preventDefault();

    const form = e.currentTarget;
    const button = form.querySelector('button[type="submit"], .solid-btn');

    if (button) button.disabled = true;

    const d = Object.fromEntries(new FormData(form));
    const title = String(d.title || '').trim();
    const body = String(d.body || '').trim();

    if (!title || !body) {
      msg('Please enter a title and description.');
      if (button) button.disabled = false;
      return;
    }

    // IMPORTANT: content is required by the community_posts table.
    const payload = isPost
      ? {
          user_id: user.id,
          title: title,
          content: body,
          body: body,
          status: 'pending'
        }
      : {
          owner_id: user.id,
          kind: d.kind,
          title: title,
          location_label: d.place || 'Not specified',
          cost_label: d.cost || null,
          description: body,
          original_url: safeUrl(d.url) || null,
          status: 'pending'
        };

    const { error } = await og
      .from(isPost ? 'community_posts' : 'listings')
      .insert(payload);

    if (button) button.disabled = false;

    if (error) {
      console.error('OpenGate submission error:', error);
      msg(error.message);
      return;
    }

    closeModal();
    msg('Submitted for review!');
    await refreshData();
  };
}

async function saveListing(id) {
  const { error } = await og
    .from('saved_listings')
    .upsert(
      { user_id: user.id, listing_id: id },
      { onConflict: 'user_id,listing_id' }
    );

  msg(error ? error.message : 'Saved to your account');
}

async function reportListing(id) {
  const reason = prompt('What should moderators review?');
  if (!reason?.trim()) return;

  const { error } = await og.from('reports').insert({
    reporter_id: user.id,
    listing_id: id,
    reason: reason.trim()
  });

  msg(error ? error.message : 'Report submitted');
}

async function reportPost(id) {
  const reason = prompt('What should moderators review?');
  if (!reason?.trim()) return;

  const { error } = await og.from('reports').insert({
    reporter_id: user.id,
    post_id: id,
    reason: reason.trim()
  });

  msg(error ? error.message : 'Report submitted');
}

$$('[data-page]').forEach(b => {
  b.addEventListener('click', () => page(b.dataset.page));
});

$$('[data-action]').forEach(b => {
  b.addEventListener('click', () => {
    submitForm({
      'new-equipment': 'equipment',
      'new-scholarship': 'scholarship',
      'new-opportunity': 'opportunity',
      'new-post': 'post'
    }[b.dataset.action] || 'opportunity');
  });
});

$('#joinBtn')?.addEventListener('click', async () => {
  if (user) {
    const { error } = await og.auth.signOut();

    if (error) msg(error.message);
    else {
      await refreshData();
      msg('Signed out');
    }
  } else {
    auth('signup');
  }
});

$('#loginBtn')?.addEventListener('click', () => {
  user ? page('dashboard') : auth('login');
});

$('#menuBtn')?.addEventListener('click', () => {
  $('.desktop-nav')?.classList.toggle('open');
});

$('#modalClose')?.addEventListener('click', closeModal);

$('#modalBackdrop')?.addEventListener('click', e => {
  if (e.target.id === 'modalBackdrop') closeModal();
});

[
  ['#discoverSearch', renderDiscover, 'input'],
  ['#typeFilter', renderDiscover, 'change'],
  ['#equipmentSearch', renderEquipment, 'input'],
  ['#equipmentFilter', renderEquipment, 'change'],
  ['#shopSearch', renderShop, 'input'],
  ['#shopFilter', renderShop, 'change']
].forEach(([s, fn, event]) => {
  $(s)?.addEventListener(event, fn);
});

og.auth.onAuthStateChange(() => {
  setTimeout(refreshData, 0);
});

(async () => {
  await refreshData();
  await loadExternal();
})();
