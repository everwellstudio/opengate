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
async function renderAdmin(){
  const el=$('#pendingItems'),stats=$('#adminStats'); if(!el)return;
  if(!user||!['admin','moderator'].includes(profile?.role)){
    el.innerHTML='<div class="notice">Moderator access is required. Sign in with an approved moderator account.</div>';
    if(stats)stats.innerHTML=''; return;
  }
  const [{data:l,error:le},{data:p,error:pe},{data:r,error:re}]=await Promise.all([
    og.from('listings').select('*').eq('status','pending').order('created_at'),
    og.from('community_posts').select('*').order('created_at',{ascending:false}),
    og.from('reports').select('*').order('created_at',{ascending:false})
  ]);
  if(le||pe||re){el.textContent=(le||pe||re).message;return;}
  const pendingListings=(l||[]);
  const allPosts=(p||[]);
  const reports=(r||[]);
  if(stats)stats.innerHTML=`<div class="stat"><b>${pendingListings.length+allPosts.filter(x=>x.status==='pending').length}</b><span>Pending reviews</span></div><div class="stat"><b>${reports.filter(x=>x.status!=='resolved').length}</b><span>Open reports</span></div><div class="stat"><b>${allPosts.length}</b><span>Community posts</span></div>`;
  const listingHtml=pendingListings.map(x=>`<div class="admin-item"><div><b>${esc(x.title)}</b><p>${esc(x.description||'')}</p><small>Listing · ${esc(x.status)}</small></div><div class="admin-controls"><button class="approve" data-review="${esc(x.id)}" data-table="listings" data-status="approved">Approve</button><button data-review="${esc(x.id)}" data-table="listings" data-status="rejected">Reject</button></div></div>`).join('');
  const postHtml=allPosts.length?allPosts.map(x=>`<div class="admin-item"><div><b>${esc(x.title)}</b><p>${esc(x.content||x.body||'')}</p><small>Community post · ${esc(x.status||'pending')}</small></div><div class="admin-controls">${x.status!=='approved'?`<button class="approve" data-post-keep="${esc(x.id)}">Keep / Approve</button>`:`<button disabled>Kept</button>`}<button data-post-edit="${esc(x.id)}">Edit</button><button data-post-delete="${esc(x.id)}">Delete</button></div></div>`).join(''):'<div class="empty">No community posts yet.</div>';
  const reportHtml=reports.length?reports.map(x=>{
    const post=allPosts.find(p=>p.id===x.post_id);
    const listing=listings.find(q=>q.id===x.listing_id);
    const target=post?`Community post: ${post.title}`:listing?`Listing: ${listing.title}`:x.post_id?'Community post':'Listing';
    return `<div class="admin-item"><div><b>${esc(target)}</b><p>${esc(x.reason||'No reason supplied')}</p><small>Report · ${esc(x.status||'pending')} · ${esc(x.created_at?new Date(x.created_at).toLocaleString():'')}</small></div><div class="admin-controls">${x.status==='resolved'?'<button disabled>Resolved</button>':`<button class="approve" data-report-resolve="${esc(x.id)}">Mark reviewed</button>`}<button data-report-delete="${esc(x.id)}">Delete report</button></div></div>`;
  }).join(''):'<div class="empty">No reports have been submitted.</div>';
  el.innerHTML=`<h3>Pending listings</h3>${listingHtml||'<div class="empty">No pending listings.</div>'}<h3>Community posts · keep, edit or delete</h3>${postHtml}<h3>Member reports</h3>${reportHtml}`;
  $$('[data-review]').forEach(btn=>btn.onclick=async()=>{btn.disabled=true;const {error}=await og.from(btn.dataset.table).update({status:btn.dataset.status}).eq('id',btn.dataset.review);btn.disabled=false;if(error){msg(error.message);return;}msg('Listing review updated');await refreshData();});
  $$('[data-post-keep]').forEach(btn=>btn.onclick=async()=>{btn.disabled=true;const {error}=await og.from('community_posts').update({status:'approved'}).eq('id',btn.dataset.postKeep);btn.disabled=false;if(error){msg(error.message);return;}msg('Post approved and kept');await refreshData();});
  $$('[data-post-edit]').forEach(btn=>btn.onclick=async()=>{
    const post=allPosts.find(x=>x.id===btn.dataset.postEdit); if(!post)return;
    const title=prompt('Edit post title:',post.title||''); if(title===null)return;
    const content=prompt('Edit post text:',post.content||post.body||''); if(content===null)return;
    if(!title.trim()||!content.trim()){msg('Title and post text cannot be empty.');return;}
    btn.disabled=true;const {error}=await og.from('community_posts').update({title:title.trim(),content:content.trim(),body:content.trim()}).eq('id',post.id);btn.disabled=false;
    if(error){msg(error.message);return;}msg('Post updated');await refreshData();
  });
  $$('[data-post-delete]').forEach(btn=>btn.onclick=async()=>{
    if(!confirm('Delete this community post? This cannot be undone.'))return;
    btn.disabled=true;const {error}=await og.from('community_posts').delete().eq('id',btn.dataset.postDelete);btn.disabled=false;
    if(error){msg(error.message);return;}msg('Post deleted');await refreshData();
  });
  $$('[data-report-resolve]').forEach(btn=>btn.onclick=async()=>{
    btn.disabled=true;const {error}=await og.from('reports').update({status:'resolved'}).eq('id',btn.dataset.reportResolve);btn.disabled=false;
    if(error){msg(error.message);return;}msg('Report marked reviewed');await refreshData();
  });
  $$('[data-report-delete]').forEach(btn=>btn.onclick=async()=>{
    if(!confirm('Delete this report record?'))return;
    btn.disabled=true;const {error}=await og.from('reports').delete().eq('id',btn.dataset.reportDelete);btn.disabled=false;
    if(error){msg(error.message);return;}msg('Report deleted');await refreshData();
  });
}
function renderAll(){renderHome();if(!$('#discoverPage')?.classList.contains('hidden'))renderDiscover();if(!$('#equipmentPage')?.classList.contains('hidden'))renderEquipment();if(!$('#scholarshipsPage')?.classList.contains('hidden'))renderScholarships();if(!$('#shopPage')?.classList.contains('hidden'))renderShop();if(!$('#sourcesPage')?.classList.contains('hidden'))renderSources();if(!$('#communityPage')?.classList.contains('hidden'))renderPosts();if(!$('#dashboardPage')?.classList.contains('hidden'))renderDashboard();if(!$('#adminPage')?.classList.contains('hidden'))renderAdmin();}
async function refreshData(){
  const [lr,pr,ur]=await Promise.all([
    og.from('listings').select('*').order('created_at',{ascending:false}),
    og.from('community_posts').select('*').order('created_at',{ascending:false}),
    og.auth.getUser()
  ]);
  if(lr.error)console.error('Listings:',lr.error.message);
  if(pr.error)console.error('Posts:',pr.error.message);
  listings=(lr.data||[]).map(x=>normalizeListing(x)); posts=pr.data||[]; user=ur.data?.user||null; profile=null;
  if(user){
    const r=await og.from('profiles').select('display_name,role').eq('id',user.id).maybeSingle();
    if(r.error)console.warn('Profile:',r.error.message);
    profile=r.data||{role:'member'};
  }
  const likesResult=await og.from('post_likes').select('post_id,user_id');
  if(likesResult.error){console.warn('Post likes:',likesResult.error.message);postLikes=[];}
  else postLikes=likesResult.data||[];
  likedPostIds=new Set(user?postLikes.filter(x=>x.user_id===user.id).map(x=>x.post_id):[]);
  if($('#loginBtn'))$('#loginBtn').textContent=user?'My account':'Sign in';
  if($('#joinBtn'))$('#joinBtn').textContent=user?'Sign out':'Join OpenGate';
  renderAll();
}
async function loadExternal(){external=[];try{const db=await og.from('external_listings').select('*').eq('is_active',true).order('created_at',{ascending:false});if(!db.error)external.push(...(db.data||[]).map(x=>normalizeListing(x,true)));else console.warn('External listings:',db.error.message);}catch(e){console.warn(e);}try{const r=await fetch('feeds.json',{cache:'no-store'});if(r.ok){const cfg=await r.json();for(const x of (cfg.curated||[])){const url=safeUrl(x.url);if(url&&x.title&&kinds[x.kind])external.push({id:'curated_'+url,kind:x.kind,title:x.title,place:x.place||'See provider',cost:x.cost||'See provider',desc:x.desc||'Visit the original source for current details.',url,image:safeUrl(x.image),source:x.source||'External provider',external:true});}}}catch(e){console.warn('feeds.json:',e.message);}renderAll();}
function auth(mode){const signup=mode==='signup';openModal(`<p class="eyebrow">YOUR OPENGATE</p><h2>${signup?'Join the community.':'Welcome back.'}</h2><form id="authForm">${signup?'<div class="field"><label>Display name</label><input name="name" required maxlength="60"></div>':''}<div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email"></div><div class="field"><label>Password</label><input name="password" type="password" minlength="8" required autocomplete="${signup?'new-password':'current-password'}"></div><button class="solid-btn">${signup?'Create account':'Sign in'} ↗</button><p class="fineprint" id="authMessage">${signup?'Use a unique password. Email confirmation may be required.':'Sign in to your OpenGate account.'}</p></form><button class="text-btn" id="switchAuth">${signup?'Already registered? Sign in':'Need an account? Join OpenGate'}</button>`);$('#switchAuth').onclick=()=>auth(signup?'login':'signup');$('#authForm').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target)),m=$('#authMessage');m.textContent='Working…';const res=signup?await og.auth.signUp({email:d.email,password:d.password,options:{data:{display_name:d.name}}}):await og.auth.signInWithPassword({email:d.email,password:d.password});if(res.error){m.textContent=res.error.message;return;}if(signup&&!res.data.session){m.textContent='Account created. Check your email to confirm, then sign in.';return;}closeModal();await refreshData();msg('Welcome to OpenGate');page('dashboard');};}
function submitForm(type){if(!user){msg('Please sign in first.');auth('login');return;}const isPost=type==='post';openModal(`<p class="eyebrow">COMMUNITY CONTRIBUTION</p><h2>${isPost?'Share an update':'Submit a listing'}</h2><form id="submitForm"><div class="field"><label>Title</label><input name="title" required minlength="3" maxlength="90"></div>${!isPost?`<div class="field"><label>Category</label><select name="kind" required>${(type==='equipment'?['equipment']:type==='scholarship'?['scholarship']:['lesson','barn','volunteer']).map(k=>`<option value="${k}">${kinds[k]}</option>`).join('')}</select></div><div class="field"><label>Location</label><input name="place" maxlength="100" placeholder="City, State or online"></div><div class="field"><label>Cost</label><input name="cost" maxlength="100" placeholder="Free, donation, price, or ask provider"></div><div class="field"><label>Original listing URL (optional)</label><input name="url" type="url" placeholder="https://..."></div>`:''}<div class="field"><label>${isPost?'Update':'Description'}</label><textarea name="body" required minlength="10" maxlength="1000"></textarea></div><button class="solid-btn">Submit for review ↗</button><p class="fineprint">Your submission stays pending until reviewed. Do not include private contact or personal information.</p></form>`);$('#submitForm').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));const payload=isPost?{user_id:user.id,title:d.title,content:d.body,body:d.body,status:'pending'}:{owner_id:user.id,kind:d.kind,title:d.title,location_label:d.place||'Not specified',cost_label:d.cost||null,description:d.body,original_url:safeUrl(d.url)||null,status:'pending'};const {error}=await og.from(isPost?'community_posts':'listings').insert(payload);if(error){msg(error.message);return;}closeModal();msg('Submitted for review');await refreshData();};}
async function saveListing(id){const {error}=await og.from('saved_listings').upsert({user_id:user.id,listing_id:id},{onConflict:'user_id,listing_id'});msg(error?error.message:'Saved to your account');}
async function reportListing(id){const reason=prompt('What should moderators review?');if(!reason?.trim())return;const {error}=await og.from('reports').insert({reporter_id:user.id,listing_id:id,reason:reason.trim()});msg(error?error.message:'Report submitted');}
async function reportPost(id){const reason=prompt('What should moderators review?');if(!reason?.trim())return;const {error}=await og.from('reports').insert({reporter_id:user.id,post_id:id,reason:reason.trim()});msg(error?error.message:'Report submitted');}
async function togglePostLike(id){
  if(!user){auth('login');return;}
  const already=likedPostIds.has(id);
  const result=already
    ? await og.from('post_likes').delete().eq('post_id',id).eq('user_id',user.id)
    : await og.from('post_likes').insert({post_id:id,user_id:user.id});
  if(result.error){msg(result.error.message);return;}
  await refreshData();
}

