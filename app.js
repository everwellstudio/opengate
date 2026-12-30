/* OpenGate app.js — Supabase-connected replacement */
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const og = window.og;
if (!og) throw new Error('OpenGate could not connect to Supabase. Check supabase.js and the Supabase CDN script.');

let user = null, profile = null, listings = [], posts = [], external = [], postLikes = [], likedPostIds = new Set();
const kinds = { lesson:'Affordable lessons', barn:'Welcoming barn', volunteer:'Volunteer', equipment:'Equipment', scholarship:'Scholarship', apparel:'Apparel' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = (v) => { try { const u = new URL(v); return ['https:','http:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };
const msg = (s) => { const el=$('#toast'); if(!el) return; el.textContent=s; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),3000); };
const val = (o, ...keys) => { for (const k of keys) if (o?.[k] != null) return o[k]; return ''; };

function page(name) {
  $$('main>section').forEach(x=>x.classList.add('hidden'));
  ($('#'+name+'Page') || $('#homePage'))?.classList.remove('hidden');
  $('.desktop-nav')?.classList.remove('open');
  window.scrollTo({top:0,behavior:'smooth'}); renderAll();
}
function openModal(html) { $('#modalContent').innerHTML=html; $('#modalBackdrop').classList.remove('hidden'); }
function closeModal() { $('#modalBackdrop').classList.add('hidden'); }
function normalizeListing(x, isExternal=false) {
  return { ...x, place:val(x,'location_label','place','location') || 'See provider', cost:val(x,'cost_label','cost','price') || 'See provider', desc:val(x,'description','desc','body') || '', url:safeUrl(val(x,'original_url','url','link')), image:safeUrl(val(x,'image_url','image')), source:val(x,'source_name','source') || 'Original provider', external:isExternal };
}
function listingCard(x) {
  const u=safeUrl(x.url);
  return `<article class="listing-card"><div class="listing-photo" style="background-image:url('${esc(x.image || 'https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&w=900&q=80')}')"><span class="tag">${esc(kinds[x.kind]||x.kind||'Opportunity')}</span></div><div class="listing-body">${x.external?`<span class="external-label">External · ${esc(x.source)}</span>`:''}<h3>${esc(x.title)}</h3><div class="listing-meta">${esc(x.place)} · ${esc(x.cost)}</div><p>${esc(x.desc)}</p>${u?`<a class="source-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${x.external?'Visit original source':'View details'} ↗</a>`:''}<div class="card-bottom"><b>${x.external?'EXTERNAL':'COMMUNITY'}</b><div>${!x.external&&user?`<button data-save="${esc(x.id)}">♡ Save</button> <button data-report="${esc(x.id)}">Report</button>`:''}</div></div></div></article>`;
}
function bindCards(){ $$('[data-save]').forEach(b=>b.onclick=()=>saveListing(b.dataset.save)); $$('[data-report]').forEach(b=>b.onclick=()=>reportListing(b.dataset.report)); }
function grid(selector, rows, empty){const el=$(selector);if(!el)return;el.innerHTML=rows.length?rows.map(listingCard).join(''):`<div class="empty">${esc(empty)}</div>`;bindCards();}
function approved(kind){return [...listings.filter(x=>x.status==='approved'&&(!kind||x.kind===kind)),...external.filter(x=>!kind||x.kind===kind)];}
function renderHome(){grid('#homeListings',approved().slice(0,3),'Listings will appear here as they are added.');}
function renderDiscover(){const q=($('#discoverSearch')?.value||'').toLowerCase(),k=$('#typeFilter')?.value||'all';grid('#discoverListings',approved().filter(x=>['lesson','barn','volunteer'].includes(x.kind)&&(k==='all'||x.kind===k)&&`${x.title} ${x.place} ${x.desc}`.toLowerCase().includes(q)),'No matching opportunities yet.');}
function renderEquipment(){const q=($('#equipmentSearch')?.value||'').toLowerCase(),f=$('#equipmentFilter')?.value||'all';grid('#equipmentListings',approved('equipment').filter(x=>`${x.title} ${x.place} ${x.desc}`.toLowerCase().includes(q)&&(f==='all'||x.cost===f)),'No equipment listings yet.');}
function renderScholarships(){grid('#scholarshipListings',approved('scholarship'),'No scholarships listed yet.');}
function renderShop(){const q=($('#shopSearch')?.value||'').toLowerCase(),k=$('#shopFilter')?.value||'all';grid('#shopListings',approved().filter(x=>['apparel','equipment'].includes(x.kind)&&(k==='all'||x.kind===k)&&`${x.title} ${x.desc}`.toLowerCase().includes(q)),'No retailer listings yet.');}
function renderSources(){const el=$('#sourceListings');if(el)el.innerHTML=external.length?external.map(x=>`<div class="source-row"><h3>${esc(x.source)}</h3><p><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)} ↗</a></p></div>`).join(''):'<div class="empty">No external sources have been added yet.</div>';}
function renderPosts(){
  const el=$('#communityPosts'); if(!el)return;
  const visible=posts.filter(p=>p.status==='approved');
  el.innerHTML=visible.map(p=>{
    const count=postLikes.filter(x=>x.post_id===p.id).length;
    const liked=likedPostIds.has(p.id);
    return `<article class="post">
      <small>${esc(p.created_at?new Date(p.created_at).toLocaleDateString():'COMMUNITY')}</small>
      <h3>${esc(p.title)}</h3>
      <p>${esc(p.content||p.body||'')}</p>
      <div class="post-actions">
        ${user?`<button type="button" data-like-post="${esc(p.id)}" aria-pressed="${liked}">${liked?'♥':'♡'} Like · ${count}</button><button type="button" data-report-post="${esc(p.id)}">Report</button>`:`<span>${count} likes</span>`}
      </div>
    </article>`;
  }).join('')||'<div class="empty">No approved posts yet. Be the first to share an update.</div>';
  $$('[data-report-post]').forEach(b=>b.onclick=()=>reportPost(b.dataset.reportPost));
  $$('[data-like-post]').forEach(b=>b.onclick=()=>togglePostLike(b.dataset.likePost));
}
async function renderDashboard(){const a=$('#savedItems'),b=$('#myItems');if(!a||!b)return;if(!user){a.innerHTML='<p>Sign in to view saved opportunities.</p>';b.innerHTML='';return;}const {data:saved,error}=await og.from('saved_listings').select('listing_id').eq('user_id',user.id);if(error){a.textContent=error.message;}else{const ids=(saved||[]).map(x=>x.listing_id);a.innerHTML=listings.filter(x=>ids.includes(x.id)).map(x=>`<div class="dashboard-row">${esc(x.title)}</div>`).join('')||'<p>No saved opportunities yet.</p>';}const mine=listings.filter(x=>x.owner_id===user.id);b.innerHTML=mine.map(x=>`<div class="dashboard-row">${esc(x.title)} — ${esc(x.status)}</div>`).join('')||'<p>You have not submitted anything yet.</p>';}
