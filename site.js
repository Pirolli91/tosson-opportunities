/* Public firm, funding and newsletter views. Only a visitor's shortlist uses local storage. */
(() => {
  'use strict';
  const { esc } = window.Tosson;
  const escText = value => esc(String(value ?? ''));
  const dateFormat = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});
  const prettyDate = date => dateFormat.format(new Date(date + 'T12:00:00Z'));
  const easternDate = () => new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
  const stages = ['Saved', 'Preparing', 'Submitted', 'Awarded', 'Declined'];
  const storageKey = 'tosson.funding.shortlist.v1';

  function webLink(url, label, extraClass='') {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:') return '';
      return '<a class="' + escText(extraClass) + '" href="' + escText(parsed.href) + '">' + escText(label) + '</a>';
    } catch { return ''; }
  }
  function nav(current) {
    const pages = [['home','/','Services'],['funding','/funding/','Funding register'],['archive','/archive/','Newsletter archive']];
    return '<nav class="te-navigation" aria-label="Consulting and research">' + pages.map(([name,url,label]) => '<a href="' + url + '"' + (name===current?' aria-current="page"':'') + '>' + label + '</a>').join('') + '</nav>';
  }
  function selectOptions(values, first) {
    return '<option value="">' + escText(first) + '</option>' + values.map(value=>'<option value="' + escText(value) + '">' + escText(value) + '</option>').join('');
  }
  function status(row) {
    if (['Closed','Withdrawn','Paused'].includes(row.status)) return row.status;
    const today = easternDate();
    if (row.deadlineAt ? Date.now() > Date.parse(row.deadlineAt) : row.deadline && today > row.deadline) return 'Deadline passed';
    if (row.deadline && !row.deadlineAt && row.deadline === today) return 'Due today · verify hour';
    if ((Date.parse(today) - Date.parse(row.verifiedOn)) / 86400000 > 30) return 'Recheck sponsor';
    return row.status;
  }
  function loadShortlist() {
    try {
      const obj = JSON.parse(localStorage.getItem(storageKey) || '{}');
      return new Map(Object.entries(obj).filter(([id,stage])=>/^[a-z0-9-]{1,100}$/.test(id) && stages.includes(stage)));
    } catch { return new Map(); }
  }
  function drawHome(data, root) {
    const org=data.organization;
    const recent=data.issues[0];
    const direct=data.opportunities.filter(r=>r.route!=='Eligible lead only' && ['Open','Rolling','Due today · verify hour'].includes(status(r))).length;
    root.innerHTML=nav('home') +
      '<section class="te-home-intro"><div><h2>Environmental research for water decisions</h2><p>Work with ' + escText(org.name) + ' on PFAS data, treatment evidence and research contracts. The firm is based in ' + escText(org.location) + '.</p>' + webLink(org.consultUrl,'Discuss a project','te-action') + '</div>' +
      '<aside class="te-credentials"><h3>Supplier credentials</h3><dl><dt>Legal entity</dt><dd>' + escText(org.legalName) + '</dd><dt>UEI</dt><dd>' + escText(org.uei) + '</dd><dt>CAGE</dt><dd>' + escText(org.cage) + '</dd><dt>NAICS</dt><dd>' + escText(org.naics) + '</dd></dl>' + webLink(org.capabilitiesUrl,'Download capability statement (PDF)') + '</aside></section>' +
      '<section class="te-section"><h2>Services</h2><div class="te-service-grid">' + data.services.map(item=>'<article class="te-service"><h3>' + escText(item.name) + '</h3><span class="te-meta">' + escText(item.audience) + '</span><p>' + escText(item.scope) + '</p><h4>What you receive</h4><p>' + escText(item.output) + '</p><details><summary>What to send</summary><p>' + escText(item.ask) + '</p></details></article>').join('') + '</div></section>' +
      '<section class="te-section te-links"><article><h2>Funding register</h2><p>' + (direct ? direct + ' funding routes currently listed for a business or an individual.' : 'Explore the published funding routes and each sponsor’s last review date.') + ' Each entry identifies who can lead, what the award pays for and which deadline applies.</p><a href="/funding/">Explore the register</a></article><article><h2>Carolina PFAS Weekly</h2><p>' + (recent ? 'Latest indexed edition, ' + prettyDate(recent.published) + ' · ' + escText(recent.title) + '.' : 'Browse the publisher’s research dispatches.') + '</p><a href="/archive/">Read the archive</a></article></section>' +
      '<section class="te-section te-reading"><h2>Working with the firm</h2><p>' + escText(org.principal) + ' leads the practice. ' + escText(org.qualifications) + ' ' + webLink(org.firmUrl,'Read the founder’s profile') + '.</p><p>' + escText(org.registration) + ' ' + webLink('https://sam.gov/contracting','Federal contracting') + ' · ' + webLink('https://evp.nc.gov/','NC electronic Vendor Portal') + '.</p><p>This site covers procurement, funding eligibility and the issue index. Tosson’s main site publishes county maps, monitoring methods, datasets and regulatory analysis. ' + webLink(org.dashboardUrl,'Explore the NC PFAS dashboard') + '.</p></section>';
  }
  function fundingCard(row, stage) {
    const extra=(row.evidence||[]).map(item=>webLink(item.url,item.label)).join(' · ');
    return '<article class="te-funding-row"><header><div><p class="te-meta">' + escText(row.sector) + ' / ' + escText(row.instrument) + '</p><h3>' + escText(row.title) + '</h3><p class="te-funder">' + escText(row.funder) + '</p></div><span class="te-status">' + escText(status(row)) + '</span></header>' +
      '<dl class="te-figures"><div><dt>Who can apply</dt><dd>' + escText(row.route) + '</dd></div><div><dt>Funding</dt><dd>' + escText(row.amount) + '</dd></div><div><dt>Deadline</dt><dd>' + (row.deadline?prettyDate(row.deadline):'Rolling') + '</dd></div></dl>' +
      '<p class="te-fit">' + escText(row.fit) + '</p><details data-record="' + escText(row.id) + '"><summary>Eligibility, deadline and sources' + (stage ? ' · ' + escText(stage) : '') + '</summary><div class="te-reading"><h4>Eligibility</h4><p>' + escText(row.eligibility) + '</p><h4>Submission</h4><p>' + escText(row.deadlineNote.replace(/[.!?]$/, '')) + '. ' + escText(row.nextStep) + '</p><p>' + webLink(row.source,'Sponsor notice') + (extra ? ' · ' + extra : '') + '</p><p class="te-meta">Source reviewed ' + prettyDate(row.verifiedOn) + '</p><label class="te-local">Your stage on this device<select data-stage="' + escText(row.id) + '">' + selectOptions(stages,'Untracked') + '</select></label></div></details></article>';
  }
  function downloadCsv(rows,shortlist) {
    const cells=['Opportunity','Funder','Funding','Deadline','Deadline details','Applicant','Public status','Your stage','Reviewed','Source'];
    const records=[cells,...rows.map(r=>[r.title,r.funder,r.amount,r.deadline||'Rolling',r.deadlineNote,r.route,status(r),shortlist.get(r.id)||'',r.verifiedOn,r.source])];
    const csv=records.map(row=>row.map(value=>{
      const safe=String(value??'').replace(/^[=+@-]/,c=>"'"+c);
      return '"' + safe.replaceAll('"','""') + '"';
    }).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\ufeff'+csv+'\r\n'],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='tosson-funding-register.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function drawFunding(data,root) {
    const shortlist=loadShortlist();
    const routes=['Business','Individual','Eligible lead only'];
    const sectors=[...new Set(data.opportunities.map(r=>r.sector))];
    root.innerHTML=nav('funding') + '<section class="te-section te-reading"><p>Find research calls and reporting support. “Eligible lead only” identifies grant competitions where a consultant could seek separately procured work. Each sponsor sets its own terms.</p><p class="te-meta">Register reviewed ' + prettyDate(data.asOf) + '. Each record links to the controlling notice.</p></section>' +
      '<div class="te-filters"><label>Search<input type="search" id="te-query" placeholder="PFAS, watersheds, sponsor…"></label><label>Applicant<select id="te-route">' + selectOptions(routes,'All routes') + '</select></label><label>Funder<select id="te-sector">' + selectOptions(sectors,'All sectors') + '</select></label><label>View<select id="te-view">' + selectOptions(['Open or rolling','Tracked on this device','Passed or closed','Recheck sponsor'],'All records') + '</select></label></div>' +
      '<div class="te-countbar"><span id="te-count" role="status" aria-live="polite"></span><button type="button" id="te-export">Export this view (CSV)</button></div><div id="te-results"></div><p class="te-meta" id="te-storage-note" aria-live="polite">Your saved stages are stored in this browser. Sponsor status is public.</p>';
    const query=root.querySelector('#te-query'), route=root.querySelector('#te-route'), sector=root.querySelector('#te-sector'), view=root.querySelector('#te-view'), results=root.querySelector('#te-results');
    const params=new URLSearchParams(location.search);
    query.value=params.get('q')||'';
    for(const [input,key] of [[route,'route'],[sector,'sector'],[view,'view']]) if([...input.options].some(o=>o.value===params.get(key))) input.value=params.get(key);
    let matches=[];
    function draw(openId=null) {
      const text=query.value.trim().toLocaleLowerCase();
      matches=data.opportunities.filter(r=>{
        const state=status(r);
        if(route.value&&r.route!==route.value || sector.value&&r.sector!==sector.value) return false;
        if(view.value==='Tracked on this device'&&!shortlist.has(r.id)) return false;
        if(view.value==='Open or rolling'&&!['Open','Rolling','Due today · verify hour'].includes(state)) return false;
        if(view.value==='Passed or closed'&&!['Deadline passed','Closed','Withdrawn','Paused'].includes(state)) return false;
        if(view.value==='Recheck sponsor'&&state!=='Recheck sponsor') return false;
        return !text || [r.title,r.funder,r.fit,r.instrument,r.eligibility,r.route].join(' ').toLocaleLowerCase().includes(text);
      });
      results.innerHTML=matches.length?matches.map(r=>fundingCard(r,shortlist.get(r.id))).join(''):'<p class="te-empty">No opportunities match these filters.</p>';
      root.querySelector('#te-count').textContent=matches.length + ' of ' + data.opportunities.length + ' opportunities';
      root.querySelector('#te-export').disabled=matches.length===0;
      for(const s of results.querySelectorAll('select[data-stage]')) s.value=shortlist.get(s.dataset.stage)||'';
      if(openId) for(const detail of results.querySelectorAll('details')) if(detail.dataset.record===openId) detail.open=true;
    }
    const onFilters=()=>{
      const u=new URL(location.href);
      for(const [input,key] of [[query,'q'],[route,'route'],[sector,'sector'],[view,'view']]) input.value?u.searchParams.set(key,input.value):u.searchParams.delete(key);
      history.replaceState(null,'',u);
      draw();
    };
    query.addEventListener('input',onFilters);
    for(const input of [route,sector,view]) input.addEventListener('change',onFilters);
    root.querySelector('#te-export').addEventListener('click',()=>downloadCsv(matches,shortlist));
    results.addEventListener('change',event=>{
      const s=event.target;
      if(!s.matches('select[data-stage]')) return;
      if(stages.includes(s.value)) shortlist.set(s.dataset.stage,s.value);
      else shortlist.delete(s.dataset.stage);
      try {
        localStorage.setItem(storageKey,JSON.stringify(Object.fromEntries(shortlist)));
        root.querySelector('#te-storage-note').textContent='Stage saved in this browser.';
      } catch {root.querySelector('#te-storage-note').textContent='Browser storage is unavailable. This stage is available for the current page session.';}
      draw(s.dataset.stage);
      const updated=[...results.querySelectorAll('select[data-stage]')].find(x=>x.dataset.stage===s.dataset.stage);
      if(updated) updated.focus();
    });
    draw();
  }
  function drawArchive(data,root) {
    const site=data.newsletter;
    root.innerHTML=nav('archive') + '<section class="te-section te-reading"><p>Field notes on North Carolina water, PFAS research and decisions affecting public systems and private wells. Browse editions by dispatch date.</p><div class="te-actions">' + webLink(site.subscribe,'Subscribe on Buttondown','te-action') + ' ' + webLink(site.rss,'RSS feed') + '</div></section>' +
      '<div class="te-filters te-archive-filters"><label>Search issues<input id="te-issue-q" type="search" placeholder="Monitoring, Chemours, private wells…"></label><label>Topic<select id="te-tag">' + selectOptions([...new Set(data.issues.flatMap(r=>r.tags))].sort(),'All topics') + '</select></label></div><p id="te-archive-count" class="te-meta" role="status"></p><div id="te-issues"></div>';
    const q=root.querySelector('#te-issue-q'), tag=root.querySelector('#te-tag');
    function draw() {
      const value=q.value.toLocaleLowerCase().trim();
      const arr=data.issues.filter(r=>(!tag.value||r.tags.includes(tag.value))&&(!value||['Issue '+r.issue,r.title,r.summary,...r.tags].join(' ').toLocaleLowerCase().includes(value)));
      root.querySelector('#te-archive-count').textContent=arr.length+' '+(arr.length===1?'edition':'editions');
      root.querySelector('#te-issues').innerHTML=arr.map(r=>'<article class="te-issue"><div class="te-issue-date"><strong>' + (r.issue===null?'Dispatch':'Issue '+escText(r.issue)) + '</strong><time datetime="' + escText(r.published) + '">' + prettyDate(r.published) + '</time></div><div><p class="te-meta">' + escText(r.tags.join(' / ')) + '</p><h3>' + escText(r.title) + '</h3><p>' + escText(r.summary) + '</p>' + (r.correctedUrl?webLink(r.correctedUrl,'Read corrected edition')+' · '+webLink(r.url,'Original dispatch'):webLink(r.url,'Read dispatch')) + '</div></article>').join('') || '<p class="te-empty">No matching editions.</p>';
    }
    q.addEventListener('input',draw);tag.addEventListener('change',draw);draw();
  }
  window.renderSite=async function(data,root) {
    const path=location.pathname.replace(/\/index\.html$/,'').replace(/\/+$/,'');
    if(path==='/archive') return drawArchive(data,root);
    if(path==='/funding') return drawFunding(data,root);
    return drawHome(data,root);
  };
})();