$$('[data-page]').forEach(b=>b.addEventListener('click',()=>page(b.dataset.page)));
$$('[data-action]').forEach(b=>b.addEventListener('click',()=>submitForm(({ 'new-equipment':'equipment','new-scholarship':'scholarship','new-opportunity':'opportunity','new-post':'post'})[b.dataset.action]||'opportunity')));
$('#joinBtn')?.addEventListener('click',async()=>{if(user){const {error}=await og.auth.signOut();if(error)msg(error.message);else{await refreshData();msg('Signed out');}}else auth('signup');});
$('#loginBtn')?.addEventListener('click',()=>user?page('dashboard'):auth('login'));
$('#menuBtn')?.addEventListener('click',()=>$('.desktop-nav')?.classList.toggle('open'));
$('#modalClose')?.addEventListener('click',closeModal);
$('#modalBackdrop')?.addEventListener('click',e=>{if(e.target.id==='modalBackdrop')closeModal();});
[['#discoverSearch',renderDiscover,'input'],['#typeFilter',renderDiscover,'change'],['#equipmentSearch',renderEquipment,'input'],['#equipmentFilter',renderEquipment,'change'],['#shopSearch',renderShop,'input'],['#shopFilter',renderShop,'change']].forEach(([s,fn,event])=>$(s)?.addEventListener(event,fn));
og.auth.onAuthStateChange(()=>setTimeout(refreshData,0));
(async()=>{await refreshData();await loadExternal();})();
